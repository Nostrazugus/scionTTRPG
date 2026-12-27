<script lang="ts">
	import type { Campaign } from './campaign.svelte.ts';
	import { POOLS, poolSize, type Pnj } from './registre.ts';

	/** Réserves d'un PNJ : les toucher remplit le lanceur de dés. */
	let { c, p, small = false }: { c: Campaign; p: Pnj; small?: boolean } = $props();
</script>

{#each POOLS as [key, label] (key)}
	{const dice = $derived(poolSize(p[key]))}
	{#if dice && !c.archived}<button type="button" class={small ? 'chip' : 'stat'} title="Lancer {dice} dés pour {p.nom || 'ce PNJ'}" onclick={() => c.openDice(p.nom, dice)}>{label} <b>{p[key]}</b></button>
	{:else if p[key]}<div class={small ? 'chip' : 'stat'}>{label} <b>{p[key]}</b></div>{/if}
{/each}

<style>
	button.stat {
		border: 1px solid var(--line2);
		font-family: inherit;
		text-align: left;
		cursor: pointer;
	}
	button:hover {
		border-color: var(--acc);
	}
	button.chip {
		min-height: 36px;
		border: 1px solid var(--line2);
		background: none;
	}
	.chip b {
		font-weight: 600;
		color: var(--acc2);
	}
</style>
