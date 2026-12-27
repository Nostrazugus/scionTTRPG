<script lang="ts">
	import type { Campaign } from './campaign.svelte.ts';
	import { registreFolder } from '#lib/supabase/images.ts';
	import { backup, keepImages, plain, readBackup, today, type Imported, type Registre } from './registre.ts';

	/** Tout le registre dans un fichier, et l'inverse, avec confirmation. */
	let { c }: { c: Campaign } = $props();
	let error = $state('');
	let read = $state.raw<Imported | null>(null);
	/** Registre d'avant l'import, pour y revenir. */
	let before = $state.raw<Registre | null>(null);

	function save() {
		const link = document.createElement('a');
		const url = URL.createObjectURL(new Blob([backup($state.snapshot(c.data) as Registre, c.table)], { type: 'application/json' }));
		link.href = url;
		link.download = `registre-mj-${plain(c.table.name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scion'}-${today()}.json`;
		link.click();
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}
	async function choose(e: Event & { currentTarget: HTMLInputElement }) {
		const input = e.currentTarget;
		const file = input.files?.[0];
		error = '';
		read = before = null;
		if (!file) return;
		try {
			read = readBackup(await file.text(), c.sheets);
		} catch (x) {
			error = (x as Error).message;
		}
		// Le même fichier peut être choisi une seconde fois.
		input.value = '';
	}
	function replace() {
		before = $state.snapshot(c.data) as Registre;
		// Les images d'une autre table ne s'ouvriraient pas ici.
		c.editor.data = keepImages(read!.data, (p) => p.startsWith(`${registreFolder(c.table.id)}/`));
		read = null;
	}
	const counts = (r: Registre) => ([['PNJ', 'PNJ', r.pnj], ['lieu', 'lieux', r.lieux], ['quête', 'quêtes', r.quetes], ['séance', 'séances', r.seances], ['scène', 'scènes', r.meta.v2.scenes]] as const).map(([one, many, l]) => `${l.length} ${l.length > 1 ? many : one}`).join(', ');
</script>

<section class="card">
	<h2>Sauvegarde</h2>
	<p class="sub">Tous les textes du registre dans un fichier, à garder chez toi. Les images n’y sont pas.{c.archived ? '' : ' L’import demande une confirmation avant de remplacer quoi que ce soit.'}</p>
	<div class="row">
		<button type="button" class="btn" onclick={save}>Exporter</button>
		{#if !c.archived}<label class="btn quiet file">Importer <input type="file" accept=".json,application/json" onchange={choose} /></label>{/if}
	</div>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if read && !c.archived}
		<div class="ask stack" role="alertdialog" aria-label="Remplacer le registre">
			<p><b>Remplacer tout le registre actuel par ce fichier ?</b></p>
			<p class="sub">Dans le fichier{read.from ? ` (table « ${read.from} »)` : ''} : {counts(read.data)}.</p>
			<p class="sub">Aujourd’hui : {counts(c.data)}.</p>
			{#if read.lost.length}<p class="sub">Sans fiche à leur nom sur cette table, leurs notes ne seront pas reprises : {read.lost.join(', ')}.</p>{/if}
			<div class="row">
				<button type="button" class="btn primary" onclick={replace}>Confirmer : remplacer</button>
				<button type="button" class="btn quiet" onclick={() => (read = null)}>Annuler</button>
			</div>
		</div>
	{/if}
	{#if before && !c.archived}
		<div class="ask row" role="status">
			<span>Registre importé.</span>
			<button type="button" class="btn quiet" onclick={() => { c.editor.data = before!; before = null; }}>Revenir au registre d’avant</button>
		</div>
	{/if}
</section>

<style>
	.file {
		position: relative;
		display: inline-flex;
		align-items: center;
		cursor: pointer;
	}
	.file input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: pointer;
	}
	.file:focus-within {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
	.ask {
		gap: 12px;
		padding: 16px;
		border-radius: 14px;
		background: var(--bg);
	}
</style>
