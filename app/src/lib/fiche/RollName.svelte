<script lang="ts">
	import { traitName, type Trait } from './dice.ts';
	import { tray } from './dice.svelte.ts';

	/** Nom d'une Compétence ou d'un Attribut : le toucher l'ajoute au lanceur de dés. */
	let { trait }: { trait: Trait } = $props();
	const on = $derived(tray.open && tray.slots.some((s) => s?.kind === trait.kind && s.key === trait.key));
</script>

<button type="button" class={{ on }} title="Ajouter au lanceur de dés" onclick={() => tray.pick(trait)}>
	{traitName(trait)}
	<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M10 1.5 18 9v3l-8 6.5L2 12V9zM10 1.5 6 11l4 2.5 4-2.5zM2 12l4-1m12 1-4-1m-4 2.5v5" /></svg>
</button>

<style>
	button {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 36px;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		text-align: left;
		color: inherit;
		cursor: pointer;
	}
	svg {
		flex-shrink: 0;
		color: var(--muted);
		transition: color 0.2s;
	}
	button:hover,
	button:hover svg,
	.on,
	.on svg {
		color: var(--acc2);
	}
	button:disabled {
		cursor: default;
		color: inherit;
	}
	button:disabled svg {
		display: none;
	}
</style>
