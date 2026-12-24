<script lang="ts">
	import type { Snippet } from 'svelte';

	/** Liste à gauche, détail à droite. Sans la place pour les deux, l'un ou l'autre. */
	interface Props {
		/** Un élément est ouvert. */
		open: boolean;
		back: string;
		onback: () => void;
		list: Snippet;
		/** Sur téléphone, en face du retour à la liste. */
		beside?: Snippet;
		children: Snippet;
	}
	let { open, back, onback, list, beside, children }: Props = $props();
</script>

<div class={['split', { open }]}>
	<div class="left">{@render list()}</div>
	<div class="right">
		{#if open}<div class="return"><button type="button" class="btn quiet" onclick={onback}>← {back}</button>{@render beside?.()}</div>{/if}
		{@render children()}
	</div>
</div>

<style>
	.split {
		display: grid;
		grid-template-columns: minmax(0, 340px) minmax(0, 1fr);
		align-items: start;
		gap: 20px;
		/* La marge du bas de la page passe à droite : tout en bas, la liste garde sa place à l'écran. */
		margin-bottom: calc(16px - var(--foot, 16px));
	}
	.right {
		padding-bottom: calc(var(--foot, 16px) - 16px);
	}
	.left,
	.right {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	.left {
		position: sticky;
		top: calc(var(--bar-h) + 16px);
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
			margin-bottom: 0;
		}
		.right {
			padding-bottom: 0;
		}
		.left {
			position: static;
		}
		.open .left,
		.split:not(.open) .right {
			display: none;
		}
		.return {
			display: flex;
			flex-wrap: wrap;
			justify-content: space-between;
			gap: 8px;
		}
	}
</style>
