<script lang="ts">
	import { TEXT_SIZES, textSize } from '#lib/theme/text.svelte.ts';
</script>

<div role="group" aria-label="Taille du texte">
	{#each TEXT_SIZES as s (s.id)}
		<button type="button" class={{ on: s.id === textSize.current }} aria-pressed={s.id === textSize.current} onclick={() => textSize.choose(s.id)}><span style="font-size: {(17 * s.scale) / 100}px" aria-hidden="true">A</span>{s.label}</button>
	{/each}
</div>

<style>
	div {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 4px;
	}
	button {
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: flex-end;
		gap: 2px;
		min-height: 56px;
		padding: 6px 2px;
		border: 1px solid transparent;
		border-radius: 12px;
		background: none;
		color: var(--text2);
		font-size: 0.8125rem;
		cursor: pointer;
	}
	button:hover {
		background: var(--chip);
	}
	.on {
		border-color: var(--acc);
		color: var(--acc2);
	}
</style>
