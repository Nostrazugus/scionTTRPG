<script lang="ts">
	import { fade, fly } from 'svelte/transition';
	import type { Roll } from '#lib/supabase/rolls.ts';
	import type { TableRow } from '#lib/supabase/tables.ts';
	import DiceFaces from './DiceFaces.svelte';
	import { AGAIN, againText, outcome, plural, rollDice, signed, SPECIALS, threshold, thresholds, TRAITS, traitName, traitValue, VERDICTS, type Trait } from './dice.ts';
	import { tray, type Audience } from './dice.svelte.ts';
	import type { SheetEditor } from './editor.svelte.ts';
	import RollLog from './RollLog.svelte';
	import { rollFeed } from './rolls.svelte.ts';
	import { divineDiceOpen } from './rules.ts';
	import Stepper from './Stepper.svelte';

	let { editor, table }: { editor: SheetEditor; table: TableRow | null } = $props();
	const d = $derived(editor.data);

	const TITLES = { comp: 'Compétences', attr: 'Attributs' };
	const AUDIENCES: [Audience, string][] = [['tous', 'Pour tout le monde'], ['mj', 'Pour le MJ']];

	/* Réserve. La liste montre d'abord les Compétences, puis les Attributs ; les deux restent permis partout. */
	let kinds = $state<[Trait['kind'], Trait['kind']]>(['comp', 'attr']);
	const active = $derived(tray.active);
	const same = (a: Trait | null, b: Trait) => a?.kind === b.kind && a.key === b.key;
	const base = $derived(tray.slots.reduce((n, t) => n + (t ? traitValue(d, t) : 0), 0));
	const usual = $derived(threshold(d.rangTier));
	/** Seuils changés par un pouvoir ; sinon ceux du Rang et de la règle. */
	let ownGoal = $state<number | null>(null);
	let again = $state(AGAIN.normal);
	const goal = $derived(ownGoal ?? usual);
	const specialties = $derived(tray.slots.flatMap((t) => (t?.kind === 'comp' && d.comp[t.key].spec ? [d.comp[t.key].spec] : [])));

	/* Réglages du jet. */
	let title = $state('');
	let difficulty = $state(1);
	let enhancements = $state(0);
	let complications = $state(0);
	let momentum = $state(0);
	let specialty = $state(false);
	const reserve = $derived(table ? (table.momentum ?? 0) : d.momentum);
	const spent = $derived(Math.min(momentum, reserve));
	const pool = $derived(base + spent);
	/** La réserve de Dés Divins part toute seule dans le jet, sans dépasser le nombre de dés. */
	const divine = $derived(divineDiceOpen(d) ? Math.min(d.desDivins, pool) : 0);
	function reset() {
		title = '';
		difficulty = 1;
		enhancements = complications = momentum = 0;
		specialty = false;
		ownGoal = null;
		again = AGAIN.normal;
		tray.clear();
	}

	/* Jet en cours et historique. */
	let last = $state.raw<Roll | null>(null);
	let rolling = $state(false);
	let paid = $state(0);
	let failed = $state(false);
	let panel: HTMLElement | undefined = $state();
	const result = $derived(last && outcome(last.dice, last.setup));
	const tableId = $derived(table?.id);
	const feed = $derived(rollFeed(tableId, editor.id));
	$effect(() => feed.start());
	$effect(() => {
		// Une nouvelle réserve efface le résultat affiché.
		void tray.turn;
		last = null;
		rolling = false;
	});

	/* Déplacer le lanceur : par son titre à la souris ou au doigt, avec les flèches du clavier sur la poignée. */
	let grab: { dx: number; dy: number } | null = null;
	const place = $derived(tray.prefs.place);
	function moveTo(x: number, y: number) {
		const box = panel!.getBoundingClientRect();
		tray.setPref('place', { x: Math.round(Math.max(8, Math.min(x, innerWidth - box.width - 8))), y: Math.round(Math.max(8, Math.min(y, innerHeight - 320))) });
	}
	function onpointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (innerWidth <= 640 || e.button || (e.target as Element).closest('.close')) return;
		const box = panel!.getBoundingClientRect();
		grab = { dx: e.clientX - box.left, dy: e.clientY - box.top };
		e.currentTarget.setPointerCapture(e.pointerId);
	}
	function onhandle(e: KeyboardEvent) {
		const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
		if (!step) return;
		e.preventDefault();
		const box = panel!.getBoundingClientRect();
		moveTo(box.left + step[0], box.top + step[1]);
	}

	async function launch() {
		if (!pool || rolling) return;
		const setup = { pool, threshold: goal, again, divine, difficulty, enhancements, complications, momentum: spent, specialty: specialty && !!specialties.length };
		const roll: Roll = {
			id: crypto.randomUUID(), character: d.personnage || 'Sans nom', at: new Date().toISOString(), audience: tray.prefs.audience,
			title: title.trim(), label: tray.slots.filter((t) => t !== null).map(traitName).join(' + '), dice: rollDice(pool, again, divine), setup
		};
		last = roll;
		paid = 0;
		momentum = 0;
		panel?.scrollTo({ top: 0 });
		// Sans table, la réserve de la fiche suit toute seule ; sinon c'est le MJ qui la tient.
		if (!table) d.momentum = Math.min(10, d.momentum - setup.momentum + outcome(roll.dice, setup).gain);
		if (divine === pool) d.desDivins = 0;
		if (tray.prefs.animated && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
			rolling = true;
			await new Promise((r) => setTimeout(r, 900));
			if (last === roll) rolling = false;
		}
		failed = false;
		await feed.send(roll).catch(() => (failed = last === roll));
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (tray.open = false)} />

