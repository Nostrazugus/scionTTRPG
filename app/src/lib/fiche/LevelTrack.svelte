<script lang="ts">
	import { levelAfterClick } from './rules.ts';

	/** Niveaux (ronds) et points dépensés (carrés), colonne par colonne : Légende, Conscience, Héritage. */
	interface Props {
		label: string;
		total: number;
		spent: number;
		columns?: number;
		/** Niveau le plus haut accessible (plafond du Rang). */
		max?: number;
		color?: string;
		onpick: (total: number, spent: number) => void;
	}
	let { label, total, spent, columns = 12, max = columns, color = 'var(--acc)', onpick }: Props = $props();

	function pickTotal(pos: number) {
		const next = levelAfterClick(total, pos);
		onpick(next, Math.min(spent, next));
	}
</script>

<div class="track" role="group" aria-label={label} style="--c: {color}; --n: {columns}">
	{#each { length: columns }, i (i)}
		{const pos = $derived(i + 1)}
		<div class="col">
			<span class={['num', { lit: pos <= total }]} aria-hidden="true">{pos}</span>
			<button
				type="button"
				class={['mark', 'round', { on: pos <= total }]}
				disabled={pos > max && pos > total}
				aria-label="{label} {pos}"
				aria-pressed={pos <= total}
				onclick={() => pickTotal(pos)}
			></button>
			<button
				type="button"
				class={['mark', { on: pos <= spent }]}
				disabled={pos > total}
				aria-label="{label}, point dépensé {pos}"
				aria-pressed={pos <= spent}
				onclick={() => onpick(total, levelAfterClick(spent, pos))}
			></button>
		</div>
	{/each}
</div>

<style>
	.track {
		display: grid;
		grid-template-columns: repeat(var(--n), minmax(0, 56px));
		row-gap: 14px;
	}
	.col {
		display: flex;
		flex-direction: column;
		align-items: center;
	}
	.num {
		font-size: 0.8125rem;
		line-height: 1.0625rem;
		font-variant-numeric: tabular-nums;
		color: var(--muted);
	}
	.lit {
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--acc2);
	}
	.mark {
		width: 100%;
		height: 40px;
		padding: 0;
		border: 0;
		background: none;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.mark::before {
		content: '';
		width: 22px;
		height: 22px;
		border-radius: 6px;
		border: 1.5px solid var(--line2);
		transition:
			background-color 0.25s,
			transform 0.35s var(--ease-spring);
	}
	.round::before {
		border-radius: 50%;
		width: 26px;
		height: 26px;
	}
	.on::before {
		background: var(--c);
		border-color: var(--c);
	}
	.mark:active::before {
		transform: scale(1.25);
	}
	.mark:disabled {
		cursor: default;
	}
	.mark:disabled:not(.on)::before {
		opacity: 0.35;
	}
	@media (max-width: 640px) {
		.track {
			grid-template-columns: repeat(6, 1fr);
		}
		.mark {
			height: 44px;
		}
	}
</style>
