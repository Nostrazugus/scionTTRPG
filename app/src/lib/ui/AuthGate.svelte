<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { say } from './toasts.svelte.ts';

	/** open : page lisible sans être connecté. */
	let { children, open = false }: { children: Snippet; open?: boolean } = $props();

	let mode = $state<'signin' | 'signup' | 'forgot'>('signin');
	const renewing = $derived(auth.renewing && !!auth.user);
	/** Code de la table du lien d'invitation. */
	const invite = $derived(page.url.searchParams.get('join') ?? '');
	let email = $state('');
	let password = $state('');
	let shown = $state(false);
	let error = $state(auth.refused);
	let info = $state('');
	let busy = $state(false);

	const TITLES = $derived({
		signin: invite ? 'Connecte-toi pour rejoindre la table' : 'Connexion',
		signup: invite ? 'Crée ton compte pour rejoindre la table' : 'Créer un compte',
		forgot: 'Mot de passe oublié'
	});
	const ACTIONS = { signin: 'Se connecter', signup: 'Créer le compte', forgot: 'M’envoyer un e-mail' };

	function go(to: typeof mode) {
		mode = to;
		error = info = '';
	}
	async function run(job: () => Promise<unknown>) {
		error = info = '';
		busy = true;
		await job().catch((e: Error) => (error = e.message));
		busy = false;
	}
	function submit(e: SubmitEvent) {
		e.preventDefault();
		const to = email.trim();
		if (!to || (mode !== 'forgot' && !password)) return void (error = mode === 'forgot' ? 'Indique ton adresse e-mail.' : 'Indique ton adresse e-mail et ton mot de passe.');
		run(async () => {
			if (mode === 'signin') await auth.signIn(to, password);
			else if (mode === 'signup') {
				if (await auth.signUp(to, password, invite)) info = `Il reste à confirmer ton adresse : ouvre le lien envoyé à ${to} (regarde aussi dans les indésirables).${invite ? ' Il te mènera droit à la table.' : ''}`;
			} else {
				await auth.forgot(to, invite);
				info = `Si un compte existe avec ${to}, un e-mail vient de partir. Son lien ouvre une page pour choisir un nouveau mot de passe (regarde aussi dans les indésirables).`;
			}
		});
	}
	function renew(e: SubmitEvent) {
		e.preventDefault();
		if (!password) return void (error = 'Indique ton nouveau mot de passe.');
		run(async () => {
			await auth.renew(password);
			password = '';
			say('Mot de passe changé.');
		});
	}
</script>

