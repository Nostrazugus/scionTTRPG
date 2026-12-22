<script lang="ts">
	import { levelAfterClick } from './rules.ts';

	/** Niveau de 0 à 5, en points. Recliquer sur le dernier point le retire. */
	interface Props {
		label: string;
		value: number;
		onpick: (value: number) => void;
	}
	let { label, value, onpick }: Props = $props();
</script>

<div class="levels" role="group" aria-label={label}>
	{#each [1, 2, 3, 4, 5] as pos (pos)}
		<button type="button" class={{ on: pos <= value }} aria-label="Niveau {pos}" aria-pressed={pos <= value} onclick={() => onpick(levelAfterClick(value, pos))}></button>
	{/each}
</div>

<style>
	.levels {
		display: flex;
		margin-left: -8px;
	}
	.levels button {
		width: 40px;
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.levels button::before {
		content: '';
		width: 22px;
		height: 22px;
		border-radius: 50%;
		border: 1.5px solid var(--line2);
		transition:
			background-color 0.25s,
			transform 0.35s var(--ease-spring);
	}
	.levels button:active::before {
		transform: scale(1.3);
	}
	.levels .on::before {
		background: var(--acc);
		border-color: var(--acc);
	}
	.levels button:disabled {
		cursor: default;
	}
</style>
