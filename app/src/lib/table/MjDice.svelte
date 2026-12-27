<script lang="ts">
	import { tick, untrack } from 'svelte';
	import DiceScore from '#lib/fiche/DiceScore.svelte';
	import { AGAIN, againText, outcome, plural, rollDice, threshold, thresholds } from '#lib/fiche/dice.ts';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import type { RollFeed } from '#lib/fiche/rolls.svelte.ts';
	import RollLog from '#lib/fiche/RollLog.svelte';
	import Stepper from '#lib/fiche/Stepper.svelte';
	import type { Roll } from '#lib/supabase/rolls.ts';
	import type { Member } from '#lib/supabase/tables.ts';

	/** Lanceur du MJ : un nombre de dés, sans fiche, et le choix de qui voit le jet. */
	interface Props {
		feed: RollFeed;
		/** Joueurs de la table, sans le MJ. */
		players: Member[];
		nameOf: (id: string) => string;
		/** Réserve d'un PNJ touchée dans le registre : elle remplit le lanceur. */
		ask?: { name: string; pool: number } | null;
	}
	let { feed, players, nameOf, ask = null }: Props = $props();

	// « Moi seul » au départ : rien ne se montre par oubli.
	const AUDIENCES: [Roll['audience'], string][] = [['mj', 'Moi seul'], ['tous', 'Tout le monde'], ['choix', 'Joueurs choisis']];
	const usual = threshold('');
	const MAX = 40;

	let name = $state('');
	let title = $state('');
	let pool = $state(5);
	let difficulty = $state(1);
	let enhancements = $state(0);
	let complications = $state(0);
	let goal = $state(usual);
	let again = $state(AGAIN.normal);
	let audience = $state<Roll['audience']>('mj');
	let picked = $state<string[]>([]);
	/** Un joueur retiré de la table entre-temps ne compte plus. */
	const viewers = $derived(players.filter((p) => picked.includes(p.user_id)).map((p) => p.user_id));

	let last = $state.raw<Roll | null>(null);
	let rolling = $state(false);
	let failed = $state(false);
	let box: HTMLElement | undefined = $state();
	const result = $derived(last && outcome(last.dice, last.setup));

	async function launch() {
		if (rolling || (audience === 'choix' && !viewers.length)) return;
		const roll: Roll = {
			id: crypto.randomUUID(), character: name.trim() || 'MJ', title: title.trim(), label: '', at: new Date().toISOString(),
			audience, viewers: audience === 'choix' ? viewers : [], dice: rollDice(pool, again),
			setup: { pool, threshold: goal, again, divine: 0, difficulty, enhancements, complications, momentum: 0, specialty: false }
		};
		last = roll;
		failed = false;
		if (tray.prefs.animated && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
			rolling = true;
			await tick();
			box?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
			await new Promise((r) => setTimeout(r, 900));
			rolling = false;
		}
		await feed.send(roll).catch(() => (failed = last === roll));
	}
	function reset() {
		last = null;
		title = '';
		pool = 5;
		difficulty = 1;
		enhancements = complications = 0;
		goal = usual;
		again = AGAIN.normal;
	}
	$effect(() => {
		if (!ask) return;
		const { name: who, pool: dice } = ask;
		untrack(() => {
			reset();
			name = who;
			pool = Math.min(MAX, dice);
		});
	});
</script>

