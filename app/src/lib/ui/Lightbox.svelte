<script lang="ts">
	import type { Snippet } from 'svelte';
	import { pictures } from './pictures.svelte.ts';

	/** Une image en grand, par-dessus la page. */
	interface Props {
		path: string;
		name: string;
		onclose: () => void;
		/** Boutons à gauche de « Fermer ». */
		actions?: Snippet;
	}
	let { path, name, onclose, actions }: Props = $props();
	$effect(() => pictures.want(path));
	const url = $derived(pictures.url(path));
	const open = (d: HTMLDialogElement) => d.showModal();
</script>

<dialog aria-label={name} {@attach open} {onclose} onclick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
	{#if url}<img src={url} alt={name} referrerpolicy="no-referrer" />{:else}<p aria-busy={url === undefined}>{url === undefined ? 'Chargement…' : 'Cette image n’existe plus.'}</p>{/if}
	<div class="row">
		{@render actions?.()}
		<button type="button" class="btn" onclick={(e) => e.currentTarget.closest('dialog')?.close()}>Fermer</button>
	</div>
</dialog>

<style>
	dialog {
		max-width: calc(100vw - 24px);
		max-height: calc(100dvh - 24px);
		padding: 16px;
		border: 1px solid var(--line2);
		border-radius: var(--radius);
		background: var(--panel);
		color: var(--text);
	}
	dialog[open] {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.72);
	}
	img {
		max-width: min(1200px, calc(100vw - 58px));
		max-height: calc(100dvh - 140px);
		border-radius: 12px;
		object-fit: contain;
	}
	p {
		margin: 40px;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		justify-content: center;
		gap: 8px;
	}
</style>
