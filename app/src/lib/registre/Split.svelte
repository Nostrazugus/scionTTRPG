<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Liste à gauche, détail à droite. Sans la place pour les deux, l'un ou l'autre. */
	interface Props {
		/** Un élément est ouvert. */
		open: boolean;
		back: string;
		onback: () => void;
		list: Snippet;
		/** Au-dessus du détail ; sur téléphone, au-dessus de la liste. */
		top?: Snippet;
		children: Snippet;
	}
	let { open, back, onback, list, top, children }: Props = $props();
</script>

<div class={['split', { open, topped: top }]}>
	{#if top}<div class="top">{@render top()}</div>{/if}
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
	.topped {
		grid-template: 'left top' auto 'left right' 1fr / minmax(0, 340px) minmax(0, 1fr);
	}
	.topped > .top {
		grid-area: top;
		min-width: 0;
	}
	.topped > .left {
		grid-area: left;
	}
	.topped > .right {
		grid-area: right;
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
		.topped {
			grid-template: 'top' auto 'left' auto 'right' auto / minmax(0, 1fr);
		}
		.open .left,
		.open .top,
		.split:not(.open) .right {
			display: none;
		}
		.return {
			display: inline-flex;
			align-self: flex-start;
		}
	}
</style>
