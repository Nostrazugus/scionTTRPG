<script lang="ts">
	import type { SheetEditor } from './editor.svelte.ts';

	/** En bas de l'écran, toujours visible : état de l'enregistrement, messages et conflit à trancher. */
	let { editor }: { editor: SheetEditor } = $props();

	const LABELS = { saved: 'Enregistré ✓', pending: 'Enregistrement…', error: '⚠ Non enregistré', conflict: '⚠ Non enregistré' };

	$effect(() => {
		if (!editor.notice) return;
		const t = setTimeout(() => (editor.notice = ''), 7000);
		return () => clearTimeout(t);
	});
</script>

<div class="dock">
	{#if editor.status === 'conflict'}
		<div class="message" role="alertdialog" aria-label="Fiche modifiée ailleurs">
			<p><b>Cette fiche a changé ailleurs</b> (autre onglet, autre appareil ou ancien site) pendant que tu la modifiais. Quelle version garder ?</p>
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
	{:else if editor.beforeImport}
		<div class="message" role="status">
			<p>Fiche importée.</p>
			<div class="actions">
				<button type="button" class="btn" onclick={() => editor.undoImport()}>Annuler l’import</button>
				<button type="button" class="btn" onclick={() => (editor.beforeImport = null)}>D’accord</button>
			</div>
		</div>
	{:else if editor.notice}
		<div class="message" role="status"><p>{editor.notice}</p></div>
	{/if}
	{#if editor.editable}
		<p class={['pill', editor.status]} role="status">{LABELS[editor.status]}</p>
	{/if}
</div>

<style>
	.dock {
		position: fixed;
		right: max(16px, env(safe-area-inset-right));
		bottom: max(16px, env(safe-area-inset-bottom));
		left: 16px;
		z-index: 20;
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
		pointer-events: none;
	}
	.pill,
	.message {
		pointer-events: auto;
		margin: 0;
		background: var(--chip);
		border: 1px solid var(--line2);
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.28);
	}
	.pill {
		padding: 8px 14px;
		border-radius: 999px;
		font-size: 14px;
		color: var(--sub);
	}
	.pill.pending {
		color: var(--text);
	}
	.pill:is(.error, .conflict) {
		border-color: #cf5b58;
		color: var(--text);
	}
	.message {
		max-width: 460px;
		padding: 16px 18px;
		border-radius: 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		animation: rise 0.45s var(--ease-out);
	}
	.message p {
		margin: 0;
		font-size: 15px;
		line-height: 1.5;
		color: var(--text);
	}
	b {
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	/* Au-dessus des boutons « Lancer les dés » et « Mode séance ». */
	@media (max-width: 640px) {
		.dock {
			bottom: calc(max(16px, env(safe-area-inset-bottom)) + 54px);
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
</style>
