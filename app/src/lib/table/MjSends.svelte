<script lang="ts">
	import { WOUNDS, type Wound } from '#lib/fiche/wounds.ts';
	import { keep } from '#lib/kept.svelte.ts';
	import { cancelSend, listSends, sendTo, watchSends, type Send, type Sent } from '#lib/supabase/sends.ts';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import { relativeTime } from '#lib/time.ts';

	/** Pour le MJ : envoyer une Condition, une blessure ou de l'XP sur les fiches, et voir ce que chacun en a fait. */
	interface Props {
		tableId: string;
		characters: { id: string; name: string; player: string }[];
		/** PNJ du combat dont les joueurs voient le nom, celui qui joue en premier. */
		foes?: string[];
	}
	let { tableId, characters, foes = [] }: Props = $props();

	let sends = $state.raw<Send[]>([]);
	let unread = $state(false);
	async function load() {
		try {
			sends = await listSends({ table: tableId });
			unread = false;
		} catch {
			unread = true;
		}
	}
	$effect(() => watchSends({ table: tableId }, () => void load()));

	/** L'envoi en préparation. */
	// svelte-ignore state_referenced_locally
	const d = keep(`envoi ${tableId}`, {
		kind: 'condition' as Sent['kind'], name: '', effet: '', resolution: '', chosen: [] as string[],
		sante: 'Contusion' as Wound, wound: '', from: '',
		label: '', amounts: {} as Record<string, number | null>
	});
	let error = $state('');
	let busy = $state(false);

	const targets = $derived(characters.filter((c) => d.chosen.includes(c.id)));
	const all = $derived(targets.length === characters.length);
	const gains = $derived(characters.flatMap((c) => ((d.amounts[c.id] ?? 0) > 0 ? [{ character: c.id, content: { kind: 'xp' as const, amount: Math.floor(d.amounts[c.id]!), label: d.label.trim() } }] : [])));
	/** « La même XP pour tous » : remplit la case de chacun. */
	let same = $state<number | null>(null);
	const everyone = () => (d.amounts = Object.fromEntries(characters.map((c) => [c.id, same])));

	async function run(fn: () => Promise<void>, ok: string) {
		busy = true;
		error = '';
		try {
			await fn();
			say(ok);
			await load();
		} catch (e) {
			error = `Pas envoyé : ${(e as Error).message}.`;
		}
		busy = false;
	}
	function show(k: Sent['kind']) {
		d.kind = k;
		error = '';
	}
	const names = (ids: string[]) => ids.map((id) => characters.find((c) => c.id === id)?.name ?? 'Personnage parti').join(', ');

	function sendCondition(e: SubmitEvent) {
		e.preventDefault();
		if (!d.name.trim() || !targets.length) return void (error = d.name.trim() ? 'Choisis au moins un personnage.' : 'Donne un nom à la Condition.');
		const content: Sent = { kind: 'condition', name: d.name.trim(), effet: d.effet.trim(), resolution: d.resolution.trim() };
		void run(async () => {
			await sendTo(tableId, targets.map((c) => ({ character: c.id, content })));
			d.name = d.effet = d.resolution = '';
			d.chosen = [];
		}, `« ${content.name} » envoyée à ${names(targets.map((c) => c.id))}.`);
	}
	const uid = $props.id();
	function sendWound(e: SubmitEvent) {
		e.preventDefault();
		if (!targets.length) return void (error = 'Choisis au moins un personnage.');
		const content: Sent = { kind: 'blessure', sante: d.sante, name: d.wound.trim(), from: d.from.trim() };
		void run(async () => {
			await sendTo(tableId, targets.map((c) => ({ character: c.id, content })));
			d.wound = '';
			d.chosen = [];
		}, `${content.sante} : envoyée à ${names(targets.map((c) => c.id))}.`);
	}
	/** Ce que montre une ligne de l'historique. */
	const what = (s: Sent): [string, string] => (s.kind === 'xp' ? [`+${s.amount} XP`, s.label] : s.kind === 'blessure' ? [s.sante, [s.name, s.from && `de ${s.from}`].filter(Boolean).join(', ')] : [s.name, '']);

	function sendXp(e: SubmitEvent) {
		e.preventDefault();
		if (!gains.length) return void (error = 'Donne de l’XP à au moins un personnage.');
		void run(async () => {
			await sendTo(tableId, gains);
			d.amounts = {};
			same = null;
			d.label = '';
		}, `XP envoyée à ${names(gains.map((g) => g.character))}.`);
	}

	const TAKEN = { envoye: 'À prendre en compte', recu: 'À prendre en compte', fini: 'Prise en compte' };
	const STATUS = {
		condition: { envoye: 'Pas encore reçue', recu: 'Active', fini: 'Résolue' },
		xp: TAKEN,
		blessure: TAKEN
	};
	/** Les Conditions actives, l'XP et les blessures en attente d'abord ; le reste sous « Terminés ». */
	const open = $derived(sends.filter((s) => s.status !== 'fini'));
	const closed = $derived(sends.filter((s) => s.status === 'fini'));
