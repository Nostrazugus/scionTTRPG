<script lang="ts">
	/** L'état d'un adversaire, en un mot et une couleur. */
	let { state }: { state: string } = $props();
	const LEVELS = { Indemne: 'good', Blessé: 'hurt', 'Mal en point': 'bad', 'Hors combat': 'out' };
	const level = $derived(Object.entries(LEVELS).find(([word]) => state.startsWith(word))?.[1]);
</script>

<span class={level}>{state}</span>

<style>
	span {
		font-size: 0.875rem;
		color: var(--sub);
	}
	/* Mêlées au texte, elles restent lisibles sur tous les fonds. */
	.good {
		color: color-mix(in srgb, #4fb574 65%, var(--text));
	}
	.hurt {
		color: color-mix(in srgb, #e0b02c 65%, var(--text));
	}
	.bad {
		color: color-mix(in srgb, #ec7a2a 75%, var(--text));
	}
	.out {
		color: color-mix(in srgb, #d8403c 65%, var(--text));
	}
</style>
