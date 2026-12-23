<script lang="ts">
	import type { TableRow } from '#lib/supabase/tables.ts';
	import { TableCounters, type CounterKey } from './counters.svelte.ts';

	interface Props {
		table: TableRow;
		/** Seul le MJ modifie ; les joueurs voient les valeurs en direct. */
		editable: boolean;
		onsaved: (key: CounterKey, value: number) => void;
	}
	let { table, editable, onsaved }: Props = $props();

	const counters = new TableCounters(() => table, (key, value) => onsaved(key, value));

	const items: { key: CounterKey; label: string; hint: string }[] = [
		{ key: 'momentum', label: 'Momentum', hint: 'Réserve commune de la table.' },
		{ key: 'collateraux', label: 'Dés Collatéraux', hint: 'Dommages Collatéraux en jeu.' }
	];
</script>

<section class="counters" aria-label="Réserves de la table">
	{#each items as it (it.key)}
		<div class="counter surface">
			<p class="eyebrow">{it.label}</p>
			<div class="row">
				{#if editable}
					<button type="button" class="step" aria-label="{it.label} moins un" onclick={() => counters.bump(it.key, -1)}>−</button>
				{/if}
				{#key counters.shown(it.key)}
					<span class="value" aria-live="polite">{counters.shown(it.key)}</span>
				{/key}
				{#if editable}
					<button type="button" class="step" aria-label="{it.label} plus un" onclick={() => counters.bump(it.key, 1)}>+</button>
				{/if}
			</div>
			<p class="hint">{it.hint}{editable ? '' : ' Modifié par le MJ.'}</p>
		</div>
	{/each}
	{#if counters.error}<p class="error" role="alert">{counters.error}</p>{/if}
</section>

<style>
	.counters {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
		gap: 16px;
	}
	.counter {
		padding: 18px 22px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.row {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.value {
		font: 400 2.75rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
		min-width: 1.5ch;
		text-align: center;
		animation: focus 0.5s var(--ease-out);
	}
	.step {
		width: 44px;
		height: 44px;
		border-radius: 50%;
		border: 1px solid var(--line);
		background: none;
		color: var(--text);
		font-size: 1.375rem;
		cursor: pointer;
	}
	.step:hover {
		border-color: var(--acc);
	}
	.hint {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.error {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--acc2);
	}
</style>