</script>

{#snippet row(s: Send)}
	<li>
		<span class="what"><b>{what(s.content)[0]}</b>{#if what(s.content)[1]}<span>{what(s.content)[1]}</span>{/if}</span>
		<span>{names([s.character])}</span>
		<span class={['state', s.status]}>{STATUS[s.content.kind][s.status]}</span>
		<span class="date">{relativeTime(s.at)}</span>
		{#if s.status === 'envoye'}<button type="button" class="link" disabled={busy} onclick={() => run(() => cancelSend(s.id), 'Envoi annulé.')}>Annuler</button>{:else}<span></span>{/if}
	</li>
{/snippet}

{#snippet who()}
	<fieldset>
		<legend>À qui</legend>
		{#if characters.length > 1}
			<label class={['who', { on: all }]}><input type="checkbox" checked={all} onchange={(e) => (d.chosen = e.currentTarget.checked ? characters.map((c) => c.id) : [])} /> Tout le groupe</label>
		{/if}
		{#each characters as c (c.id)}
			<label class={['who', { on: d.chosen.includes(c.id) }]}><input type="checkbox" value={c.id} bind:group={d.chosen} /> {c.name} <span>{c.player}</span></label>
		{/each}
	</fieldset>
{/snippet}

<div class="sends">
	<div class="kinds" role="group" aria-label="Quoi envoyer">
		<button type="button" aria-pressed={d.kind === 'condition'} onclick={() => show('condition')}>Une Condition</button>
		<button type="button" aria-pressed={d.kind === 'blessure'} onclick={() => { show('blessure'); d.from ||= foes[0] ?? ''; }}>Une blessure</button>
		<button type="button" aria-pressed={d.kind === 'xp'} onclick={() => show('xp')}>De l’XP</button>
	</div>

	{#if !characters.length}
		<p class="hint">Aucun joueur n’a encore de personnage actif à cette table.</p>
	{:else if d.kind === 'condition'}
		<form onsubmit={sendCondition}>
			<label class="field">Nom <input type="text" bind:value={d.name} maxlength="120" placeholder="Maudit par la Norne" /></label>
			<div class="two">
				<label class="field">Description <textarea bind:value={d.effet} rows="3" maxlength="4000"></textarea></label>
				<label class="field">Résolution <textarea bind:value={d.resolution} rows="3" maxlength="4000"></textarea></label>
			</div>
			{@render who()}
			<button class="btn primary" disabled={busy}>Envoyer la Condition</button>
		</form>
	{:else if d.kind === 'blessure'}
		<form onsubmit={sendWound}>
			<fieldset>
				<legend>Niveau</legend>
				{#each WOUNDS as w (w)}<label class={['who', { on: d.sante === w }]}><input type="radio" name="{uid}-sante" value={w} bind:group={d.sante} /> {w}</label>{/each}
			</fieldset>
			{@render who()}
			<div class="two">
				<label class="field">De la part de (facultatif) <input type="text" bind:value={d.from} maxlength="120" list="{uid}-foes" autocomplete="off" placeholder="Hrungr" /></label>
				<label class="field">Nom de la Blessure (facultatif) <input type="text" bind:value={d.wound} maxlength="120" autocomplete="off" placeholder="Côtes fêlées" /></label>
			</div>
			<datalist id="{uid}-foes">{#each foes as f (f)}<option value={f}></option>{/each}</datalist>
			<p class="hint">Le joueur coche la case d’un toucher : tu ne modifies pas sa fiche.</p>
			<button class="btn primary" disabled={busy}>Envoyer la blessure</button>
		</form>
	{:else}
		<form onsubmit={sendXp}>
			<div class="two">
				<label class="field">Séance <input type="text" bind:value={d.label} maxlength="120" placeholder="Séance 12" /></label>
				<label class="field">La même XP pour tous <input type="number" min="0" max="999" inputmode="numeric" placeholder="0" bind:value={same} oninput={everyone} /></label>
			</div>
			<fieldset class="amounts">
				<legend>Ou joueur par joueur</legend>
				{#each characters as c (c.id)}
					<label><span class="name">{c.name} <span>{c.player}</span></span> <input type="number" min="0" max="999" inputmode="numeric" placeholder="0" bind:value={d.amounts[c.id]} /> XP</label>
				{/each}
			</fieldset>
			<button class="btn primary" disabled={busy}>Envoyer l’XP</button>
		</form>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}

	{#if unread}<p class="hint">Les envois précédents n’ont pas pu être lus.</p>{/if}
	{#if open.length}
		<h3>En cours</h3>
		<ul>{#each open as s (s.id)}{@render row(s)}{/each}</ul>
	{/if}
	{#if closed.length}
		<details>
			<summary>Terminés ({closed.length})</summary>
			<ul>{#each closed as s (s.id)}{@render row(s)}{/each}</ul>
		</details>
	{/if}
</div>

<style>
	/* Se règle sur sa propre largeur : fenêtre flottante, ou page entière. */
	.sends {
		container-type: inline-size;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	h3 {
		font: 500 1rem var(--body);
		color: var(--text2);
	}
	.kinds {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.kinds button {
		min-height: 44px;
		padding: 0 16px;
		border: 1px solid var(--line2);
		border-radius: 12px;
		background: none;
		color: var(--text2);
		cursor: pointer;
	}
	.kinds [aria-pressed='true'] {
		border-color: var(--acc);
		color: var(--acc);
	}
	form {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	form > .btn {
		align-self: flex-start;
	}
	.two {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
		gap: 16px;
	}
	.field :is(input, textarea) {
		box-sizing: border-box;
		width: 100%;
		min-width: 0;
	}
	textarea {
		padding-block: 10px;
		line-height: 1.5;
		resize: vertical;
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		min-width: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	legend {
		padding: 0 0 8px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.who {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 16px;
		border: 1px solid var(--line2);
		border-radius: 12px;
		color: var(--text2);
		cursor: pointer;
	}
	.who.on {
		border-color: var(--acc);
		color: var(--text);
	}
	.who input {
		flex-shrink: 0;
		width: 18px;
		height: 18px;
		accent-color: var(--acc);
	}
	.who span,
	.name span {
		font-size: 0.875rem;
		color: var(--sub);
	}
	.amounts {
		flex-direction: column;
		gap: 0;
	}
	.amounts label {
		display: grid;
		grid-template-columns: minmax(0, 360px) 88px auto;
		align-items: center;
		gap: 12px;
		padding-block: 6px;
		border-top: 1px solid var(--line);
		color: var(--text2);
	}
	.amounts input {
		box-sizing: border-box;
		width: 100%;
		min-height: 44px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
	}
	.error,
	.hint {
		margin: 0;
		color: var(--sub);
	}
	.error {
		color: var(--bad);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 160px 120px 64px;
		align-items: center;
		gap: 2px 16px;
		min-height: 48px;
		border-top: 1px solid var(--line);
		font-size: 0.9375rem;
		color: var(--text2);
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
	}
	.what span,
	.date {
		font-size: 0.875rem;
		color: var(--sub);
	}
	b {
		font-weight: 500;
		color: var(--text);
	}
	.state {
		color: var(--sub);
	}
	.state.recu {
		color: var(--acc);
	}
	.state.fini {
		color: var(--good);
	}
	.link {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		text-align: left;
		color: var(--acc2);
		cursor: pointer;
	}
	summary {
		display: flex;
		align-items: center;
		min-height: 44px;
		cursor: pointer;
		color: var(--sub);
	}
	@container (max-width: 700px) {
		li {
			grid-template-columns: minmax(0, 1fr) auto;
			padding-block: 8px;
		}
		.amounts label {
			grid-template-columns: minmax(0, 1fr) 88px auto;
		}
	}
</style>
