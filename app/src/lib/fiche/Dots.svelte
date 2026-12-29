<script lang="ts">
	import type { Dot } from './sheet.ts';

	/** Cinq points à couleur : chaque clic passe au suivant (vide, création, gagné en jeu, acheté avec de l'XP). */
	interface Props {
		label: string;
		dots: Dot[];
		/** Points donnés par un Chemin, non modifiables. */
		locked?: boolean[];
		/** D'où viennent les points verrouillés, montré au survol. */
		origin?: string;
		onpick: (index: number) => void;
	}
	let { label, dots, locked = [], origin = 'Donné par un Chemin', onpick }: Props = $props();
	const NAMES = ['vide', 'création', 'gagné en jeu', 'acheté avec de l’XP'];
</script>

<div class="dots" role="group" aria-label={label}>
	{#each dots as v, i (i)}
		<button
			type="button"
			class={['dot', locked[i] ? 'locked' : `s${v}`]}
			disabled={locked[i]}
			title={locked[i] ? origin : undefined}
			aria-label="{label}, point {i + 1} : {locked[i] ? origin : NAMES[v]}"
			onclick={() => onpick(i)}
		></button>
	{/each}
</div>

<style>
	.dots {
		display: flex;
	}
	.dot {
		width: 30px;
		height: 36px;
		padding: 0;
		border: 0;
		background: none;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.dot::before {
		content: '';
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 1.5px solid var(--line2);
		transition:
			background-color 0.25s,
			transform 0.35s var(--ease-spring);
	}
	.dot:active::before {
		transform: scale(1.3);
	}
	.dot:disabled {
		cursor: default;
	}
	.s1::before {
		background: var(--acc);
		border-color: var(--acc);
	}
	.s2::before {
		background: #9a78e0;
		border-color: #9a78e0;
	}
	.s3::before {
		background: #55ad74;
		border-color: #55ad74;
	}
	.locked::before {
		background: #cf5b58;
		border-color: #cf5b58;
	}
	@media (max-width: 640px) {
		.dot {
			flex: 0 1 38px;
			width: 38px;
			height: 44px;
		}
	}
</style>