{#snippet secret(label: string, autocomplete: 'current-password' | 'new-password')}
	<label>
		{label}
		<span class="secret">
			<input type={shown ? 'text' : 'password'} {autocomplete} autocapitalize="none" spellcheck="false" bind:value={password} />
			<button type="button" class="show" aria-pressed={shown} aria-label="{shown ? 'Masquer' : 'Afficher'} le mot de passe" onclick={() => (shown = !shown)}>{shown ? 'Masquer' : 'Afficher'}</button>
		</span>
	</label>
{/snippet}
{#snippet outcome()}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	{#if info}<p class="info" role="status">{info}</p>{/if}
{/snippet}

{#if renewing}
	<main class="gate">
		<form class="card" onsubmit={renew}>
			<p class="eyebrow">Scion</p>
			<h1>Choisis un nouveau mot de passe</h1>
			<input class="who" type="email" autocomplete="username" value={auth.user?.email} readonly aria-label="Compte" />
			{@render secret('Nouveau mot de passe', 'new-password')}
			{@render outcome()}
			<button type="submit" class="primary" disabled={busy}>Enregistrer</button>
			<button type="button" class="link" onclick={() => (auth.renewing = false)}>Garder l’ancien</button>
		</form>
	</main>
{:else if open}
	{@render children()}
{:else if !auth.ready}
	<div class="wait" aria-busy="true" aria-label="Chargement"></div>
{:else if auth.user}
	{@render children()}
{:else}
	<main class="gate">
		<form class="card" onsubmit={submit} novalidate>
			<p class="eyebrow">{invite ? 'Invitation' : 'Scion'}</p>
			<h1>{TITLES[mode]}</h1>
			{#if invite && mode !== 'forgot'}<p class="lead">Tu as reçu une invitation pour la table « {invite} ». Tu y entreras dès ta connexion.</p>{/if}
			{#if mode === 'forgot'}<p class="lead">Indique l’adresse de ton compte : tu recevras un lien pour choisir un nouveau mot de passe.</p>
			{:else}
				<button type="button" class="google" onclick={() => run(() => auth.signInWithGoogle())} disabled={busy}>Se connecter avec Google</button>
				<div class="sep" aria-hidden="true"><span>ou</span></div>
			{/if}

			<label>
				E-mail
				<input type="email" autocomplete="email" bind:value={email} />
			</label>
			{#if mode !== 'forgot'}{@render secret('Mot de passe', mode === 'signin' ? 'current-password' : 'new-password')}{/if}
			{#if mode === 'signin'}<button type="button" class="link small" onclick={() => go('forgot')}>Mot de passe oublié ?</button>{/if}
			{@render outcome()}

			<button type="submit" class="primary" disabled={busy}>{ACTIONS[mode]}</button>
			{#if mode === 'signin'}<button type="button" class="link" onclick={() => go('signup')}>Pas encore de compte ? Créer un compte</button>
			{:else}<button type="button" class="link" onclick={() => go('signin')}>{mode === 'signup' ? 'Déjà un compte ? Se connecter' : 'Retour à la connexion'}</button>{/if}
		</form>
	</main>
{/if}

<style>
	.wait {
		min-height: 100vh;
	}
	.gate {
		min-height: 100vh;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		place-items: center;
		padding: 24px 16px;
	}
	.card {
		width: min(420px, 100%);
		display: flex;
		flex-direction: column;
		gap: 14px;
		padding: 36px 32px;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--panel) 85%, transparent);
		border: 1px solid var(--line);
		animation: focus 0.6s var(--ease-out) both;
	}
	.eyebrow {
		margin: 0;
		font-size: 0.8125rem;
		font-weight: 500;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--acc);
	}
	h1 {
		font-size: 2.25rem;
		line-height: 1.1;
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	input {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 1rem;
		transition: border-color 0.2s;
	}
	input:focus {
		border-color: var(--acc);
		outline: none;
	}
	button {
		min-height: 44px;
		border-radius: 12px;
		cursor: pointer;
		font-weight: 500;
	}
	button:disabled {
		opacity: 0.6;
		cursor: progress;
	}
	.primary {
		border: 0;
		background: var(--acc);
		color: var(--onacc);
		box-shadow: 0 0 24px color-mix(in srgb, var(--acc) 40%, transparent);
	}
	.google {
		border: 1px solid var(--line2);
		background: var(--chip);
		color: var(--text);
	}
	.link {
		border: 0;
		background: none;
		color: var(--sub);
		text-decoration: underline;
	}
	.sep {
		display: flex;
		align-items: center;
		gap: 12px;
		color: var(--muted);
		font-size: 0.8125rem;
	}
	.sep::before,
	.sep::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--line);
	}
	.lead,
	.error,
	.info {
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--text2);
		overflow-wrap: anywhere;
	}
	.error,
	.info {
		padding: 10px 14px;
		border: 1px solid var(--acc);
		border-radius: 12px;
		color: var(--text);
	}
	.error {
		border-color: #cf5b58;
		background: color-mix(in srgb, #cf5b58 14%, transparent);
	}
	.secret {
		position: relative;
		display: flex;
	}
	.secret input {
		flex: 1;
		min-width: 0;
		padding-right: 92px;
	}
	.show {
		position: absolute;
		inset: 0 0 0 auto;
		width: 84px;
		border: 0;
		background: none;
		color: var(--acc2);
		font-size: 0.875rem;
	}
	.small {
		align-self: flex-start;
		margin-top: -8px;
		padding: 0;
		font-size: 0.875rem;
	}
	.who {
		border-color: transparent;
		color: var(--sub);
	}
	@keyframes focus {
		from {
			opacity: 0;
			filter: blur(10px);
			transform: scale(0.96);
		}
	}
</style>
