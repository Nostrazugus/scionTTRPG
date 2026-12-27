<script lang="ts">
	import ImageInput from '#lib/ui/ImageInput.svelte';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { MAX_IMAGES, type Lieu, type Pnj } from './registre.ts';

	/** Images d'un PNJ ou d'un lieu. La première est son portrait, ou l'image principale. */
	interface Props {
		c: Campaign;
		kind: 'pnj' | 'lieux';
		e: Pnj | Lieu;
		/** On peut en ajouter. */
		editing?: boolean;
		size?: number;
		/** Commencer après la première, déjà montrée ailleurs. */
		from?: number;
		to?: number;
	}
	let { c, kind, e, editing = false, size = 96, from = 0, to }: Props = $props();
	const images = $derived(e.images ?? []);
	const first = $derived(kind === 'pnj' ? 'Portrait' : 'Image principale');
	let shown = $state('');
	let asking = $state(false);
	let busy = $state(false);
	let error = $state('');
	async function add(file: File) {
		busy = true;
		error = '';
		await c.addImage(kind, e.id, file).catch((x: Error) => (error = `Image non ajoutée : ${x.message}.`));
		busy = false;
	}
	function open(path: string) {
		asking = false;
		shown = path;
	}
</script>

{#if images.length > from || editing}
	<div class="images">
		{#each images.slice(from, to) as path, i (path)}
			<button type="button" class={{ first: editing && i + from === 0 }} aria-label="{i + from === 0 ? first : `Image ${i + from + 1}`} de {e.nom || 'Sans nom'}, voir en grand" onclick={() => open(path)}>
				<Picture {path} name={e.nom} {size} />
				{#if editing && i + from === 0}<span class="sub">{first}</span>{/if}
			</button>
		{/each}
		{#if editing}
			{#if images.length < MAX_IMAGES}<ImageInput label="Ajouter une image" quiet {busy} onpick={add} />{:else}<span class="sub">{MAX_IMAGES} images au plus.</span>{/if}
		{/if}
	</div>
	{#if editing && images.length}<p class="sub">Clique sur une image pour la voir en grand, la choisir comme {first.toLowerCase()} ou la supprimer.</p>{/if}
	{#if error}<p role="alert">{error}</p>{/if}
{/if}
{#if shown}
	<Lightbox path={shown} name={e.nom || 'Sans nom'} onclose={() => (shown = '')}>
		{#snippet actions()}
			{#if c.archived}<!-- Rien à changer. -->
			{:else if asking}
				<button type="button" class="btn primary" onclick={() => { c.dropImage(kind, e.id, shown); shown = ''; }}>Confirmer : supprimer</button>
				<button type="button" class="btn quiet" onclick={() => (asking = false)}>Garder</button>
			{:else}
				{#if images[0] !== shown}<button type="button" class="btn" onclick={() => { e.images = [shown, ...images.filter((x) => x !== shown)]; shown = ''; }}>{kind === 'pnj' ? 'En faire son portrait' : 'En faire l’image principale'}</button>{/if}
				<button type="button" class="btn quiet" onclick={() => (asking = true)}>Supprimer</button>
			{/if}
		{/snippet}
	</Lightbox>
{/if}

<style>
	.images {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	button:not(.btn) {
		padding: 0;
		border: 0;
		background: none;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		cursor: zoom-in;
	}
	button:not(.btn):hover :global(.picture) {
		box-shadow: 0 0 0 2px var(--acc);
	}
	.first :global(.picture) {
		box-shadow: 0 0 0 2px var(--acc);
	}
</style>
