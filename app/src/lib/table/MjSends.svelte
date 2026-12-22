<script lang="ts">
	import { cancelSend, listSends, sendTo, watchSends, type Send, type Sent } from '#lib/supabase/sends.ts';
	import { relativeTime } from '#lib/time.ts';

	/** Pour le MJ : envoyer une Condition ou de l'XP sur les fiches, et voir ce que chacun en a fait. */
	interface Props {
		tableId: string;
		characters: { id: string; name: string; player: string }[];
	}
	let { tableId, characters }: Props = $props();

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

	let kind = $state<Sent['kind']>('condition');
	let error = $state('');
	let done = $state('');
	let busy = $state(false);

	let name = $state('');
	let effet = $state('');
	let resolution = $state('');
	let chosen = $state<string[]>([]);
	const targets = $derived(characters.filter((c) => chosen.includes(c.id)));

	let label = $state('');
	let amounts = $state<Record<string, number | null>>({});
	const gains = $derived(characters.flatMap((c) => ((amounts[c.id] ?? 0) > 0 ? [{ character: c.id, content: { kind: 'xp' as const, amount: Math.floor(amounts[c.id]!), label: label.trim() } }] : [])));
	function everyone(e: Event & { currentTarget: HTMLInputElement }) {
		const n = e.currentTarget.valueAsNumber;
		amounts = Object.fromEntries(characters.map((c) => [c.id, Number.isNaN(n) ? null : n]));
	}

	async function run(fn: () => Promise<void>, ok: string) {
		busy = true;
		error = done = '';
		try {
			await fn();
			done = ok;
			await load();
		} catch (e) {
			error = `Pas envoyé : ${(e as Error).message}.`;
		}
		busy = false;
	}
	function show(k: Sent['kind']) {
		kind = k;
		error = done = '';
	}
	const names = (ids: string[]) => ids.map((id) => characters.find((c) => c.id === id)?.name ?? 'Personnage parti').join(', ');

	function sendCondition(e: SubmitEvent) {
		e.preventDefault();
		if (!name.trim() || !targets.length) return void (error = name.trim() ? 'Choisis au moins un personnage.' : 'Donne un nom à la Condition.');
		const content: Sent = { kind: 'condition', name: name.trim(), effet: effet.trim(), resolution: resolution.trim() };
		void run(async () => {
			await sendTo(tableId, targets.map((c) => ({ character: c.id, content })));
			name = effet = resolution = '';
			chosen = [];
		}, `« ${content.name} » envoyée à ${names(chosen)}.`);
	}
	function sendXp(e: SubmitEvent) {
		e.preventDefault();
		if (!gains.length) return void (error = 'Donne de l’XP à au moins un personnage.');
		void run(async () => {
			await sendTo(tableId, gains);
			amounts = {};
			label = '';
		}, `XP envoyée à ${names(gains.map((g) => g.character))}.`);
	}

	const STATUS = {
		condition: { envoye: 'Pas encore reçue', recu: 'Active', fini: 'Résolue' },
		xp: { envoye: 'À prendre en compte', recu: 'À prendre en compte', fini: 'Prise en compte' }
	};
	/** Les Conditions actives et l'XP en attente d'abord ; le reste sous « Terminés ». */
	const open = $derived(sends.filter((s) => s.status !== 'fini'));
	const closed = $derived(sends.filter((s) => s.status === 'fini'));
</script>

{#snippet row(s: Send)}
	<li>
		<span class="what"><b>{s.content.kind === 'xp' ? `+${s.content.amount} XP` : s.content.name}</b>{#if s.content.kind === 'xp' && s.content.label}<span>{s.content.label}</span>{/if}</span>
		<span>{names([s.character])}</span>
		<span class={['state', s.status]}>{STATUS[s.content.kind][s.status]}</span>
		<span class="date">{relativeTime(s.at)}</span>
		{#if s.status === 'envoye'}<button type="button" class="link" disabled={busy} onclick={() => run(() => cancelSend(s.id), 'Envoi annulé.')}>Annuler</button>{:else}<span></span>{/if}
	</li>
{/snippet}

<section class="surface">
	<div class="bar">
		<h2>Envoyer aux joueurs</h2>
		<div class="kinds" role="group" aria-label="Quoi envoyer">
			<button type="button" aria-pressed={kind === 'condition'} onclick={() => show('condition')}>Une Condition</button>
			<button type="button" aria-pressed={kind === 'xp'} onclick={() => show('xp')}>De l’XP</button>
		</div>
	</div>

	{#if !characters.length}
		<p class="hint">Aucun joueur n’a encore de personnage actif à cette table.</p>
	{:else if kind === 'condition'}
		<form onsubmit={sendCondition}>
			<label class="field">Nom <input type="text" bind:value={name} maxlength="120" placeholder="Maudit par la Norne" /></label>
			<div class="two">
				<label class="field">Description <textarea bind:value={effet} rows="3" maxlength="4000"></textarea></label>
				<label class="field">Résolution <textarea bind:value={resolution} rows="3" maxlength="4000"></textarea></label>
			</div>
			<fieldset>
				<legend>À qui</legend>
				{#each characters as c (c.id)}
					<label class={['who', { on: chosen.includes(c.id) }]}><input type="checkbox" value={c.id} bind:group={chosen} /> {c.name} <span>{c.player}</span></label>
				{/each}
			</fieldset>
			<button class="btn primary" disabled={busy}>Envoyer la Condition</button>
		</form>
	{:else}
		<form onsubmit={sendXp}>
			<div class="two">
				<label class="field">Séance <input type="text" bind:value={label} maxlength="120" placeholder="Séance 12" /></label>
				<label class="field">La même XP pour tous <input type="number" min="0" max="999" inputmode="numeric" placeholder="0" oninput={everyone} /></label>
			</div>
			<fieldset class="amounts">
				<legend>Ou joueur par joueur</legend>
				{#each characters as c (c.id)}
					<label><span class="name">{c.name} <span>{c.player}</span></span> <input type="number" min="0" max="999" inputmode="numeric" placeholder="0" bind:value={amounts[c.id]} /> XP</label>
				{/each}
			</fieldset>
			<button class="btn primary" disabled={busy}>Envoyer l’XP</button>
		</form>
	{/if}
	<p class={['message', { error }]} role="status">{error || done}</p>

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
</section>

<style>
	section {
		padding: clamp(18px, 3vw, 28px);
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.bar {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px 24px;
	}
	h2 {
		font-size: 26px;
		color: var(--acc2);
	}
	h3 {
		font: 500 16px var(--body);
		color: var(--text2);
	}
	.kinds {
		display: flex;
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
		font-size: 14px;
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
		width: 18px;
		height: 18px;
		accent-color: var(--acc);
	}
	.who span,
	.name span {
		font-size: 14px;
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
	.message,
	.hint {
		margin: 0;
		color: var(--sub);
	}
	.message {
		color: var(--acc2);
	}
	.message.error {
		color: #e07a77;
	}
	.message:empty {
		display: none;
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
		font-size: 15px;
		color: var(--text2);
	}
	.what {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
	}
	.what span,
	.date {
		font-size: 14px;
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
		color: #6fc48d;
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
	@media (max-width: 760px) {
		li {
			grid-template-columns: minmax(0, 1fr) auto;
			padding-block: 8px;
		}
		.amounts label {
			grid-template-columns: minmax(0, 1fr) 88px auto;
		}
	}
</style>
