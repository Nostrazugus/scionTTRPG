<script lang="ts">
	import { tick } from 'svelte';
	import { fly } from 'svelte/transition';
	import type { ScionData } from '#lib/data/scion-data.ts';
	import type { Roll } from '#lib/supabase/rolls.ts';
	import type { TableRow } from '#lib/supabase/tables.ts';
	import Choice from './Choice.svelte';
	import FloatPanel from '#lib/ui/FloatPanel.svelte';
	import DiceScore from './DiceScore.svelte';
	import { AGAIN, againText, outcome, plural, rollDice, SPECIALS, specialtiesOf, threshold, thresholds, TRAITS, traitName, traitValue, type Trait } from './dice.ts';
	import { tray, type Audience } from './dice.svelte.ts';
	import type { SheetEditor } from './editor.svelte.ts';
	import Reminder from './Reminder.svelte';
	import RemoveButton from './RemoveButton.svelte';
	import RollLog from './RollLog.svelte';
	import { rollFeed } from './rolls.svelte.ts';
	import { newId, type Favorite } from './sheet.ts';
	import { divineDiceOpen } from './rules.ts';
	import Stepper from './Stepper.svelte';

	/** `known` : on sait si la fiche est à une table ; sinon `onread` relit, et répond si la lecture a marché. */
	let { editor, table, known, onread, lists }: { editor: SheetEditor; lists: ScionData['lists']; table: TableRow | null; known: boolean; onread: () => Promise<boolean> } = $props();
	const d = $derived(editor.data);
	/** Ses Cascades personnelles, à portée de main après une réussite. */
	const cascades = $derived(d.cascades.filter((c) => c.nom));
	const groupsOf = (l: ScionData['lists']) => [...new Set((l.cascadescombat ?? []).map((r) => String(r.category)))].map((c): [string, string] => [c, c]);

	const TITLES = { comp: 'Compétences', attr: 'Attributs' };
	const AUDIENCES: [Audience, string][] = [['tous', 'Pour tout le monde'], ['mj', 'Pour le MJ']];

	/* Réserve. La liste montre d'abord les Compétences, puis les Attributs ; les deux restent permis partout. */
	let kinds = $state<[Trait['kind'], Trait['kind']]>(['comp', 'attr']);
	const active = $derived(tray.active);
	const same = (a: Trait | null, b: Trait) => a?.kind === b.kind && a.key === b.key;
	const base = $derived(tray.slots.reduce((n, t) => n + (t ? traitValue(d, t) : 0), 0));
	/** Le seul trait choisi, quand l'autre emplacement est vide. */
	const lone = $derived(tray.slots[0] && tray.slots[1] ? null : (tray.slots[0] ?? tray.slots[1]));
	const usual = $derived(threshold(d.rangTier));
	/** Seuils changés par un pouvoir ; sinon ceux du Rang et de la règle. */
	let ownGoal = $state<number | null>(null);
	let again = $state(AGAIN.normal);
	const goal = $derived(ownGoal ?? usual);
	const specialties = $derived(specialtiesOf(d, tray.slots));

	/* Réglages du jet. */
	let title = $state('');
	let difficulty = $state(1);
	let enhancements = $state(0);
	let complications = $state(0);
	let momentum = $state(0);
	/** Nom de la Spécialité utilisée ; `ownSpecialty` : écrite par le joueur, hors de sa fiche. */
	let specialty = $state('');
	let ownSpecialty = $state(false);
	let bonus = $state(0);
	let bonusFrom = $state('');
	let scale = $state(false);
	const special = $derived(specialty.trim());
	const reserve = $derived(table ? (table.momentum ?? 0) : d.momentum);
	const spent = $derived(Math.min(momentum, reserve));
	const pool = $derived(base + bonus + spent);
	/** La réserve de Dés Divins part toute seule dans le jet, sans dépasser le nombre de dés. */
	const divine = $derived(divineDiceOpen(d) ? Math.min(d.desDivins, pool) : 0);
	function reset() {
		title = '';
		difficulty = 1;
		enhancements = complications = momentum = bonus = 0;
		specialty = bonusFrom = '';
		ownSpecialty = scale = false;
		opened = '';
		ownGoal = null;
		again = AGAIN.normal;
		tray.clear();
	}

	/* Jet en cours et historique. */
	let last = $state.raw<Roll | null>(null);
	let rolling = $state(false);
	let paid = $state(0);
	let failed = $state(false);
	let reading = $state(false);
	/** Jet parti sans savoir si la fiche est à une table. */
	let unsure = $state(false);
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

	/* Jets favoris, gardés sur la fiche. */
	/** Favori ouvert dans le lanceur. */
	let opened = $state('');
	const current = $derived<Omit<Favorite, 'id'>>({ title: title.trim(), slots: $state.snapshot(tray.slots), difficulty, enhancements, goal: ownGoal, again, specialty: special, bonus, bonusFrom: bonus ? bonusFrom.trim() : '' });
	const matches = (f: Favorite) =>
		f.slots.every((t, i) => (t ? same(tray.slots[i], t) : !tray.slots[i])) &&
		(['title', 'difficulty', 'enhancements', 'goal', 'again', 'specialty', 'bonus', 'bonusFrom'] as const).every((k) => f[k] === current[k]);
	const editing = $derived(d.jetsFavoris.find((f) => f.id === opened));
	/** Le favori identique au jet réglé ; à égalité, celui qui est ouvert. */
	const kept = $derived(editing && matches(editing) ? editing : d.jetsFavoris.find(matches));
	const sum = (f: Favorite) => f.slots.reduce((n, t) => n + (t ? traitValue(d, t) : 0), f.bonus);
	const traitsOf = (f: Favorite) => f.slots.filter((t) => t !== null).map(traitName).join(' + ');
	const extrasOf = (f: Favorite) =>
		[`Difficulté ${f.difficulty}`, f.bonus && `${plural(f.bonus, 'dé')} bonus`, f.enhancements && plural(f.enhancements, 'Amélioration'), f.specialty].filter(Boolean).join(' · ');
	function keep() {
		if (kept) return void (d.jetsFavoris = d.jetsFavoris.filter((f) => f.id !== kept.id));
		opened = newId('jet');
		d.jetsFavoris.push({ id: opened, ...current });
	}
	function save() {
		if (editing) Object.assign(editing, current);
	}
	let titleField: HTMLElement | undefined = $state();
	/** Remplit le lanceur avec les réglages du favori, sans lancer. */
	async function openFavorite(f: Favorite) {
		reset();
		({ title, difficulty, enhancements, again, specialty, bonus, bonusFrom } = f);
		ownGoal = f.goal;
		opened = f.id;
		f.slots.forEach((t, i) => t && tray.put(i as 0 | 1, { ...t }));
		tray.active = null;
		// Le changement de réserve efface d'abord le résultat précédent.
		await tick();
	}
	async function edit(f: Favorite) {
		await openFavorite(f);
		titleField?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
	}
	/** Le favori part tout de suite, tel qu'il est gardé. */
	async function replay(f: Favorite) {
		await openFavorite(f);
		await launch();
	}
	const OTHER = '\0autre';
	function pickSpecialty(v: string) {
		ownSpecialty = v === OTHER;
		specialty = ownSpecialty ? '' : v;
	}

	async function launch() {
		if (!pool || rolling || reading) return;
		// La réserve et l'envoi dépendent de la table : on la relit d'abord si elle n'a pas pu l'être.
		let sure = known;
		if (!sure) {
			reading = true;
			sure = await onread();
			reading = false;
		}
		const setup = {
			pool, threshold: goal, again, divine, difficulty, complications, momentum: spent,
			enhancements: enhancements + (special ? 1 : 0),
			specialty: !!special, ...(special && { specialtyName: special }),
			...(bonus && { bonus, bonusFrom: bonusFrom.trim() }), ...(scale && { scale })
		};
		const roll: Roll = {
			id: crypto.randomUUID(), character: d.personnage || 'Sans nom', at: new Date().toISOString(), audience: tray.prefs.audience, viewers: [],
			title: title.trim(), label: tray.slots.filter((t) => t !== null).map(traitName).join(' + ') || 'Jet libre', dice: rollDice(pool, again, divine), setup
		};
		last = roll;
		tray.active = null;
		unsure = !sure;
		paid = 0;
		momentum = 0;
		scale = false;
		panel?.scrollTo({ top: 0 });
		// Sans table, la réserve de la fiche suit toute seule ; sinon c'est le MJ qui la tient.
		if (sure && !table) d.momentum = Math.min(10, d.momentum - setup.momentum + outcome(roll.dice, setup).gain);
		if (divine === pool) d.desDivins = 0;
		if (tray.prefs.animated && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
			rolling = true;
			await new Promise((r) => setTimeout(r, 900));
			if (last === roll) rolling = false;
		}
		failed = !sure && last === roll;
		await feed.send(roll).catch(() => (failed = last === roll));
	}
