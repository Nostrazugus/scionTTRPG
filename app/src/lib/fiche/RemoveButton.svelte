<script lang="ts">
	/** Suppression en deux temps, sans fenêtre : le bouton demande confirmation sur place. */
	interface Props {
		what: string;
		onremove: () => void;
	}
	let { what, onremove }: Props = $props();
	let asking = $state(false);
</script>

{#if asking}
	<span class="ask">
		<button type="button" class="yes" onclick={onremove}>Supprimer</button>
		<button type="button" onclick={() => (asking = false)}>Garder</button>
	</span>
{:else}
	<button type="button" class="x" aria-label="Supprimer {what}" title="Supprimer {what}" onclick={() => (asking = true)}>✕</button>
{/if}

<style>
	.ask {
		display: flex;
		gap: 6px;
	}
	button {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 12px;
		border: 1px solid var(--line2);
		background: none;
		font-size: 14px;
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
