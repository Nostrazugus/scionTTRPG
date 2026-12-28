<script lang="ts">
	import { placeColor, TYPES_LIEU } from './places.ts';

	/** La légende d'une carte de lieux. Un type touché masque ou remontre ses épingles. */
	interface Props {
		/** Types présents sur la carte ; vide pour un lieu sans type connu. */
		types: string[];
		/** Types masqués. */
		off: string[];
		/** Il y a des lieux qui en contiennent d'autres. */
		rings?: boolean;
		/** Il y a des lieux pas encore révélés. */
		secrets?: boolean;
	}
	let { types, off = $bindable(), rings = false, secrets = false }: Props = $props();
	const shown = $derived([...TYPES_LIEU, ''].filter((t) => types.includes(t)));
	const toggle = (t: string) => (off = off.includes(t) ? off.filter((x) => x !== t) : [...off, t]);
</script>

{#if shown.length}
	<div class="legend">
		<div class="line" role="group" aria-label="Types de lieux montrés sur la carte">
			{#each shown as t (t)}
				<button type="button" class={{ off: off.includes(t) }} aria-pressed={!off.includes(t)} title={off.includes(t) ? 'Remontrer ces épingles' : 'Masquer ces épingles'} onclick={() => toggle(t)}><i style:background={placeColor(t)}></i><span>{t || 'Type non précisé'}</span></button>
			{/each}
		</div>
		{#if rings || secrets}
			<div class="line keys">
				{#if rings}<span><i class="ring"></i>Contient d’autres lieux</span>{/if}
				{#if secrets}<span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 21 20 3" /><circle cx="12" cy="12" r="3" /></svg>Pas encore révélé</span>{/if}
			</div>
		{/if}
	</div>
{/if}

<style>
	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 20px;
		font-size: 0.875rem;
	}
	.line {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
	}
	.keys {
		gap: 4px 16px;
		color: var(--sub);
	}
	button,
	.keys span {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
	}
	button {
		padding: 0 10px;
		border: 0;
		border-radius: 999px;
		background: none;
		cursor: pointer;
	}
	button:hover {
		background: var(--chip);
	}
	i {
		flex: none;
		width: 16px;
		height: 16px;
		border: 2px solid #fff;
		border-radius: 50%;
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.4);
	}
	.ring {
		border: 3px solid #14121c;
		background: #fff;
		box-shadow: 0 0 0 1.5px #fff, 0 0 0 2.5px rgb(0 0 0 / 0.4);
	}
	.off {
		color: var(--sub);
	}
	.off span {
		text-decoration: line-through;
	}
	.off i {
		opacity: 0.35;
	}
	svg {
		width: 18px;
		height: 18px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2;
		stroke-linecap: round;
	}
	@media (pointer: coarse) {
		button {
			min-height: 44px;
		}
	}
</style>
