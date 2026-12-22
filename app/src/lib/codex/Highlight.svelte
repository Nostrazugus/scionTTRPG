<script lang="ts">
	import { highlight, type Query, type SearchOptions } from './search.ts';

	let { text, query, options }: { text: string; query: Query; options: SearchOptions } = $props();
	const parts = $derived(highlight(text, query, options));
</script>

{#each parts as p, i (i)}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}

<style>
	mark {
		border-radius: 4px;
		background: color-mix(in srgb, var(--acc) 32%, transparent);
		color: inherit;
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--acc) 32%, transparent);
	}
</style>