<div class="mj" bind:this={box}>
	{#if last && result}
		<section aria-live="polite" aria-busy={rolling}>
			<DiceScore roll={last} {rolling} />
			{#if !rolling}
				{#if result.state === 'success'}
					<p><b>{result.left}</b> succès à dépenser{last.setup.complications ? `, ${plural(last.setup.complications, 'Complication')} à racheter ou à subir` : ''}</p>
				{/if}
				{#if failed}<p role="alert">Ce jet n’a pas pu être envoyé à la table : toi seul le vois.</p>{/if}
			{/if}
		</section>
	{:else}
		<div class="names">
			<label class="field">Qui lance <input type="text" maxlength="60" bind:value={name} placeholder="MJ" autocomplete="off" /></label>
			<label class="field">Titre du jet <input type="text" maxlength="60" bind:value={title} placeholder="Facultatif" autocomplete="off" /></label>
		</div>
		<div class="settings">
			<Stepper label="Nombre de dés" min={1} max={MAX} value={pool} color="var(--acc2)" onpick={(v) => (pool = v)} />
			<Stepper label="Difficulté" min={1} value={difficulty} onpick={(v) => (difficulty = v)} />
			<Stepper label="Améliorations" value={enhancements} color="var(--good)" onpick={(v) => (enhancements = v)} />
			<Stepper label="Complications" value={complications} color="var(--bad)" onpick={(v) => (complications = v)} />
			<Stepper label="Succès à partir de" value={goal} text={goal === 10 ? '10' : `${goal}+`} min={2} max={10} color={goal !== usual ? 'var(--acc2)' : undefined} onpick={(v) => (goal = v)} />
			<Stepper label="Relance à partir de" value={again} text={againText(again)} min={AGAIN.min} max={AGAIN.never} color={again !== AGAIN.normal ? 'var(--acc2)' : undefined} onpick={(v) => (again = v)} />
		</div>
		<div class="switch" role="radiogroup" aria-label="Qui voit ce jet">
			{#each AUDIENCES as [id, text] (id)}
				<button type="button" role="radio" aria-checked={audience === id} onclick={() => (audience = id)}>{text}</button>
			{/each}
		</div>
		{#if audience === 'choix'}
			<fieldset>
				<legend>Joueurs qui verront ce jet</legend>
				{#each players as p (p.user_id)}
					<label><input type="checkbox" value={p.user_id} bind:group={picked} /> {p.display_name}</label>
				{:else}
					<p>Aucun autre joueur à cette table pour l’instant.</p>
				{/each}
			</fieldset>
		{/if}
	{/if}
	<details open>
		<summary>Jets de la séance</summary>
		<RollLog {feed} removable {nameOf} />
	</details>
	<div class="foot">
		{#if last}
			<div class="duo">
				<button type="button" class="btn" disabled={rolling} onclick={() => (last = null)}>Mêmes réglages</button>
				<button type="button" class="btn" disabled={rolling} onclick={reset}>Nouveau jet</button>
			</div>
		{:else}
			<button type="button" class="btn primary launch" disabled={audience === 'choix' && !viewers.length} onclick={launch}>Lancer {plural(pool, 'dé')} <small>{thresholds(goal, again)}</small></button>
		{/if}
	</div>
</div>

<style>
	.mj,
	section {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	details {
		border-top: 1px solid var(--line);
	}
	summary {
		min-height: 44px;
		padding-block: 12px;
		font-size: 0.875rem;
		color: var(--sub);
		cursor: pointer;
	}
	.names,
	.settings {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
		gap: 10px 32px;
	}
	.names input {
		width: 100%;
	}
	p {
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.45;
		color: var(--text2);
	}
	b {
		font-weight: 600;
		color: var(--acc2);
	}
	.switch {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
		padding: 4px;
		border: 1px solid var(--line);
		border-radius: 14px;
		background: var(--bg);
	}
	.switch button {
		min-height: 44px;
		padding: 4px;
		border: 0;
		border-radius: 10px;
		background: none;
		font-size: 0.9375rem;
		color: var(--sub);
		cursor: pointer;
	}
	.switch [aria-checked='true'] {
		background: var(--chip);
		color: var(--acc2);
	}
	fieldset {
		margin: 0;
		padding: 0;
		border: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 0 24px;
	}
	legend {
		padding: 0;
		font-size: 0.875rem;
		color: var(--sub);
	}
	fieldset label {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		font-size: 0.9375rem;
		color: var(--text2);
		cursor: pointer;
	}
	fieldset input {
		width: 22px;
		height: 22px;
		margin: 0;
		accent-color: var(--acc);
	}
	.launch {
		width: 100%;
		flex-wrap: wrap;
		min-height: 56px;
		gap: 0 10px;
		font-size: 1.125rem;
	}
	small {
		font-size: 0.8125rem;
		font-weight: 400;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
	.duo {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
</style>
