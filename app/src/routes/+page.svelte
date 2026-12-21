<script lang="ts">
	import { resolve } from '$app/paths';
	// Accueil provisoire du prototype : la connexion et la liste des tables arrivent ensuite.
</script>

<main>
	<p class="eyebrow">Scion · nouvelle version</p>
	<h1>Prototype en préparation</h1>
	<p>Le site actuel reste celui de tous les joueurs.</p>
	<a href={resolve('/fiche')}>Voir la fiche</a>
</main>

<style>
	main {
		max-width: 40rem;
		margin: 15vh auto;
		padding: 0 1rem;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		text-align: center;
	}
	.eyebrow {
		margin: 0;
		font-size: 13px;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--acc);
	}
	h1 {
		font-size: 44px;
	}
	p {
		margin: 0;
		color: var(--sub);
	}
	a {
		margin-top: 8px;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 22px;
		border-radius: 12px;
		background: var(--acc);
		color: var(--onacc);
		text-decoration: none;
		font-weight: 500;
		box-shadow: 0 0 24px color-mix(in srgb, var(--acc) 40%, transparent);
	}
</style>
