<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';

	/** Adresse fausse (404.html sur GitHub Pages), ou page qui n'a pas pu s'afficher. */
	const lost = $derived(page.status === 404);
</script>

<svelte:head>
	<title>{lost ? 'Page introuvable' : 'Erreur'} · Scion</title>
</svelte:head>

<div class="page">
	<header class="page-head">
		<div class="ident">
			<p class="eyebrow">Scion</p>
			<h1 class="page-title">{lost ? 'Cette page n’existe pas' : 'La page n’a pas pu s’afficher'}</h1>
		</div>
	</header>
	<p class="info">{lost ? 'L’adresse est peut-être incomplète, ou elle a changé.' : 'Recharge-la. Si ça recommence, préviens ton MJ.'}</p>
	<p class="links">
		<a class="btn primary" href={resolve('/')}>Mes tables</a>
		<a class="btn" href={resolve('/codex')}>Codex</a>
	</p>
</div>

<style>
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
		margin: 0;
	}
</style>
