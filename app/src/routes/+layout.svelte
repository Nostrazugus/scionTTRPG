<script lang="ts">
	import { page } from '$app/state';
	import favicon from '#lib/assets/favicon.svg';
	import '#lib/styles/global.css';
	import { theme } from '#lib/theme/theme.svelte.ts';
	import AuthGate from '#lib/ui/AuthGate.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Le Codex se lit sans compte ; tout le reste demande la connexion.
	const open = $derived(page.route.id === '/codex');

	$effect(() => {
		theme.init();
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

<AuthGate {open}>
	{@render children()}
</AuthGate>