<aside class={['tray', { placed: place }]} style={place ? `--x: ${place.x}px; --y: ${place.y}px` : undefined} aria-label="Lanceur de dés" bind:this={panel} transition:fly={{ y: 40, duration: 260 }}>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<header {onpointerdown} onpointermove={(e) => grab && moveTo(e.clientX - grab.dx, e.clientY - grab.dy)} onpointerup={() => (grab = null)} onpointercancel={() => (grab = null)}>
		<button type="button" class="handle" aria-label="Déplacer le lanceur" title="Glisse pour déplacer" onkeydown={onhandle}>⠿</button>
		<h2>Lanceur de dés</h2>
		{#if place}<button type="button" class="close back" title="Remettre à droite" aria-label="Remettre le lanceur à droite" onclick={() => tray.setPref('place', null)}>⇥</button>{/if}
		<button type="button" class="close" aria-label="Fermer le lanceur" onclick={() => (tray.open = false)}>✕</button>
	</header>

	<input class="title" type="text" maxlength="60" bind:value={title} placeholder="Titre du jet, facultatif" aria-label="Titre du jet" />

	<div class="slots">
		{#each tray.slots as t, i (i)}
			{const n = $derived(i as 0 | 1)}
			{#if i}<span aria-hidden="true">+</span>{/if}
			<button type="button" class={['slot', { on: active === i, full: t }]} aria-expanded={active === i} onclick={() => (tray.active = active === i ? null : n)}>
				{#if t}<span>{traitName(t)}</span><b>{traitValue(d, t)}</b>{:else}<span>{i ? 'Attribut' : 'Compétence'}</span>{/if}
			</button>
		{/each}
	</div>

	{#if active !== null}
		<div class="picker">
			<div class="switch" role="group" aria-label="Liste affichée">
				{#each ['comp', 'attr'] as const as k (k)}
					<button type="button" aria-pressed={kinds[active] === k} onclick={() => (kinds[active] = k)}>{TITLES[k]}</button>
				{/each}
			</div>
			<div class={['traits', kinds[active]]}>
				{#each TRAITS[kinds[active]] as t (t.key)}
					<button type="button" class={{ on: same(tray.slots[active], t) }} disabled={same(tray.slots[active ? 0 : 1], t)} onclick={() => tray.put(active, t)}><span>{traitName(t)}</span><b>{traitValue(d, t)}</b></button>
				{/each}
			</div>
		</div>
	{:else if last && result}
		<section class="result" aria-live="polite" aria-busy={rolling}>
			<div class={['score', rolling ? 'wait' : result.state]}>
				{#if rolling}
					<p class="verdict">Les dés roulent…</p>
				{:else}
					<strong>{signed(result.total)}</strong>
					<div in:fade={{ duration: 200 }}>
						<p class="verdict">{VERDICTS[result.state]}</p>
						<p class="why">
							{#if result.hits}{result.hits} succès aux dés{last.setup.enhancements ? ` + ${plural(last.setup.enhancements, 'Amélioration')}` : ''}, Difficulté {last.setup.difficulty}
							{:else if result.ones}Aucun succès : chaque « 1 » compte pour −1
							{:else}Aucun succès, et aucun « 1 »{/if}
						</p>
					</div>
				{/if}
			</div>
			<DiceFaces dice={last.dice} threshold={last.setup.threshold} {rolling} />
			{#if !rolling}
				{#if result.special}
					<div class={['special', result.special]}><p>{SPECIALS[result.special][0]}</p><p class="why">{SPECIALS[result.special][1]}</p></div>
				{/if}
				{#if last.setup.divine === last.setup.pool}<p class="line">Jet entièrement divin : ta réserve de Dés Divins retombe à zéro</p>{/if}
				{#if result.state === 'success'}
					{#if last.setup.complications}
						<Stepper label="Complications rachetées" note={paid < last.setup.complications ? `${last.setup.complications - paid} encore à subir` : 'Toutes rachetées'} value={paid} max={Math.min(last.setup.complications, result.left)} color="#6fc48d" onpick={(v) => (paid = v)} />
					{/if}
					<p class="line"><b>{result.left - paid}</b> succès {last.setup.complications ? 'encore' : ''} à dépenser en Cascades</p>
				{:else}
					<p class="line">Consolation : <b>+{result.gain} Momentum</b>{table ? ', à ajouter par le MJ' : ', ajouté à ta réserve'}</p>
				{/if}
				{#if last.setup.momentum && table}<p class="line">{last.setup.momentum} Momentum dépensé{last.setup.momentum > 1 ? 's' : ''}, à retirer par le MJ</p>{/if}
				{#if failed}<p class="line" role="alert">Ce jet n’a pas pu être envoyé à la table : toi seul le vois.</p>{/if}
			{/if}
			<div class="duo">
				<button type="button" class="btn" disabled={rolling} onclick={() => (last = null)}>Même réserve</button>
				<button type="button" class="btn" disabled={rolling} onclick={reset}>Nouveau jet</button>
			</div>
		</section>
	{/if}

	{#if active === null && !last}
		<div class="settings">
			<Stepper label="Difficulté" min={1} value={difficulty} onpick={(v) => (difficulty = v)} />
			<Stepper label="Améliorations" note="Ajoutées s’il y a au moins un succès" value={enhancements} color="#6fc48d" onpick={(v) => (enhancements = v)} />
			<Stepper label="Complications" value={complications} color="#e07a77" onpick={(v) => (complications = v)} />
			<Stepper label="Momentum dépensé" note="{reserve} en réserve, un dé de plus chacun" value={spent} max={reserve} color="var(--acc)" onpick={(v) => (momentum = v)} />
			<details class="limits">
				<summary><span>Seuils</span> <span class={{ changed: goal !== usual || again !== AGAIN.normal }}>{thresholds(goal, again)}</span></summary>
				<Stepper label="Succès à partir de" note="{usual}+ avec ton Rang" value={goal} text={goal === 10 ? '10' : `${goal}+`} min={2} max={10} color={goal !== usual ? 'var(--acc2)' : undefined} onpick={(v) => (ownGoal = v === usual ? null : v)} />
				<Stepper label="Relance à partir de" note="10 d’ordinaire, un dé de plus à chaque fois" value={again} text={againText(again)} min={AGAIN.min} max={AGAIN.never} color={again !== AGAIN.normal ? 'var(--acc2)' : undefined} onpick={(v) => (again = v)} />
			</details>
			{#if divine}
				<p class="holy"><b>{plural(divine, 'Dé')} {divine > 1 ? 'Divins' : 'Divin'}</b> dans ce jet{divine === pool ? ' : il sera entièrement divin, ta réserve retombera à zéro' : ''}</p>
			{/if}
			{#if specialties.length}
				<label class="check"><input type="checkbox" bind:checked={specialty} /> <span>Spécialité « {specialties.join(' », « ')} »<small>+1 Momentum si le jet échoue</small></span></label>
			{/if}
		</div>
		<div class="switch" role="radiogroup" aria-label="Qui voit ce jet">
			{#each AUDIENCES as [id, text] (id)}
				<button type="button" role="radio" aria-checked={tray.prefs.audience === id} onclick={() => tray.setPref('audience', id)}>{text}</button>
			{/each}
		</div>
		<button type="button" class="btn primary launch" disabled={!pool} onclick={launch}>Lancer {plural(pool, 'dé')} <small>{thresholds(goal, again)}</small></button>
	{/if}

	<details class="log" open>
		<summary>Jets de la séance</summary>
		<RollLog {feed} />
	</details>

	<label class="check"><input type="checkbox" checked={tray.prefs.animated} onchange={(e) => tray.setPref('animated', e.currentTarget.checked)} /> <span>Animer les dés</span></label>
</aside>

<style>
	.tray {
		position: fixed;
		z-index: 25;
		top: 16px;
		right: max(16px, env(safe-area-inset-right));
		bottom: 72px;
		width: 420px;
		padding: 20px;
		overflow-y: auto;
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
		gap: 18px;
		background: var(--panel);
		border: 1px solid var(--line2);
		border-radius: var(--radius);
		box-shadow: 0 18px 60px rgb(0 0 0 / 0.5);
	}
	.tray > * {
		flex-shrink: 0;
	}
	header {
		display: flex;
		align-items: center;
		margin-block: -6px;
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	header:active {
		cursor: grabbing;
	}
	.handle {
		width: 32px;
		height: 44px;
		margin-left: -10px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 18px;
		color: var(--muted);
		cursor: inherit;
	}
	h2 {
		flex: 1;
	}
	.back {
		margin-right: 0;
		font-size: 18px;
	}
	h2 {
		font-size: 24px;
		color: var(--text);
	}
	.close {
		width: 44px;
		height: 44px;
		margin-right: -10px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--sub);
		cursor: pointer;
	}
	p {
		margin: 0;
	}
	small {
		font-size: 13px;
		font-weight: 400;
	}
	.title {
		width: 100%;
		min-height: 48px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		font: 400 18px var(--disp);
		color: var(--acc2);
	}
	.title::placeholder {
		font: 400 15px var(--body);
		color: var(--muted);
	}
	.title:focus {
		border-color: var(--acc);
		outline: none;
	}
	.slots {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
		align-items: center;
		gap: 8px;
		color: var(--sub);
	}
	.slot {
		min-height: 56px;
		padding: 6px 12px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		border: 1px dashed var(--line2);
		border-radius: 14px;
		background: none;
		font-size: 15px;
		text-align: left;
		color: var(--sub);
		cursor: pointer;
	}
	.slot.full {
		border-style: solid;
		color: var(--text);
	}
	.slot.on {
		border-color: var(--acc);
	}
	.slot b {
		font: 400 26px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
	.picker,
	.settings,
	.result {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.settings {
		gap: 10px;
	}
	.switch {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 4px;
		padding: 4px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: var(--bg);
	}
	.switch button {
		min-height: 44px;
		padding: 0 8px;
		border: 0;
		border-radius: 10px;
		background: none;
		font-size: 15px;
		color: var(--sub);
		cursor: pointer;
	}
	.switch :is([aria-pressed='true'], [aria-checked='true']) {
		background: var(--chip);
		color: var(--acc2);
	}
	.traits {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 6px;
	}
	.traits.attr {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	.traits button {
		min-height: 44px;
		padding: 4px 10px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 6px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		font-size: 14px;
		text-align: left;
		color: var(--text2);
		cursor: pointer;
	}
	.traits.attr button {
		flex-direction: column;
		justify-content: center;
		gap: 0;
		padding-inline: 2px;
	}
	.traits b {
		font: 400 19px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
	.traits :is(button:hover:not(:disabled), .on) {
		border-color: var(--acc);
	}
	.traits button:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.check {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		font-size: 15px;
		color: var(--text2);
		cursor: pointer;
	}
	.check input {
		width: 22px;
		height: 22px;
		flex-shrink: 0;
		margin: 0;
		accent-color: var(--acc);
	}
	.check small {
		display: block;
		color: var(--sub);
	}
	.limits summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		font-size: 15px;
		color: var(--text2);
		list-style: none;
	}
	.limits summary::-webkit-details-marker {
		display: none;
	}
	.limits summary span + span {
		font-size: 14px;
		color: var(--sub);
	}
	.limits summary span + span::after {
		content: '⌄';
		margin-left: 8px;
	}
	.limits summary .changed {
		color: var(--acc2);
	}
	.limits :global(.stepper) {
		margin-top: 10px;
	}
	.launch {
		min-height: 56px;
		gap: 10px;
		font-size: 18px;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.score {
		display: flex;
		align-items: center;
		gap: 18px;
		min-height: 84px;
	}
	.score strong {
		font: 400 72px/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--c);
	}
	.success {
		--c: #6fc48d;
	}
	.failure,
	.critical {
		--c: #e07a77;
	}
	.verdict {
		font: 400 24px var(--disp);
		color: var(--c, var(--sub));
	}
	.why {
		margin-top: 4px;
		font-size: 14px;
		line-height: 1.45;
		color: var(--sub);
	}
	.line {
		font-size: 15px;
		line-height: 1.45;
		color: var(--text2);
	}
	.line b {
		font-weight: 600;
		color: var(--acc2);
	}
	.special {
		padding: 10px 14px;
		border: 1px solid var(--c);
		border-radius: 14px;
		background: color-mix(in srgb, var(--c) 12%, transparent);
	}
	.special p:first-child {
		font: 400 20px var(--disp);
		color: var(--c);
	}
	.catastrophique {
		--c: #6fc48d;
	}
	.mortel {
		--c: #e07a77;
	}
	.holy {
		font-size: 15px;
		line-height: 1.45;
		color: var(--text2);
	}
	.holy b {
		font-weight: 600;
		color: #6fc48d;
	}
	.duo {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
	}
	.log {
		padding-top: 6px;
		border-top: 1px solid var(--line);
	}
	summary {
		min-height: 44px;
		cursor: pointer;
	}
	.log > summary {
		padding-block: 12px;
		font-size: 14px;
		color: var(--sub);
	}
	@media (min-width: 641px) {
		.placed {
			--top: clamp(8px, var(--y), calc(100dvh - 320px));
			top: var(--top);
			left: clamp(8px, var(--x), calc(100vw - 428px));
			right: auto;
			bottom: auto;
			max-height: calc(100dvh - var(--top) - 16px);
		}
	}
	@media (max-width: 640px) {
		header {
			cursor: auto;
			touch-action: auto;
		}
		.handle,
		.back {
			display: none;
		}
		.tray {
			z-index: 30;
			inset: auto 0 0;
			width: auto;
			max-height: 90dvh;
			padding-bottom: max(20px, env(safe-area-inset-bottom));
			border-width: 1px 0 0;
			border-radius: 22px 22px 0 0;
		}
	}
</style>
