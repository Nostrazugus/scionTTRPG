<script lang="ts">
	import { tick } from 'svelte';
	import { pictures } from '#lib/ui/pictures.svelte.ts';
	import Book from './Book.svelte';
	import { chapters, longDate, timeline } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	let { j, onclose }: { j: Journal; onclose: () => void } = $props();
	const all = $derived(timeline(j.articles.filter((a) => a.visibility === 'tous')));
	let session = $state('');
	let images = $state(true);
	let comments = $state(false);
	let notes = $state(false);
	const parts = $derived(chapters(j.articles, { session, notes }));
	let book: HTMLElement | undefined = $state();
	let making = $state(false);
	let warn = $state('');

	/** Les images doivent être là avant d'ouvrir la fenêtre d'impression. */
	async function make() {
		making = true;
		warn = '';
		await tick();
		const paths = images ? parts.flatMap((p) => p.articles.flatMap((a) => a.images.map((i) => i.url))) : [];
		const wanted = paths.length;
		const until = Date.now() + 20_000;
		const list = () => [...(book?.querySelectorAll('img') ?? [])];
		while (Date.now() < until && (paths.some((p) => pictures.url(p) === undefined) || list().some((i) => !i.complete))) await new Promise((r) => setTimeout(r, 200));
		const ready = list().filter((i) => i.complete && i.naturalWidth).length;
		if (ready < wanted) warn = `${wanted - ready} image${wanted - ready > 1 ? 's' : ''} sur ${wanted} n’ont pas pu être chargées : elles manquent dans le PDF.`;
		const title = document.title;
		// Le nom proposé pour le fichier.
		document.title = `Journal · ${j.table.name}${session && session !== 'sans' ? ` · séance ${session}` : ''}`;
		window.print();
		document.title = title;
		making = false;
	}
</script>

<header class="screen">
	<h1>Exporter le Journal</h1>
	<button type="button" class="btn quiet" onclick={onclose}>Fermer</button>
	<button type="button" class="btn primary" disabled={making || !parts.length} onclick={make}>{making ? 'Préparation…' : 'Créer le PDF'}</button>
</header>
{#if warn}<p class="screen" role="alert">{warn}</p>{/if}
<div class="cols">
	<div class="card screen">
		<h2>Que mettre dedans ?</h2>
		<label class="field">Séances
			<select bind:value={session}><option value="">Tout le Journal</option>{#each all as s (s.number)}<option value={String(s.number ?? 'sans')}>{s.number === null ? 'Hors séance' : `Séance ${s.number}`}{s.date ? ` · ${longDate(s.date)}` : ''}</option>{/each}</select>
		</label>
		<div>
			<label class="check"><input type="checkbox" bind:checked={images} />Les images</label>
			<label class="check"><input type="checkbox" bind:checked={comments} />Les commentaires</label>
			<label class="check"><input type="checkbox" bind:checked={notes} />Les notes hors jeu</label>
		</div>
		<p class="sub">Jamais dedans : les textes cachés, les brouillons et les articles pour le MJ seulement.</p>
		<p class="sub">Dans la fenêtre qui s’ouvre, choisis « Enregistrer au format PDF » comme imprimante.</p>
	</div>
	<div class="preview" bind:this={book}>
		{#if parts.length}<Book {j} {parts} {images} {comments} />{:else}<p class="info">Rien à exporter avec ces choix.</p>{/if}
	</div>
</div>

<style>
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	h1 {
		flex: 1 1 240px;
		font-size: clamp(1.625rem, 4vw, 2.125rem);
	}
	.cols {
		display: grid;
		grid-template-columns: 340px minmax(0, 1fr);
		align-items: start;
		gap: 24px;
	}
	.preview {
		max-height: 80dvh;
		overflow: auto;
		padding: 16px;
		border-radius: var(--radius);
		background: var(--line);
	}
	@media (max-width: 860px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media print {
		@page {
			size: A5;
			margin: 16mm 15mm 18mm;
			@bottom-center {
				content: counter(page);
				font: 9pt Georgia, serif;
				color: #5a5043;
			}
		}
		.screen {
			display: none !important;
		}
		.cols {
			display: block;
		}
		.preview {
			max-height: none;
			overflow: visible;
			padding: 0;
			background: none;
		}
	}
</style>
