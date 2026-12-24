<script lang="ts">
	import { onMount } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import '#lib/styles/global.css';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { textSize } from '#lib/theme/text.svelte.ts';
	import { theme } from '#lib/theme/theme.svelte.ts';
	import AuthGate from '#lib/ui/AuthGate.svelte';
	import Bar from '#lib/ui/Bar.svelte';
	import Toasts from '#lib/ui/Toasts.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Avant le premier affichage : le bon thème, et la barre de qui est déjà connecté.
	theme.init();
	textSize.init();
	auth.init();
	onMount(() => document.querySelector('.attente')?.remove());

	// Le Codex se lit sans compte, et une adresse fausse se dit à tout le monde ; le reste demande la connexion.
	const open = $derived(page.route.id === '/codex' || !!page.error);

	/** Fondu enchaîné d'une page à l'autre ; rien à l'intérieur d'une page. */
	onNavigate((nav) => {
		if (!document.startViewTransition || nav.from?.route.id === nav.to?.route.id || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		return new Promise((ready) => {
			document.startViewTransition(async () => {
				ready();
				await nav.complete;
			});
		});
	});

	const me = $derived(auth.user?.id ?? '');
	$effect(() => {
		if (auth.ready) void theme.follow(me);
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="robots" content="noindex" />
	<link rel="preconnect" href="https://fonts.googleapis.com" />
	<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
	<link
		rel="stylesheet"
		href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Fraunces:opsz,wght@9..144,600&display=swap"
	/>
</svelte:head>

<!-- Hors du contrôle d'accès : la barre ne se recharge pas entre le Codex et les autres pages. -->
{#if open || auth.user}<Bar />{/if}
<main>
	<AuthGate {open}>
		{@render children()}
	</AuthGate>
</main>
<Toasts high={page.route.id === '/fiche' || page.route.id === '/registre'} />
