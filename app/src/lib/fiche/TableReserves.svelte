<script lang="ts">
	import type { TableRow } from '#lib/supabase/tables.ts';

	/** Momentum et Dés Collatéraux de la table, en direct ; seul le MJ les change. */
	let { table }: { table: TableRow } = $props();
	const rows = $derived([
		{ label: 'Momentum', value: table.momentum ?? 0, color: 'var(--acc)' },
		{ label: 'Dés Collatéraux', value: table.collateraux ?? 0, color: '#e07a77' }
	]);
</script>

<section aria-label="Réserves de la table {table.name}">
	<p>Réserves de la table</p>
	<dl aria-live="polite">
		{#each rows as r (r.label)}
			<div>
				<dt>{r.label}</dt>
				{#key r.value}<dd style={r.value ? `color: ${r.color}` : undefined}>{r.value}</dd>{/key}
			</div>
		{/each}
	</dl>
</section>

<style>
	section {
		flex-shrink: 0;
		min-width: 198px;
		padding: 14px 16px 12px;
		border: 1px solid var(--line);
		border-radius: 16px;
		background: var(--panel);
	}
	p {
		margin: 0;
		font-size: 13px;
		color: var(--sub);
	}
	dl {
		margin: 0;
	}
	div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 24px;
		min-height: 40px;
	}
	dt {
		font-size: 14px;
		color: var(--sub);
	}
	dd {
		margin: 0;
		font: 600 30px/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--sub);
		animation: focus 0.5s var(--ease-out);
	}
</style>
