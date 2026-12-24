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
	}
	let { title, what, warn, onremove, ondone }: Props = $props();
</script>

<div class="head">
	<h2>{title}</h2>
	<div class="row"><Remove label="Supprimer" {what} {warn} {onremove} /><button type="button" class="btn primary" onclick={ondone}>Terminé</button></div>
</div>
