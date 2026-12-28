<script lang="ts">
	import type { SaveState } from '#lib/autosave.svelte.ts';

	/** `short` : sur téléphone, le signe seul. */
	let { status, short = false }: { status: SaveState; short?: boolean } = $props();
	const LABELS = { saved: ['Enregistré', '✓'], pending: ['Enregistrement', '…'], error: ['Non enregistré', '⚠'], conflict: ['Non enregistré', '⚠'] };
</script>

<p class={['pill', status, { short }]} role="status"><span>{LABELS[status][0]}{status === 'pending' ? '' : ' '}</span><i>{LABELS[status][1]}</i></p>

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
	i {
		font-style: normal;
	}
	@media (max-width: 760px) {
		.short {
			position: relative;
			display: grid;
			place-items: center;
			flex-shrink: 0;
			width: 44px;
			height: 44px;
			padding: 0;
		}
		.short span {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
		}
	}
	.pending {
		color: var(--text);
	}
	.pill:is(.error, .conflict) {
		border-color: #cf5b58;
		color: var(--text);
	}
</style>
