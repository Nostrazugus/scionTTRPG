<script lang="ts">
	import type { Die, Setup } from '#lib/fiche/dice.ts';
	import { keep } from '#lib/kept.svelte.ts';
	import Stepper from '#lib/fiche/Stepper.svelte';
	import { add, back, leave, move, next, position, setScore, show, start, swaps, take, taker, type Entry, type Slot, type Track } from './initiative.ts';
	import InitiativeList from './InitiativeList.svelte';
	import StateChoice from './StateChoice.svelte';
	import NpcForm from './NpcForm.svelte';

	/** Pour le MJ : préparer le combat, puis faire avancer la piste. */
	interface Props {
		tableId: string;
		track: Track | null;
		/** Dernier changement pas arrivé chez les joueurs. */
		error?: string;
		characters: { id: string; name: string; player: string }[];
		/** État de chaque PNJ du registre, à montrer ou non aux joueurs. */
		states: Map<string, string>;
		onchange: (t: Track | null) => void;
		onroll: (name: string, dice: Die[], setup: Setup) => void;
		/** PNJ du registre à faire entrer dans le combat. */
		waiting?: { id: string; name: string; pool: number }[];
		onwaited?: (id: string) => void;
	}
	let { tableId, track, error = '', characters, states, onchange, onroll, waiting = [], onwaited }: Props = $props();

	const uid = $props.id();

	/* Préparation */
	// svelte-ignore state_referenced_locally
	const plan = keep(`combat ${tableId}`, { scores: {} as Record<string, number | null>, npcs: [] as Entry[] });
	const ready = $derived([
		...characters.flatMap((c): Entry[] => (typeof plan.scores[c.id] === 'number' ? [{ id: c.id, name: c.name, side: 'pj', shown: true, score: Math.max(0, Math.floor(plan.scores[c.id]!)) }] : [])),
		...plan.npcs
	]);
	function begin() {
		onchange(start(ready));
		plan.scores = {};
		plan.npcs = [];
	}

	/* Combat */
	let open = $state('');
	let adding = $state(false);
	let ending = $state(false);
	/** Un personnage arrivé en cours de combat. */
	const absent = $derived(characters.filter((c) => !track?.fighters.some((f) => f.id === c.id)));
	function end() {
		ending = adding = false;
		open = '';
		onchange(null);
	}
	function join(e: Entry) {
		onchange(add(track!, e));
		adding = false;
	}
</script>

