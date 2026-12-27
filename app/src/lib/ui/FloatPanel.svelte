<script module lang="ts">
	/** Place choisie à la souris, au doigt ou au clavier. */
	export type Place = { x: number; y: number } | null;
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';

	/** Fenêtre flottante : déplaçable sur grand écran, volet en bas de l'écran sur téléphone. */
	interface Props {
		title: string;
		/** « le lanceur », pour « Fermer le lanceur ». */
		what: string;
		place: Place;
		onplace: (at: Place) => void;
		onclose: () => void;
		width?: number;
		/** Distances des bords tant qu'elle n'a pas été déplacée. */
		right?: number;
		top?: number;
		bottom?: number;
		panel?: HTMLElement;
		/** À côté du titre, avant la croix. */
		tools?: Snippet;
		children: Snippet;
	}
	let { title, what, place, onplace, onclose, width = 420, right = 16, top = 16, bottom = 72, panel = $bindable(), tools, children }: Props = $props();

	/* Le curseur entre dans la fenêtre, et retourne d'où il vient quand elle se ferme. Au doigt, sans ouvrir le clavier. */
	onMount(() => {
		const from = document.activeElement as HTMLElement | null;
		const first = matchMedia('(pointer: fine)').matches && [...panel!.querySelectorAll<HTMLElement>('input, select, textarea, button, a[href]')].find((el) => !el.closest('header') && el.matches(':enabled, a') && el.offsetParent);
		(first || panel!).focus({ preventScroll: true });
		return () => {
			if (from?.isConnected && (panel?.contains(document.activeElement) || document.activeElement === document.body)) from.focus({ preventScroll: true });
		};
	});

	/* Par son titre à la souris ou au doigt, avec les flèches du clavier sur la poignée. */
	let grab: { dx: number; dy: number } | null = null;
	function moveTo(x: number, y: number) {
		const box = panel!.getBoundingClientRect();
		onplace({ x: Math.round(Math.max(8, Math.min(x, innerWidth - box.width - 8))), y: Math.round(Math.max(8, Math.min(y, innerHeight - 320))) });
	}
	function onpointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (innerWidth <= 640 || e.button || (e.target as Element).closest('.close, a')) return;
		const box = panel!.getBoundingClientRect();
		grab = { dx: e.clientX - box.left, dy: e.clientY - box.top };
		e.currentTarget.setPointerCapture(e.pointerId);
	}
	function onhandle(e: KeyboardEvent) {
		const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[e.key];
		if (!step) return;
		e.preventDefault();
		const box = panel!.getBoundingClientRect();
		moveTo(box.left + step[0], box.top + step[1]);
	}
	/** Échap ne ferme pas pendant qu'on écrit : le texte serait perdu. Un menu ouvert se ferme avant elle. */
	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape' || document.querySelector(':popover-open, dialog[open]')) return;
		const field = (e.target as Element).closest?.<HTMLInputElement>('textarea, input:is([type="text"], [type="search"], :not([type]))');
		if (!field?.value) onclose();
	}
</script>

<svelte:window {onkeydown} />

<aside
	class={['panel', { placed: place }]} style:--w="{width}px" style:--right="{right}px" style:--from="{top}px" style:--bottom="{bottom}px" style:--x={place && `${place.x}px`} style:--y={place && `${place.y}px`}
	aria-label={title} tabindex="-1" bind:this={panel} transition:fly={{ y: 40, duration: 260 }}
>
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<header {onpointerdown} onpointermove={(e) => grab && moveTo(e.clientX - grab.dx, e.clientY - grab.dy)} onpointerup={() => (grab = null)} onpointercancel={() => (grab = null)}>
		<button type="button" class="handle" aria-label="Déplacer {what}" title="Glisse pour déplacer" onkeydown={onhandle}>⠿</button>
		<h2>{title}</h2>
		{@render tools?.()}
		{#if place}<button type="button" class="close back" title="Remettre à droite" aria-label="Remettre {what} à droite" onclick={() => onplace(null)}>⇥</button>{/if}
		<button type="button" class="close" aria-label="Fermer {what}" onclick={onclose}>✕</button>
	</header>
	{@render children()}
</aside>

<style>
	.panel {
		--pad: 20px;
		--end: 20px;
		position: fixed;
		z-index: 25;
		top: max(var(--from), calc(var(--bar-h) + 16px));
		right: max(16px, env(safe-area-inset-right), var(--right));
		bottom: calc(var(--bottom) + var(--nav-h));
		width: var(--w);
		padding: var(--pad) var(--pad) var(--end);
		overflow-y: auto;
		overscroll-behavior: contain;
		display: flex;
		flex-direction: column;
		gap: 18px;
		background: var(--panel);
		border: 1px solid var(--line2);
		border-radius: var(--radius);
		box-shadow: 0 18px 60px rgb(0 0 0 / 0.5);
	}
	.panel:focus {
		outline: none;
	}
	.panel > :global(*) {
		flex-shrink: 0;
	}
	/* Dernière ligne d'une fenêtre (class="foot") : elle reste en bas, pendant que le reste défile. */
	.panel :global(.foot) {
		position: sticky;
		z-index: 2;
		bottom: 0;
		margin-inline: calc(-1 * var(--pad));
		padding: 12px var(--pad) max(12px, var(--safe, 0px));
		background: var(--panel);
		border-top: 1px solid var(--line);
	}
	.panel:has(:global(.foot)) {
		padding-bottom: 0;
		scroll-padding-bottom: 96px;
	}
	header {
		display: flex;
		align-items: center;
		margin-block: -6px;
		cursor: grab;
		touch-action: none;
		user-select: none;
	}
	header:active {
		cursor: grabbing;
	}
	.handle {
		width: 32px;
		height: 44px;
		margin-left: -10px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 1.125rem;
		color: var(--muted);
		cursor: inherit;
	}
	.back {
		margin-right: 0;
		font-size: 1.125rem;
	}
	h2 {
		flex: 1;
		font-size: 1.5rem;
		color: var(--text);
	}
	.close {
		width: 44px;
		height: 44px;
		margin-right: -10px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--sub);
		cursor: pointer;
	}
	@media (min-width: 641px) {
		.placed {
			--top: clamp(8px, var(--y), calc(100dvh - 320px));
			top: var(--top);
			left: clamp(8px, var(--x), calc(100vw - var(--w) - 8px));
			right: auto;
			bottom: auto;
			max-height: calc(100dvh - var(--top) - 16px);
		}
	}
	/* Téléphone à l'horizontale : chaque ligne compte. */
	@media (max-height: 480px) and (min-width: 641px) {
		.panel {
			top: calc(var(--bar-h) + 8px);
			bottom: 8px;
			--pad: 16px;
			--end: 12px;
			padding-top: 12px;
		}
	}
	@media (max-width: 640px) {
		header {
			cursor: auto;
			touch-action: auto;
		}
		.handle,
		.back {
			display: none;
		}
		.panel {
			z-index: 30;
			inset: auto 0 0;
			width: auto;
			max-height: 90dvh;
			--safe: env(safe-area-inset-bottom);
			--end: max(20px, var(--safe));
			border-width: 1px 0 0;
			border-radius: 22px 22px 0 0;
		}
	}
</style>
