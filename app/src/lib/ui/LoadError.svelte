<script lang="ts">
	import { online } from 'svelte/reactivity/window';
	import { sentence } from '#lib/supabase/failure.ts';

	/** La page n'a pas pu s'ouvrir : pourquoi, et de quoi réessayer. Elle reprend toute seule au retour du réseau. */
	interface Props {
		/** « Impossible de charger la table ». */
		what: string;
		error: string;
		retry: () => void;
	}
	let { what, error, retry }: Props = $props();
</script>

<svelte:window ononline={retry} />
<div role="alert">
	<p class="info">{online.current === false ? 'Pas de connexion. Cette page s’ouvrira toute seule au retour du réseau.' : sentence(`${what} : ${error}`)}</p>
	<button type="button" class="btn" onclick={retry}>Réessayer</button>
</div>

<style>
	div {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 16px;
	}
</style>