{#snippet expected(onadd: (e: Entry) => void)}
	{#each waiting as w (w.id)}
		<div class="expected">
			<NpcForm known={w} onadd={(e) => { onadd(e); onwaited?.(w.id); }} {onroll} />
			<button type="button" class="link" onclick={() => onwaited?.(w.id)}>Finalement non</button>
		</div>
	{/each}
{/snippet}

{#snippet detail(s: Slot)}
	{const t = $derived(track!)}
	{const who = $derived(taker(t, s))}
	<div class="detail">
		{const others = $derived(swaps(t, s))}
		{#if others.length}
			<div class="pick" role="group" aria-label="Échanger la place de {who.name}">
				<span>Échanger avec</span>
				{#each others as f (f.id)}
					<button type="button" onclick={() => onchange(take(t, s.id, f.id))}>{f.name}</button>
				{/each}
			</div>
		{/if}
		<Stepper label="Succès" value={s.score} max={99} onpick={(n) => onchange(setScore(t, s.id, n))} />
		{#if who.side === 'pnj'}
			<label class="check"><input type="checkbox" checked={who.shown} onchange={(e) => onchange(show(t, who.id, e.currentTarget.checked))} /> Montrer son nom aux joueurs</label>
			<StateChoice track={t} {states} {who} {onchange} />
		{/if}
		<div class="acts">
			<button type="button" class="btn" disabled={t.slots[0] === s} onclick={() => onchange(move(t, s.id, -1))}>Monter</button>
			<button type="button" class="btn" disabled={t.slots.at(-1) === s} onclick={() => onchange(move(t, s.id, 1))}>Descendre</button>
			<button type="button" class="btn" onclick={() => { open = ''; onchange(leave(t, s.id)); }}>Retirer du combat</button>
		</div>
	</div>
{/snippet}

<div class="mj">
	{#if error}<p role="alert">{error}</p>{/if}
	{#if !track}
		<section>
			<h3>Personnages</h3>
			<p>Entre les succès de chacun. Vide : il ne participe pas.</p>
			<div class="pcs">
				{#each characters as c (c.id)}
					<label><span>{c.name} <small>{c.player}</small></span> <input type="number" min="0" max="99" inputmode="numeric" placeholder="–" bind:value={plan.scores[c.id]} /></label>
				{/each}
			</div>
		</section>
		<section>
			<h3>PNJ</h3>
			{#if plan.npcs.length}
				<ul>
					{#each plan.npcs as n, i (n)}
						<li><b>{n.score}</b> <span>{n.name}</span> <button type="button" class="link" onclick={() => plan.npcs.splice(i, 1)}>Retirer</button></li>
					{/each}
				</ul>
			{/if}
			{@render expected((e) => plan.npcs.push(e))}
			<NpcForm onadd={(e) => plan.npcs.push(e)} {onroll} />
		</section>
		<div class="begin">
			<button type="button" class="btn primary big" disabled={ready.length < 2} aria-describedby="{uid}-two" onclick={begin}>Commencer le combat</button>
			{#if ready.length < 2}<p id="{uid}-two">Il faut au moins deux participants.</p>{/if}
		</div>
	{:else}
		<p class="round">Round <b>{track.round}</b></p>
		<InitiativeList {track} {open} onopen={(id) => (open = id)} {detail} />
		<div class="steps">
			<button type="button" class="btn" disabled={position(track) === 0} onclick={() => onchange(back(track))}>Revenir</button>
			<button type="button" class="btn primary big" onclick={() => { open = ''; onchange(next(track)); }}>{position(track) === track.slots.length - 1 ? `Round ${track.round + 1}` : 'Suivant'}</button>
		</div>
		<div class="acts">
			<button type="button" class="btn" aria-expanded={adding} onclick={() => (adding = !adding)}>{adding ? 'Fermer l’ajout' : 'Ajouter quelqu’un'}</button>
			<StateChoice {track} {states} {onchange} />
			{#if ending}
				<button type="button" class="btn danger" onclick={end}>Confirmer la fin</button>
				<button type="button" class="btn" onclick={() => (ending = false)}>Annuler</button>
			{:else}
				<button type="button" class="btn" onclick={() => (ending = true)}>Fin du combat</button>
			{/if}
		</div>
		{@render expected((e) => onchange(add(track!, e)))}
		{#if adding}
			{#each absent as c (c.id)}
				<form class="late" onsubmit={(e) => { e.preventDefault(); join({ id: c.id, name: c.name, side: 'pj', shown: true, score: Math.max(0, Math.floor(plan.scores[c.id] ?? 0)) }); plan.scores[c.id] = null; }}>
					<label class="field">{c.name}, succès <input type="number" min="0" max="99" inputmode="numeric" placeholder="0" bind:value={plan.scores[c.id]} /></label>
					<button class="btn" disabled={typeof plan.scores[c.id] !== 'number'}>Ajouter</button>
				</form>
			{/each}
			<NpcForm onadd={join} {onroll} />
		{/if}
	{/if}
</div>

<style>
	.expected {
		padding: 12px;
		border: 1px solid var(--acc);
		border-radius: 14px;
	}
	.begin {
		display: grid;
		gap: 8px;
		text-align: center;
	}
	.mj,
	section,
	.detail {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.mj {
		gap: 20px;
	}
	h3 {
		font: 500 1.0625rem var(--body);
		color: var(--acc2);
	}
	p {
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.45;
		color: var(--sub);
	}
	section p {
		margin-top: -8px;
	}
	.round,
	.round b {
		font: 400 1.25rem var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
	.pcs label {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 76px;
		align-items: center;
		gap: 12px;
		padding-block: 6px;
		border-top: 1px solid var(--line);
		color: var(--text2);
	}
	.pcs input {
		width: 100%;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: var(--bg);
		font: 400 1rem var(--body);
		text-align: center;
		color: var(--text);
	}
	small {
		font-size: 0.875rem;
		color: var(--sub);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	li {
		display: grid;
		grid-template-columns: 30px minmax(0, 1fr) auto;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		border-top: 1px solid var(--line);
		color: var(--text2);
	}
	li b {
		font: 400 1.375rem var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--bad);
	}
	.link {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--sub);
		cursor: pointer;
	}
	.detail {
		padding: 4px 14px 14px;
	}
	.pick,
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.pick button {
		min-height: 44px;
		padding: 0 14px;
		border: 1px solid var(--line2);
		border-radius: 12px;
		background: var(--bg);
		font-size: 0.9375rem;
		color: var(--text2);
		cursor: pointer;
	}
	.pick button:hover {
		border-color: var(--acc);
	}
	.pick {
		align-items: center;
	}
	.pick span {
		font-size: 0.9375rem;
		color: var(--text2);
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
		margin: 0;
		accent-color: var(--acc);
	}
	.acts .btn {
		padding-inline: 14px;
		font-size: 0.9375rem;
	}
	.steps {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		gap: 8px;
	}
	.steps .btn,
	.big {
		min-height: 56px;
	}
	.big {
		font-size: 1.125rem;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.late {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: end;
		gap: 8px;
	}
</style>
