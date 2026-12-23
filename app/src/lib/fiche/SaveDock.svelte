<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { AutoSaver } from '#lib/autosave.svelte.ts';
	import SavePill from '#lib/ui/SavePill.svelte';

	/** En bas de l'écran, toujours visible : état de l'enregistrement, messages et conflit à trancher. */
	interface Props {
		editor: AutoSaver<object, object>;
		/** « Cette fiche », « Ce registre ». */
		what?: string;
		/** État de l'enregistrement ; sans lui, il est montré ailleurs sur la page. */
		pill?: boolean;
		/** Message à la place des autres, en dehors des problèmes d'enregistrement. */
		message?: Snippet | false;
	}
	let { editor, what = 'Cette fiche', pill = true, message = false }: Props = $props();

	/** « Enregistré » s'efface après 2 secondes ; un problème, lui, reste. */
	let shown = $state(false);
	$effect(() => {
		if (editor.status !== 'saved') return void (shown = true);
		const t = setTimeout(() => (shown = false), 2000);
		return () => clearTimeout(t);
	});
	$effect(() => {
		if (!editor.notice) return;
		const t = setTimeout(() => (editor.notice = ''), 7000);
		return () => clearTimeout(t);
	});
</script>

<div class="dock">
	{#if editor.status === 'conflict'}
		<div class="message" role="alertdialog" aria-label="{what} a changé ailleurs">
			<p><b>{what} a changé ailleurs</b> (autre onglet, autre appareil ou ancien site) en même temps que tes modifications. Quelle version garder ?</p>
			<div class="actions">
				<button type="button" class="btn" onclick={() => editor.takeTheirs()}>Reprendre l’autre version</button>
				<button type="button" class="btn primary" onclick={() => editor.keepMine()}>Garder ce que j’ai à l’écran</button>
			</div>
		</div>
	{:else if editor.status === 'error'}
		<div class="message" role="alert">
			<p><b>Non enregistré :</b> {editor.error} Tes modifications restent gardées dans ce navigateur.</p>
			<div class="actions"><button type="button" class="btn" onclick={() => editor.save()}>Réessayer</button></div>
		</div>
	{:else if message}
		<div class="message" role="status">{@render message()}</div>
	{:else if editor.notice}
		<div class="message" role="status"><p>{editor.notice}</p></div>
	{/if}
	{#if pill && editor.editable && shown}
		<SavePill status={editor.status} />
	{/if}
</div>

<style>
	.dock {
		position: fixed;
		right: max(16px, env(safe-area-inset-right));
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + var(--nav-h));
		left: 16px;
		z-index: 20;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
		pointer-events: none;
	}
	.message {
		pointer-events: auto;
		margin: 0;
		background: var(--chip);
		border: 1px solid var(--line2);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.28);
		max-width: 460px;
		padding: 16px 18px;
		border-radius: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		animation: rise 0.45s var(--ease-out);
	}
	.message :global(p) {
		margin: 0;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--text);
	}
	.message :global(b) {
		font-weight: 600;
	}
	.message :global(.actions) {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	/* Au-dessus du bouton rond des dés. */
	@media (max-width: 760px) {
		.dock {
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 72px + var(--nav-h));
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
</style>
