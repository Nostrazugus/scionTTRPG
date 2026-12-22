<script lang="ts">
	import { keepOnly, portraitFolder, thumb, uploadImage } from '#lib/supabase/images.ts';
	import ImageInput from '#lib/ui/ImageInput.svelte';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import { pictures } from '#lib/ui/pictures.svelte.ts';
	import type { SheetEditor } from './editor.svelte.ts';

	/** Le cercle de l'en-tête : la Légende, ou le portrait avec la Légende en médaillon. */
	let { editor }: { editor: SheetEditor } = $props();
	const d = $derived(editor.data);
	const path = $derived(d.portrait);
	$effect(() => pictures.want(path && thumb(path)));
	const url = $derived(path && pictures.url(thumb(path)));
	let open = $state(false);
	let busy = $state(false);

	/** L'ancien fichier ne part qu'une fois la fiche enregistrée. */
	async function replace(next: string) {
		editor.data.portrait = next;
		open = false;
		await editor.save();
		if (!editor.unsaved) await keepOnly(editor.id, next);
	}
	async function add(file: File) {
		busy = true;
		try {
			const made = await uploadImage(portraitFolder(editor.id), file);
			await replace(made);
		} catch (e) {
			editor.notice = `Portrait non enregistré : ${(e as Error).message}.`;
		}
		busy = false;
	}
</script>

<div class={['ring', { photo: url }]}>
	{#if url}
		<button type="button" aria-label="Portrait de {d.personnage || 'ce personnage'}, voir en grand" onclick={() => (open = true)}><img src={url} alt="" /></button>
	{/if}
	<span class="legend" aria-hidden="true">{d.legendTotal}</span>
	{#if editor.editable && !url}
		<div class="add"><ImageInput label="Portrait" quiet {busy} onpick={add} /></div>
	{/if}
</div>
{#if open && path}
	<Lightbox {path} name="Portrait de {d.personnage || 'ce personnage'}" onclose={() => (open = false)}>
		{#snippet actions()}
			{#if editor.editable}
				<ImageInput label="Changer le portrait" {busy} onpick={add} />
				<button type="button" class="btn" disabled={busy} onclick={() => replace('')}>Retirer</button>
			{/if}
		{/snippet}
	</Lightbox>
{/if}

<style>
	.ring {
		position: relative;
		width: 120px;
		height: 120px;
		flex-shrink: 0;
		border-radius: 50%;
		border: 1px solid var(--dotoff);
		display: grid;
		place-items: center;
	}
	.ring:not(.photo)::after {
		content: '';
		position: absolute;
		inset: 14px;
		border-radius: 50%;
		border: 1px dashed var(--line2);
		pointer-events: none;
	}
	.legend {
		font: 400 48px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
	}
	button:not(.btn) {
		position: absolute;
		inset: 4px;
		padding: 0;
		border: 0;
		border-radius: 50%;
		background: none;
		overflow: hidden;
		cursor: zoom-in;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	.photo {
		border-color: var(--acc);
	}
	.photo .legend {
		position: absolute;
		right: -4px;
		bottom: -4px;
		width: 42px;
		height: 42px;
		border-radius: 50%;
		border: 1px solid var(--acc);
		background: var(--bg);
		display: grid;
		place-items: center;
		font-size: 21px;
	}
	.add {
		position: absolute;
		bottom: -14px;
		z-index: 1;
	}
	.add :global(.btn) {
		min-height: 32px;
		padding: 0 14px;
		border-radius: 999px;
		background: var(--panel);
		font-size: 13px;
	}
	/* Petit à l'œil, facile à toucher. */
	.add :global(input) {
		inset: -6px;
	}
</style>
