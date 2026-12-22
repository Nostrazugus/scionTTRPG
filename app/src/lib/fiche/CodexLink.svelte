<script lang="ts">
	import { toFloat } from '#lib/codex/float.svelte.ts';
	import { codexLinks } from './codexLinks.svelte.ts';

	/** Ouvre l'entrée du Codex dans la fenêtre flottante de la fiche (Ctrl ou ⌘ : nouvel onglet). Rien si l'entrée n'existe pas. */
	interface Props {
		tab: string;
		name: string;
		within?: string;
	}
	let { tab, name, within }: Props = $props();
	const href = $derived(codexLinks.href(tab, name, within));
</script>

{#if href}
	<a {href} onclick={toFloat} target="_blank" rel="noopener" title="Voir dans le Codex" aria-label="{name} dans le Codex">
		<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5zM12 6.5V20" /></svg>
	</a>
{/if}

<style>
	a {
		flex: none !important;
		display: grid;
		place-items: center;
		width: 44px;
		height: 44px;
		border-radius: 12px;
		color: var(--sub);
		transition: color 0.2s;
	}
	a:hover {
		color: var(--acc2);
	}
</style>
