<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Renvoi vers un autre onglet de la fiche ; un lien, donc utilisable aussi en lecture seule. */
	interface Props {
		to: string;
		ongoto: (section: string) => void;
		children: Snippet;
	}
	let { to, ongoto, children }: Props = $props();
</script>

<a href="#{to}" onclick={(e) => { e.preventDefault(); ongoto(to); }}>{@render children()} →</a>

<style>
	a {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-size: 0.9375rem;
		color: var(--acc2);
	}
</style>
