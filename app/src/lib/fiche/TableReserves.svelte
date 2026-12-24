<script lang="ts">
	import type { TableRow } from '#lib/supabase/tables.ts';

	/** Momentum et Dés Collatéraux de la table, en direct ; seul le MJ les change. */
	let { table }: { table: TableRow } = $props();
	const rows = $derived([
		{ label: 'Momentum', name: 'Momentum', value: table.momentum ?? 0, color: 'var(--acc)' },
		{ label: 'Collatéraux', name: 'Dés Collatéraux', value: table.collateraux ?? 0, color: 'var(--bad)' }
	]);
</script>

<dl aria-label="Réserves de la table {table.name}" aria-live="polite">
	{#each rows as r (r.label)}
		<div>
			<dt title={r.name}>{r.label}</dt>
			{#key r.value}<dd style={r.value ? `color: ${r.color}` : undefined}>{r.value}</dd>{/key}
		</div>
	{/each}
</dl>

<style>
	dl {
		margin: 0;
		display: flex;
		align-items: center;
		gap: 4px 14px;
		min-height: 44px;
		padding: 0 14px;
		border: 1px solid var(--line);
		border-radius: 12px;
	}
	div {
		display: flex;
		align-items: baseline;
		gap: 6px;
	}
	dt {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	dd {
		margin: 0;
		font-size: 1.0625rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		color: var(--sub);
		animation: focus 0.5s var(--ease-out);
	}
	@media (max-width: 760px) {
		dl {
			gap: 4px 10px;
			padding: 0 10px;
		}
	}
</style>
