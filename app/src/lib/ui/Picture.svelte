<script lang="ts">
	import { thumb } from '#lib/supabase/images.ts';
	import { pictures } from './pictures.svelte.ts';

	/** Vignette carrée ; sans image, l'initiale du nom. */
	let { path, name, size = 44 }: { path: string | undefined; name: string; size?: number } = $props();
	const small = $derived(path ? thumb(path) : '');
	$effect(() => pictures.want(small));
	const url = $derived(small && pictures.url(small));
</script>

<span class="picture" style:--size="{size}px" aria-hidden="true">
	{#if url}<img src={url} alt="" referrerpolicy="no-referrer" draggable="false" />{:else}{name.trim()[0]?.toUpperCase() ?? ''}{/if}
</span>

<style>
	.picture {
		flex-shrink: 0;
		width: var(--size);
		height: var(--size);
		border-radius: min(14px, calc(var(--size) * 0.27));
		background: var(--chip);
		display: grid;
		place-items: center;
		overflow: hidden;
		font: 400 calc(var(--size) * 0.42) / 1 var(--disp);
		color: var(--sub);
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
