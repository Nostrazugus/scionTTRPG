<script lang="ts">
	import type { SheetEditor } from './editor.svelte.ts';
	import { readExport } from './sheet.ts';
	import type { FicheData } from './types.ts';

	let { editor }: { editor: SheetEditor } = $props();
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

<button type="button" class="btn" onclick={exportFile}>Exporter</button>
{#if editor.editable}
	<button type="button" class="btn" onclick={() => input?.click()}>Importer</button>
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
		font-size: 17px;
		line-height: 1.5;
	}
	dialog .info {
		font-size: 15px;
	}
	dialog div {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-top: 20px;
	}
</style>
