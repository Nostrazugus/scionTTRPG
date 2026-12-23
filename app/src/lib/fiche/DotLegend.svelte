<script lang="ts">
	/** Ce que veut dire la couleur d'un point. */
	let { chemins = false }: { chemins?: boolean } = $props();
</script>

<ul aria-label="Couleur des points">
	<li><span style="--c: var(--acc)"></span>Création</li>
	<li><span style="--c: #9a78e0"></span>Gagné en jeu</li>
	<li><span style="--c: #55ad74"></span>Acheté avec de l’XP</li>
	{#if chemins}<li><span style="--c: #cf5b58"></span>Donné par un Chemin</li>{/if}
</ul>

<style>
	ul {
		display: flex;
		flex-wrap: wrap;
		gap: 6px 20px;
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: 0.875rem;
		color: var(--sub);
	}
	li {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	span {
		width: 12px;
		height: 12px;
		border-radius: 50%;
		background: var(--c);
	}
</style>
