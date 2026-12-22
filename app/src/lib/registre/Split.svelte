<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Liste à gauche, détail à droite. Sans la place pour les deux, l'un ou l'autre. */
	interface Props {
		/** Un élément est ouvert. */
		open: boolean;
		back: string;
		onback: () => void;
		list: Snippet;
		children: Snippet;
	}
	let { open, back, onback, list, children }: Props = $props();
</script>

<div class={['split', { open }]}>
	<div class="left">{@render list()}</div>
	<div class="right">
		{#if open}<button type="button" class="btn quiet return" onclick={onback}>← {back}</button>{/if}
		{@render children()}
	</div>
</div>

<style>
	.split {
		display: grid;
		grid-template-columns: minmax(0, 340px) minmax(0, 1fr);
		align-items: start;
		gap: 20px;
	}
	.right {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	.return {
		display: none;
	}
	@media (max-width: 1000px) {
		.split {
			grid-template-columns: minmax(0, 280px) minmax(0, 1fr);
		}
	}
	@media (max-width: 760px) {
		.split {
			grid-template-columns: minmax(0, 1fr);
		}
		.open .left,
		.split:not(.open) .right {
			display: none;
		}
		.return {
			display: inline-flex;
			align-self: flex-start;
		}
	}
</style>
