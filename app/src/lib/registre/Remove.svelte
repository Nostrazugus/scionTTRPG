<script lang="ts">
	/** Suppression en deux clics, avec ce qu'elle entraîne. */
	let { label, what = '', warn = '', onremove }: { label: string; /** Complète le bouton pour un lecteur d'écran. */ what?: string; warn?: string; onremove: () => void } = $props();
	let asking = $state(false);
</script>

{#if asking}
	<div class="row">
		<button type="button" class="btn primary" onclick={onremove}>Confirmer : supprimer</button>
		<button type="button" class="btn quiet" onclick={() => (asking = false)}>Garder</button>
		{#if warn}<span class="sub">{warn}</span>{/if}
	</div>
{:else}
	<button type="button" class="btn quiet" aria-label={what && `${label} ${what}`} onclick={() => (asking = true)}>{label}</button>
{/if}

<style>
	.btn {
		align-self: flex-start;
	}
</style>
