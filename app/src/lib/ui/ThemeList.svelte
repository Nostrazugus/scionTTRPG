<script lang="ts">
	import { THEMES } from '#lib/theme/themes.ts';
	import { theme } from '#lib/theme/theme.svelte.ts';
</script>

<div class="list" role="group" aria-label="Choisir un thème">
	{#each THEMES as t (t.id)}
		<button type="button" class={{ on: t.id === theme.current }} aria-pressed={t.id === theme.current} onclick={() => theme.choose(t.id)}>
			<span style="--a: {t.colors.bg}; --b: {t.colors.acc}" aria-hidden="true"></span>
			{t.name}
		</button>
	{/each}
</div>

<style>
	.list {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
	}
	button {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 10px;
		border: 1px solid transparent;
		border-radius: 12px;
		background: none;
		color: var(--text2);
		font-size: 0.875rem;
		text-align: left;
		cursor: pointer;
	}
	button:hover {
		background: var(--chip);
	}
	.on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	span {
		flex-shrink: 0;
		width: 24px;
		height: 24px;
		border-radius: 50%;
		background: linear-gradient(135deg, var(--a) 50%, var(--b) 50%);
		border: 1px solid var(--line2);
	}
</style>
