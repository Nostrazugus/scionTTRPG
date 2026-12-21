<script lang="ts">
	import { THEMES, getTheme } from '#lib/theme/themes.ts';
	import { theme } from '#lib/theme/theme.svelte.ts';

	let open = $state(false);
	const current = $derived(getTheme(theme.current));
</script>

<div class="picker">
	<button
		type="button"
		class="toggle"
		aria-expanded={open}
		aria-controls="theme-list"
		onclick={() => (open = !open)}
	>
		<span class="swatch" style="--a: {current.colors.bg}; --b: {current.colors.acc}" aria-hidden="true"></span>
		Thème : {current.name}
	</button>
	{#if open}
		<div id="theme-list" class="list" role="group" aria-label="Choisir un thème">
			{#each THEMES as t (t.id)}
				<button
					type="button"
					class={["swatch big", { on: t.id === theme.current }]}
					style="--a: {t.colors.bg}; --b: {t.colors.acc}"
					aria-label={t.name}
					aria-pressed={t.id === theme.current}
					title={t.name}
					onclick={() => theme.set(t.id)}
				></button>
			{/each}
		</div>
	{/if}
</div>

<style>
	.picker {
		position: relative;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
	}
	.toggle {
		display: flex;
		align-items: center;
		gap: 10px;
		min-height: 44px;
		padding: 0 14px;
		border-radius: 999px;
		border: 1px solid var(--line);
		background: var(--panel);
		color: var(--sub);
		font-size: 13px;
		cursor: pointer;
	}
	.list {
		position: absolute;
		top: calc(100% + 10px);
		right: 0;
		z-index: 10;
		width: max-content;
		padding: 10px;
		border-radius: 16px;
		background: var(--panel);
		border: 1px solid var(--line);
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 8px;
		max-width: 260px;
		animation: focus 0.4s var(--ease-out) both;
	}
	.swatch {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: linear-gradient(135deg, var(--a) 50%, var(--b) 50%);
		border: 1px solid var(--line2);
	}
	.swatch.big {
		width: 32px;
		height: 32px;
		padding: 0;
		cursor: pointer;
		border: 2px solid transparent;
		transition:
			transform 0.2s,
			border-color 0.2s;
	}
	.swatch.big:hover {
		transform: scale(1.12);
	}
	.swatch.big.on {
		border-color: var(--text);
	}
	@keyframes focus {
		from {
			opacity: 0;
			filter: blur(6px);
			transform: translateY(-4px);
		}
	}
</style>
