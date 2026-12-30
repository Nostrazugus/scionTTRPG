<script lang="ts">
	import { getRemover } from '#lib/undoing.svelte.ts';
	import type { Answer } from './xp.ts';

	/** Suppression en deux temps, sans fenêtre : le bouton demande confirmation sur place. */
	interface Props {
		what: string;
		/** Pour le message « Supprimé : … », si « what » dit plus que le nom. */
		said?: string;
		onremove: () => void;
		/** Plusieurs réponses possibles, au lieu du seul « Supprimer » ; lues quand on touche ✕. */
		answers?: () => Answer[] | undefined;
	}
	let { what, said = what, onremove, answers }: Props = $props();
	const remove = getRemover();
	let asking = $state(false);
</script>

{#if asking}
	<span class="ask">
		{#each answers?.() ?? [{ label: 'Supprimer', act: onremove } as Answer] as a (a.label)}
			<button type="button" class="yes" onclick={() => { asking = false; remove(said, a.act, a.said); }}>{a.label}</button>
		{/each}
		<button type="button" onclick={() => (asking = false)}>Garder</button>
	</span>
{:else}
	<button type="button" class="x" aria-label="Supprimer {what}" title="Supprimer {what}" onclick={() => (asking = true)}>✕</button>
{/if}

<style>
	.ask {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 6px;
	}
	button {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 12px;
		border: 1px solid var(--line2);
		background: none;
		font-size: 0.875rem;
		cursor: pointer;
	}
	.yes {
		border-color: #cf5b58;
	}
	.x {
		width: 44px;
		padding: 0;
		border-color: transparent;
		color: var(--muted);
	}
	.x:hover {
		color: var(--text);
		border-color: var(--line2);
	}
	.x:disabled {
		visibility: hidden;
	}
</style>
