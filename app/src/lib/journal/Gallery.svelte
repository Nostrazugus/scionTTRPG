<script lang="ts">
	import type { JournalImage } from '#lib/supabase/journal.ts';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import { pictures } from '#lib/ui/pictures.svelte.ts';

	/** Images d'un article, en grand au clic : la première seule (en tête), ou les suivantes. */
	let { images, name, part }: { images: JournalImage[]; name: string; part: 'first' | 'rest' } = $props();
	const list = $derived(part === 'first' ? images.slice(0, 1) : images.slice(1));
	let shown = $state('');
	$effect(() => {
		if (part === 'first' && images[0]) pictures.want(images[0].url);
	});
</script>

{#if list.length}
	<div class={part}>
		{#each list as im, i (i)}
			{const url = $derived(pictures.url(im.url))}
			<button type="button" aria-label="Image {part === 'first' ? 1 : i + 2}, voir en grand" onclick={() => (shown = im.url)}>
				{#if part === 'rest'}<Picture path={im.url} name="" size={132} />
				{:else if url}<img src={url} alt="" referrerpolicy="no-referrer" />
				{:else}<span class="wait" aria-busy={url === undefined}>{url === undefined ? '' : 'Image introuvable'}</span>{/if}
			</button>
		{/each}
	</div>
{/if}
{#if shown}<Lightbox path={shown} {name} onclose={() => (shown = '')} />{/if}

<style>
	.rest {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	button {
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
	.first button {
		display: block;
		width: 100%;
	}
	img,
	.wait {
		display: block;
		width: 100%;
		max-height: 420px;
		border-radius: 14px;
		object-fit: cover;
	}
	.wait {
		height: 220px;
		display: grid;
		place-items: center;
		background: var(--chip);
		color: var(--sub);
	}
</style>
