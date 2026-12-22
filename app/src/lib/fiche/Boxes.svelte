<script lang="ts">
	import { levelAfterClick } from './rules.ts';

	/** Réserve de 10 cases : Momentum, Dés Collatéraux, Dés Divins. */
	interface Props {
		label: string;
		value: number;
		color?: string;
		/** Valeur tenue par le MJ. */
		disabled?: boolean;
		onpick: (value: number) => void;
	}
	let { label, value, color = 'var(--acc)', disabled = false, onpick }: Props = $props();
</script>

<div class="boxes" role="group" aria-label={label} style="--c: {color}">
	{#each { length: 10 }, i (i)}
		<button
			type="button"
			{disabled}
			class={{ on: i < value }}
			aria-label="{label} {i + 1}"
			aria-pressed={i < value}
			onclick={() => onpick(levelAfterClick(value, i + 1))}
		></button>
	{/each}
</div>

<style>
	.boxes {
		display: grid;
		grid-template-columns: repeat(10, minmax(0, 34px));
	}
	button {
		height: 44px;
		padding: 0;
		border: 0;
		background: none;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	button::before {
		content: '';
		width: 22px;
		height: 22px;
		border-radius: 6px;
		border: 1.5px solid var(--line2);
		transition:
			background-color 0.25s,
			transform 0.35s var(--ease-spring);
	}
	button:active::before {
		transform: scale(1.25);
	}
	button:disabled {
		cursor: default;
	}
	.on::before {
		background: var(--c);
		border-color: var(--c);
	}
</style>