</script>

<FloatPanel title="Lanceur de dés" what="le lanceur" place={tray.prefs.place} onplace={(at) => tray.setPref('place', at)} onclose={() => (tray.open = false)} bind:panel>
	{#if d.jetsFavoris.length && !last}
		<section class="favorites" aria-label="Jets favoris">
			<p class="why">Jets favoris : touche un jet pour le régler avant de le lancer</p>
			{#each d.jetsFavoris as f (f.id)}
				<div>
					<button type="button" class={['again', { on: f.id === opened }]} aria-pressed={f.id === opened} onclick={() => edit(f)}>
						<span>{f.title || traitsOf(f)}<small>{f.title ? `${traitsOf(f)} · ` : ''}{extrasOf(f)}</small></span><b>{sum(f)}</b>
					</button>
					<button type="button" class="btn" aria-label="Lancer {f.title || traitsOf(f)}" disabled={rolling || reading || !sum(f)} onclick={() => replay(f)}>Lancer</button>
					<RemoveButton what="le jet favori {f.title || traitsOf(f)}" onremove={() => (d.jetsFavoris = d.jetsFavoris.filter((x) => x.id !== f.id))} />
				</div>
			{/each}
		</section>
	{/if}

	<input class="title" bind:this={titleField} type="text" maxlength="60" bind:value={title} placeholder="Titre du jet, facultatif" aria-label="Titre du jet" />

	<div class="slots">
		{#each tray.slots as t, i (i)}
			{const n = $derived(i as 0 | 1)}
			{#if i}<span aria-hidden="true">+</span>{/if}
			<button type="button" class={['slot', { on: active === i, full: t }]} aria-expanded={active === i} onclick={() => (tray.active = active === i ? null : n)}>
				{#if t}<span>{traitName(t)}</span><b>{traitValue(d, t)}</b>{:else if lone && active === null}<span>{lone.kind === 'comp' ? 'Aucun Attribut' : 'Aucune Compétence'}</span>{:else}<span>{i ? 'Attribut' : 'Compétence'}</span>{/if}
			</button>
		{/each}
	</div>

	{#if active !== null}
		<div class="picker">
			{#if lone}<button type="button" class="btn" onclick={() => (tray.active = null)}>Continuer avec {traitName(lone)} seulement</button>{/if}
			<div class="switch" role="group" aria-label="Liste affichée">
				{#each ['comp', 'attr'] as const as k (k)}
					<button type="button" aria-pressed={kinds[active] === k} onclick={() => (kinds[active] = k)}>{TITLES[k]}</button>
				{/each}
			</div>
			{#if tray.slots[active]}<button type="button" class="none" onclick={() => tray.drop(active)}>Aucun</button>{/if}
			<div class={['traits', kinds[active]]}>
				{#each TRAITS[kinds[active]] as t (t.key)}
					<button type="button" class={{ on: same(tray.slots[active], t) }} disabled={same(tray.slots[active ? 0 : 1], t)} onclick={() => tray.put(active, t)}><span>{traitName(t)}</span><b>{traitValue(d, t)}</b></button>
				{/each}
			</div>
		</div>
	{:else if last && result}
		<section class="result" aria-live="polite" aria-busy={rolling}>
			<DiceScore roll={last} {rolling} />
			{#if !rolling}
				{#if last.setup.scale}<p class="line"><b>Exploit d’Échelle</b>, signalé avec ce jet</p>{/if}
				{#if result.special}
					<div class={['special', result.special]}><p>{SPECIALS[result.special][0]}</p><p class="why">{SPECIALS[result.special][1]}</p></div>
				{/if}
				{#if last.setup.divine === last.setup.pool}<p class="line">Jet entièrement divin : ta réserve de Dés Divins retombe à zéro</p>{/if}
				{#if result.state === 'success'}
					{#if last.setup.complications}
						<Stepper label="Complications rachetées" note={paid < last.setup.complications ? `${last.setup.complications - paid} encore à subir` : 'Toutes rachetées'} value={paid} max={Math.min(last.setup.complications, result.left)} color="var(--good)" onpick={(v) => (paid = v)} />
					{/if}
					<p class="line"><b>{result.left - paid}</b> succès {last.setup.complications ? 'encore' : ''} à dépenser en Cascades</p>
					{#if result.left - paid > 0}
						<div class="cascades">
							{#each cascades as c (c.id)}
								<details>
									<summary><span>{c.nom}</span><b>{c.cout}</b></summary>
									<p class="why">{c.effet || 'Pas de description.'}</p>
								</details>
							{/each}
							<Reminder label="Cascades de Combat du Codex" rows={lists.cascadescombat} groups={groupsOf(lists)} />
						</div>
					{/if}
				{:else}
					<p class="line">Consolation : <b>+{result.gain} Momentum</b>{unsure ? '' : table ? ', à ajouter par le MJ' : ', ajouté à ta réserve'}</p>
				{/if}
				{#if last.setup.momentum && table}<p class="line">{last.setup.momentum} Momentum dépensé{last.setup.momentum > 1 ? 's' : ''}, à retirer par le MJ</p>{/if}
				{#if failed}<p class="line" role="alert">Ce jet n’a pas pu être envoyé à la table : toi seul le vois.{unsure ? ' Le Momentum n’a pas bougé.' : ''}</p>{/if}
			{/if}
		</section>
	{/if}

	{#if active === null && !last}
		<div class="settings">
			<Stepper label="Dés bonus" note="Donnés par un pouvoir, une Relique…" value={bonus} color="var(--acc2)" onpick={(v) => (bonus = v)} />
			{#if bonus}<input class="field" type="text" maxlength="40" bind:value={bonusFrom} placeholder="D’où viennent-ils ? Facultatif" aria-label="Origine des dés bonus" />{/if}
			<Stepper label="Difficulté" min={1} value={difficulty} onpick={(v) => (difficulty = v)} />
			<Stepper label="Améliorations" note="Ajoutées s’il y a au moins un succès" value={enhancements} color="var(--good)" onpick={(v) => (enhancements = v)} />
			<Stepper label="Complications" value={complications} color="var(--bad)" onpick={(v) => (complications = v)} />
			<Stepper label="Momentum dépensé" note="{reserve} en réserve, un dé de plus chacun" value={spent} max={reserve} color="var(--acc)" onpick={(v) => (momentum = v)} />
			<details class="limits">
				<summary><span>Seuils</span> <span class={{ changed: goal !== usual || again !== AGAIN.normal }}>{thresholds(goal, again)}</span></summary>
				<Stepper label="Succès à partir de" note="{usual}+ avec ton Rang" value={goal} text={goal === 10 ? '10' : `${goal}+`} min={2} max={10} color={goal !== usual ? 'var(--acc2)' : undefined} onpick={(v) => (ownGoal = v === usual ? null : v)} />
				<Stepper label="Relance à partir de" note="10 d’ordinaire, un dé de plus à chaque fois" value={again} text={againText(again)} min={AGAIN.min} max={AGAIN.never} color={again !== AGAIN.normal ? 'var(--acc2)' : undefined} onpick={(v) => (again = v)} />
			</details>
			{#if divine}
				<p class="holy"><b>{plural(divine, 'Dé')} {divine > 1 ? 'Divins' : 'Divin'}</b> dans ce jet{divine === pool ? ' : il sera entièrement divin, ta réserve retombera à zéro' : ''}</p>
			{/if}
			<div class="specialty">
				<span>Spécialité<small>+1 Amélioration, ou +1 Momentum si le jet échoue</small></span>
				<Choice
					label="Spécialité" placeholder="Aucune" value={ownSpecialty ? OTHER : specialty} onpick={pickSpecialty}
					options={[...specialties.map((s) => ({ value: s.name, label: `${s.name} (${s.comps.join(', ')})` })), { value: OTHER, label: 'Autre…' }]}
				/>
				{#if ownSpecialty}<input class="field" type="text" maxlength="60" bind:value={specialty} placeholder="Quelle Spécialité ?" aria-label="Nom de la Spécialité" />{/if}
			</div>
			<label class="check"><input type="checkbox" bind:checked={scale} /> <span>Exploit d’Échelle<small>Signalé à côté du jet, sans changer les dés</small></span></label>
		</div>
		<div class="switch" role="radiogroup" aria-label="Qui voit ce jet">
			{#each AUDIENCES as [id, text] (id)}
				<button type="button" role="radio" aria-checked={tray.prefs.audience === id} onclick={() => tray.setPref('audience', id)}>{text}</button>
			{/each}
		</div>
		{#if base && editing && !kept}
			<div class="duo">
				<button type="button" class="btn" onclick={save}>Enregistrer les changements</button>
				<button type="button" class="btn" onclick={keep}>Garder comme nouveau favori</button>
			</div>
		{:else if base}
			<button type="button" class={['btn', 'keep', { on: kept }]} aria-pressed={!!kept} onclick={keep}>{kept ? '★ Dans tes jets favoris' : '☆ Garder ce jet en favori'}</button>
		{/if}
	{/if}

	<details class="log" open>
		<summary>Jets de la séance</summary>
		<RollLog {feed} />
	</details>

	<label class="check"><input type="checkbox" checked={tray.prefs.animated} onchange={(e) => tray.setPref('animated', e.currentTarget.checked)} /> <span>Animer les dés</span></label>

	<div class="foot">
		{#if last && active === null}
			<div class="duo">
				<button type="button" class="btn" disabled={rolling} onclick={() => (last = null)}>Même réserve</button>
				<button type="button" class="btn" disabled={rolling} onclick={reset}>Nouveau jet</button>
			</div>
		{:else}
			<button type="button" class="btn primary launch" disabled={!pool || reading} onclick={launch}>Lancer {plural(pool, 'dé')} <small>{thresholds(goal, again)}</small></button>
		{/if}
	</div>
</FloatPanel>

<style>
	p {
		margin: 0;
	}
	small {
		font-size: 0.8125rem;
		font-weight: 400;
	}
	.title {
		scroll-margin-top: 16px;
		width: 100%;
		min-height: 48px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		font: 400 1.125rem var(--disp);
		color: var(--acc2);
	}
	.title::placeholder {
		font: 400 0.9375rem var(--body);
		color: var(--muted);
	}
	.field {
		width: 100%;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		font: 400 1rem var(--body);
		color: var(--text);
	}
	.field::placeholder {
		color: var(--muted);
	}
	.specialty {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.9375rem;
		color: var(--text2);
	}
	.specialty small {
		display: block;
		margin-top: 2px;
		color: var(--sub);
	}
	:is(.title, .field):focus {
		border-color: var(--acc);
		outline: none;
	}
	.favorites {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.favorites > div {
		display: flex;
		align-items: center;
		gap: 4px;
	}
	.again {
		flex: 1;
		min-width: 0;
		min-height: 52px;
		padding: 6px 14px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		border: 1px solid var(--line2);
		border-radius: 12px;
		background: var(--chip);
		font-size: 0.9375rem;
		text-align: left;
		overflow-wrap: anywhere;
		cursor: pointer;
	}
	.again:is(:hover, .on) {
		border-color: var(--acc);
	}
	.again small {
		display: block;
		margin-top: 2px;
		color: var(--sub);
	}
	.again b {
		font: 400 1.375rem var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
	.keep.on {
		color: var(--acc2);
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
		font-size: 0.9375rem;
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
		font: 400 1.625rem var(--disp);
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
		font-size: 0.9375rem;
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
	.none {
		min-height: 44px;
		border: 1px dashed var(--line2);
		border-radius: 12px;
		background: none;
		font-size: 0.875rem;
		color: var(--sub);
		cursor: pointer;
	}
	.none:hover {
		border-color: var(--acc);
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
		font-size: 0.875rem;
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
		font: 400 1.1875rem var(--disp);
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
		font-size: 0.9375rem;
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
		font-size: 0.9375rem;
		color: var(--text2);
		list-style: none;
	}
	.limits summary::-webkit-details-marker {
		display: none;
	}
	.limits summary span + span {
		font-size: 0.875rem;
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
		width: 100%;
		min-height: 56px;
		gap: 10px;
		font-size: 1.125rem;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.why {
		margin-top: 4px;
		font-size: 0.875rem;
		line-height: 1.45;
		color: var(--sub);
	}
	.line {
		font-size: 0.9375rem;
		line-height: 1.45;
		color: var(--text2);
	}
	.line b {
		font-weight: 600;
		color: var(--acc2);
	}
	.cascades details {
		border-top: 1px solid var(--line);
	}
	.cascades summary {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		font-size: 0.9375rem;
		color: var(--text);
	}
	.cascades summary b {
		font-weight: 600;
		color: var(--acc2);
	}
	.cascades .why {
		margin: 0 0 12px;
		white-space: pre-line;
	}
	.special {
		padding: 10px 14px;
		border: 1px solid var(--c);
		border-radius: 14px;
		background: color-mix(in srgb, var(--c) 12%, transparent);
	}
	.special p:first-child {
		font: 400 1.25rem var(--disp);
		color: var(--c);
	}
	.catastrophique {
		--c: var(--good);
	}
	.mortel {
		--c: var(--bad);
	}
	.holy {
		font-size: 0.9375rem;
		line-height: 1.45;
		color: var(--text2);
	}
	.holy b {
		font-weight: 600;
		color: var(--good);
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
		font-size: 0.875rem;
		color: var(--sub);
	}
</style>
