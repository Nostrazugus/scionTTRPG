<script lang="ts">
	import { updateTable, type TableRow } from '#lib/supabase/tables.ts';

	type Key = 'momentum' | 'collateraux';
	interface Props {
		table: TableRow;
		/** Seul le MJ modifie ; les joueurs voient les valeurs en direct. */
		editable: boolean;
		onsaved: (key: Key, value: number) => void;
	}
	let { table, editable, onsaved }: Props = $props();

	// Clics du MJ pas encore enregistrés : affichés tout de suite, envoyés en une fois
	// après une courte pause, pour que des clics rapides ne se croisent pas.
	let pending = $state<Partial<Record<Key, number>>>({});
	const timers: Partial<Record<Key, ReturnType<typeof setTimeout>>> = {};
	const shown = (key: Key) => pending[key] ?? table[key] ?? 0;
	let error = $state('');

	const items: { key: Key; label: string; hint: string }[] = [
		{ key: 'momentum', label: 'Momentum', hint: 'Réserve commune de la table.' },
		{ key: 'collateraux', label: 'Dés Collatéraux', hint: 'Dommages Collatéraux en jeu.' }
	];

	function bump(key: Key, delta: number) {
		const next = Math.max(0, shown(key) + delta);
		if (next === shown(key)) return;
		pending[key] = next;
		error = '';
		clearTimeout(timers[key]);
		timers[key] = setTimeout(() => save(key, next), 350);
	}

	async function save(key: Key, value: number) {
		try {
			await updateTable(table.id, { [key]: value });
			onsaved(key, value);
		} catch (e) {
			error = `Non enregistré : ${(e as Error).message}`;
		}
		// Un clic plus récent attend peut-être encore : on ne l'efface pas.
		if (pending[key] === value) delete pending[key];
	}
</script>

<section class="counters" aria-label="Réserves de la table">
	{#each items as it (it.key)}
		<div class="counter surface">
			<p class="eyebrow">{it.label}</p>
			<div class="row">
				{#if editable}
					<button type="button" class="step" aria-label="{it.label} moins un" onclick={() => bump(it.key, -1)}>−</button>
				{/if}
				{#key shown(it.key)}
					<span class="value" aria-live="polite">{shown(it.key)}</span>
				{/key}
				{#if editable}
					<button type="button" class="step" aria-label="{it.label} plus un" onclick={() => bump(it.key, 1)}>+</button>
				{/if}
			</div>
			<p class="hint">{it.hint}{editable ? '' : ' Modifié par le MJ.'}</p>
		</div>
	{/each}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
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
		font: 400 44px/1 var(--disp);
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
		font-size: 22px;
		cursor: pointer;
	}
	.step:hover {
		border-color: var(--acc);
	}
	.hint {
		margin: 0;
		font-size: 13px;
		color: var(--muted);
	}
	.error {
		grid-column: 1 / -1;
		margin: 0;
		color: var(--acc2);
	}
</style>
