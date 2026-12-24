<script lang="ts">
	import { toFloat } from '#lib/codex/float.svelte.ts';
	import { pageMenu } from '#lib/ui/pageMenu.svelte.ts';
	import type { SheetEditor } from './editor.svelte.ts';
	import { readExport } from './sheet.ts';
	import type { FicheData } from './types.ts';

	/** « ⋯ » de l'en-tête : le Codex par-dessus la fiche, l'export et l'import. Sur téléphone, dans le « ⋯ » de la barre. */
	let { editor, codex }: { editor: SheetEditor; codex: string } = $props();
	const uid = $props.id();
	let button: HTMLButtonElement | undefined = $state();
	let menu: HTMLElement | undefined = $state();
	/** Sous son bouton, aligné à droite. */
	function onbeforetoggle(e: ToggleEvent) {
		if (e.newState !== 'open') return;
		const from = button!.getBoundingClientRect();
		menu!.style.top = `${from.bottom + 8}px`;
		menu!.style.right = `${Math.max(12, document.documentElement.clientWidth - from.right)}px`;
	}
	/** Un choix ferme le menu où il se trouve. */
	const close = (e: Event) => (e.currentTarget as Element).closest<HTMLElement>('[popover]')?.hidePopover();
	$effect(() => {
		pageMenu.title = 'Cette fiche';
		pageMenu.items = entries;
		return () => (pageMenu.items = null);
	});
	let input: HTMLInputElement | undefined = $state();
	let dialog: HTMLDialogElement | undefined = $state();
	let incoming = $state.raw<FicheData | null>(null);
	let error = $state('');

	function exportFile() {
		const url = URL.createObjectURL(new Blob([JSON.stringify(editor.data, null, 2)], { type: 'application/json' }));
		const a = document.createElement('a');
		a.href = url;
		a.download = `${editor.data.personnage.replace(/[\\/:*?"<>|]/g, '').trim() || 'fiche-scion'}.json`;
		a.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
	async function choose() {
		const file = input?.files?.[0];
		if (!file) return;
		error = '';
		try {
			incoming = readExport(await file.text());
		} catch (e) {
			incoming = null;
			error = (e as Error).message;
		}
		if (input) input.value = '';
		dialog?.showModal();
	}
	function confirm() {
		if (incoming) editor.importData(incoming);
		dialog?.close();
	}
</script>

{#snippet entries()}
	<a class="entry" href={codex} onclick={(e) => { close(e); toFloat(e); }}>Ouvrir le Codex<small>Par-dessus la fiche</small></a>
	<button type="button" class="entry" onclick={(e) => { close(e); exportFile(); }}>Exporter la fiche<small>Une copie dans un fichier</small></button>
	{#if editor.editable}<button type="button" class="entry" onclick={(e) => { close(e); input?.click(); }}>Importer une fiche<small>Remplace celle-ci, annulable</small></button>{/if}
{/snippet}

<button type="button" class="more" popovertarget="{uid}-menu" aria-label="Codex, export et import" bind:this={button}>⋯</button>
<div popover class="menu" id="{uid}-menu" bind:this={menu} {onbeforetoggle}>{@render entries()}</div>
{#if editor.editable}
	<input type="file" accept="application/json,.json" hidden bind:this={input} onchange={choose} />
	<dialog bind:this={dialog} aria-label="Importer une fiche">
		{#if incoming}
			<p>
				Remplacer le contenu de <b>{editor.data.personnage || 'cette fiche'}</b> par le fichier de <b>{incoming.personnage || 'personnage sans nom'}</b> ?
			</p>
			<p class="info">Tu pourras annuler juste après.</p>
			<div>
				<button type="button" class="btn" onclick={() => dialog?.close()}>Ne rien changer</button>
				<button type="button" class="btn primary" onclick={confirm}>Remplacer</button>
			</div>
		{:else}
			<p>{error}</p>
			<div><button type="button" class="btn" onclick={() => dialog?.close()}>Fermer</button></div>
		{/if}
	</dialog>
{/if}

<style>
	.more {
		flex-shrink: 0;
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		font-size: 1.25rem;
		color: var(--text);
		cursor: pointer;
	}
	.more:hover,
	.more:has(+ :popover-open) {
		border-color: var(--acc);
	}
	.menu {
		position: fixed;
		inset: auto;
		width: min(280px, calc(100vw - 24px));
		margin: 0;
		padding: 8px;
		border: 1px solid var(--line2);
		border-radius: 16px;
		background: var(--panel);
		color: var(--text);
		box-shadow: 0 18px 60px rgb(0 0 0 / 0.6);
	}
	.entry {
		display: block;
		width: 100%;
		min-height: 56px;
		padding: 8px 12px;
		border: 0;
		border-radius: 10px;
		background: none;
		font-size: 0.9375rem;
		text-align: left;
		text-decoration: none;
		color: var(--text);
		cursor: pointer;
	}
	.entry:hover {
		background: var(--chip);
	}
	small {
		display: block;
		margin-top: 2px;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	/* La barre a alors son propre « ⋯ ». */
	@media (max-width: 860px) {
		.more {
			display: none;
		}
	}
	dialog {
		max-width: min(440px, calc(100vw - 32px));
		padding: 24px;
		border: 1px solid var(--line2);
		border-radius: var(--radius);
		background: var(--panel);
		color: var(--text);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.55);
	}
	dialog p {
		margin: 0 0 12px;
		font-size: 1.0625rem;
		line-height: 1.5;
	}
	dialog .info {
		font-size: 0.9375rem;
	}
	dialog div {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 20px;
	}
</style>
