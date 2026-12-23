<script lang="ts">
	import type { Row } from '#lib/data/scion-data.ts';

	/** Rappel de règles repliable, tiré du même fichier que le Codex. */
	interface Props {
		label?: string;
		rows: Row[] | undefined;
		/** Catégories à montrer, dans cet ordre, et leur titre. */
		groups: [category: string, title: string][];
	}
	let { label = 'Rappel des règles', rows = [], groups }: Props = $props();
	const shown = $derived(
		groups.map(([c, title]) => ({ title, rows: rows.filter((r) => String(r.category).startsWith(c)) })).filter((g) => g.rows.length)
	);
</script>

{#if shown.length}
	<details>
		<summary>{label}</summary>
		{#each shown as g (g.title)}
			<h4>{g.title}</h4>
			<dl>
				{#each g.rows as r, i (i)}
					<dt>{r.nom}{#if r.detail && r.detail !== '—'}<span> · {r.detail}</span>{/if}</dt>
					<dd>{r.description}</dd>
				{/each}
			</dl>
		{/each}
	</details>
{/if}

<style>
	summary {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
		width: fit-content;
		cursor: pointer;
		font-size: 0.875rem;
		color: var(--sub);
		list-style: none;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::before {
		content: '›';
		font-size: 1.125rem;
		transition: transform 0.25s;
	}
	details[open] > summary::before {
		transform: rotate(90deg);
	}
	summary:hover {
		color: var(--text);
	}
	h4 {
		margin: 8px 0;
		font: 400 1.125rem var(--disp);
		color: var(--acc2);
	}
	dl {
		margin: 0 0 12px;
		max-width: 75ch;
	}
	dt {
		font-size: 0.9375rem;
		font-weight: 500;
		color: var(--text);
	}
	dt span {
		font-weight: 400;
		color: var(--sub);
	}
	dd {
		margin: 2px 0 12px;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--text2);
	}
</style>
