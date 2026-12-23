<script lang="ts">
	import { fly } from 'svelte/transition';
	import { complain, say, toasts } from './toasts.svelte.ts';

	/** high : la page a déjà quelque chose en bas de l'écran. */
	let { high = false }: { high?: boolean } = $props();
	const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
	const slide = () => ({ y: 24, duration: calm() ? 0 : 350 });
	let lost = false;
	const LOST = 'Connexion perdue. Ce que tu changes maintenant pourrait ne pas être enregistré.';
	function offline() {
		lost = true;
		complain(LOST);
	}
	function online() {
		if (!lost) return;
		lost = false;
		toasts.list = toasts.list.filter((t) => t.text !== LOST);
		say('Connexion revenue.');
	}
</script>

<svelte:window onoffline={offline} ononline={online} />

<div class={['toasts', { high }]} role="status" aria-live="polite">
	{#each toasts.list as t (t.id)}
		<div class={['toast', { bad: t.bad }]} in:fly={slide()} out:fly={slide()}>
			<p>{t.text}</p>
			{#if t.run}<button type="button" class="act" onclick={() => toasts.use(t)}>{t.label}</button>{:else if t.href}<a class="act" href={t.href} onclick={() => toasts.drop(t.id)}>{t.label}</a>{/if}
			<button type="button" aria-label="Fermer ce message" onclick={() => toasts.drop(t.id)}>✕</button>
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		inset: auto 16px calc(max(16px, env(safe-area-inset-bottom)) + var(--nav-h));
		z-index: 60;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
		pointer-events: none;
	}
	.toast {
		pointer-events: auto;
		display: flex;
		align-items: center;
		gap: 4px;
		max-width: min(520px, 100%);
		padding: 4px 4px 4px 18px;
		border: 1px solid var(--line2);
		border-radius: 16px;
		background: var(--chip);
		color: var(--text);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.28);
	}
	.bad {
		border-color: #cf5b58;
	}
	p {
		margin: 0;
		padding: 8px 0;
		font-size: 0.9375rem;
		line-height: 1.45;
		overflow-wrap: anywhere;
	}
	button {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--sub);
		font: inherit;
		cursor: pointer;
	}
	button:hover {
		color: var(--text);
	}
	.act {
		flex-shrink: 0;
		display: inline-flex;
		align-items: center;
		width: auto;
		min-height: 44px;
		padding: 0 10px;
		font-size: 0.9375rem;
		font-weight: 600;
		color: var(--acc2);
	}
	@media (max-width: 640px) {
		.high {
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 112px + var(--nav-h));
		}
	}
	@media print {
		.toasts {
			display: none;
		}
	}
</style>
