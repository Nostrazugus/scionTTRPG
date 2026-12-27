<script lang="ts">
	import Remove from './Remove.svelte';

	/** En-tête d'un élément en cours de modification : le supprimer, ou terminer. */
	interface Props {
		title: string;
		/** « la quête », « le lieu ». */
		what: string;
		/** Ce que la suppression entraîne. */
		warn?: string;
		onremove: () => void;
		ondone: () => void;
		/** Au-dessus de plusieurs cartes, au lieu d'ouvrir la sienne. */
		alone?: boolean;
	}
	let { title, what, warn, onremove, ondone, alone = false }: Props = $props();
</script>

<div class={['head', 'edit', { alone }]}>
	<h2>{title}</h2>
	<div class="row"><Remove label="Supprimer" {what} {warn} {onremove} /><button type="button" class="btn primary" onclick={ondone}>Terminé</button></div>
</div>

<style>
	/* « Terminé » reste à l'écran tout au long du formulaire. */
	.edit {
		--p: clamp(18px, 3vw, 28px);
		position: sticky;
		flex-wrap: nowrap;
		z-index: 6;
		top: var(--bar-h);
		margin: calc(-1 * var(--p)) calc(-1 * var(--p)) 0;
		padding: 12px var(--p);
		border-bottom: 1px solid var(--line);
		border-radius: var(--radius) var(--radius) 0 0;
		background: var(--panel);
	}
	@media (max-width: 760px) {
		.alone h2 {
			font-size: 1.125rem;
		}
	}
	.alone {
		margin: 0;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.edit .row {
		justify-content: flex-end;
	}
	h2 {
		flex: 1 1 60px;
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
