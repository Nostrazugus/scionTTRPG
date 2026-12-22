<script lang="ts">
	import type { Snippet } from 'svelte';
	import { auth } from '#lib/supabase/auth.svelte.ts';

	/** open : page lisible sans être connecté. */
	let { children, open = false }: { children: Snippet; open?: boolean } = $props();

	let mode = $state<'signin' | 'signup'>('signin');
	let email = $state('');
	let password = $state('');
	let message = $state('');
	let busy = $state(false);

	$effect(() => {
		auth.init();
	});

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		message = '';
		if (!email.trim() || !password) {
			message = 'Renseigne un e-mail et un mot de passe.';
			return;
		}
		busy = true;
		message = (mode === 'signin' ? await auth.signIn(email.trim(), password) : await auth.signUp(email.trim(), password)) ?? '';
		busy = false;
	}

	async function google() {
		message = '';
		busy = true;
		message = (await auth.signInWithGoogle()) ?? '';
		busy = false;
	}
</script>

{#if open}
	{@render children()}
{:else if !auth.ready}
	<div class="wait" aria-busy="true" aria-label="Chargement"></div>
{:else if auth.user}
	{@render children()}
{:else}
	<main class="gate">
		<form class="card" onsubmit={submit}>
			<p class="eyebrow">Scion · nouvelle version</p>
			<h1>{mode === 'signin' ? 'Connexion' : 'Créer un compte'}</h1>
			<p class="hint">Les mêmes comptes que sur le site actuel.</p>

			<button type="button" class="google" onclick={google} disabled={busy}>Se connecter avec Google</button>

			<div class="sep" aria-hidden="true"><span>ou</span></div>

			<label>
				E-mail
				<input type="email" autocomplete="email" bind:value={email} />
			</label>
			<label>
				Mot de passe
				<input
					type="password"
					autocomplete={mode === 'signin' ? 'current-password' : 'new-password'}
					bind:value={password}
				/>
			</label>

			<p class="message" role="status" aria-live="polite">{message}</p>

			<button type="submit" class="primary" disabled={busy}>
				{mode === 'signin' ? 'Se connecter' : 'Créer le compte'}
			</button>
			<button
				type="button"
				class="link"
				onclick={() => {
					mode = mode === 'signin' ? 'signup' : 'signin';
					message = '';
				}}
			>
				{mode === 'signin' ? 'Pas encore de compte ? Créer un compte' : 'Déjà un compte ? Se connecter'}
			</button>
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
		font-size: 13px;
		font-weight: 500;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--acc);
	}
	h1 {
		font-size: 40px;
		line-height: 1.1;
	}
	.hint {
		margin: 0 0 6px;
		color: var(--sub);
	}
	label {
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 14px;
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
		font-size: 16px;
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
		font-size: 13px;
	}
	.sep::before,
	.sep::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--line);
	}
	.message {
		margin: 0;
		min-height: 1.2em;
		font-size: 14px;
		color: var(--acc2);
	}
	@keyframes focus {
		from {
			opacity: 0;
			filter: blur(10px);
			transform: scale(0.96);
		}
	}
</style>
