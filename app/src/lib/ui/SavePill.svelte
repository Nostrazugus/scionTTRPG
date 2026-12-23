<script lang="ts">
	import type { SaveState } from '#lib/autosave.svelte.ts';

	let { status }: { status: SaveState } = $props();
	const LABELS = { saved: 'Enregistré ✓', pending: 'Enregistrement…', error: '⚠ Non enregistré', conflict: '⚠ Non enregistré' };
</script>

<p class={['pill', status]} role="status">{LABELS[status]}</p>

<style>
	.pill {
		pointer-events: auto;
		margin: 0;
		padding: 8px 14px;
		border: 1px solid var(--line2);
		border-radius: 999px;
		background: var(--chip);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.28);
		font-size: 0.875rem;
		white-space: nowrap;
		color: var(--sub);
	}
	.pending {
		color: var(--text);
	}
	.pill:is(.error, .conflict) {
		border-color: #cf5b58;
		color: var(--text);
	}
</style>
