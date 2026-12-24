<script lang="ts">
	import { keepOnly, portraitFolder, thumb, uploadImage } from '#lib/supabase/images.ts';
	import ImageInput from '#lib/ui/ImageInput.svelte';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import { pictures } from '#lib/ui/pictures.svelte.ts';
	import { removing } from '#lib/undoing.svelte.ts';
	import type { SheetEditor } from './editor.svelte.ts';

	/** Le petit portrait de l'en-tête ; sans image, de quoi en choisir une, ou l'initiale. */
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
	/** Dix secondes pour se raviser : le fichier ne part qu'après. */
	function drop() {
		open = false;
		removing(editor, 'le portrait', () => (editor.data.portrait = ''), async () => {
			await editor.save();
			if (!editor.unsaved) await keepOnly(editor.id, editor.data.portrait ?? '');
		});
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

<div class={['frame', { photo: url }]}>
	{#if url}
		<button type="button" aria-label="Portrait de {d.personnage || 'ce personnage'}, voir en grand" onclick={() => (open = true)}><img src={url} alt="" /></button>
	{:else if editor.editable}
		<ImageInput label="Portrait" quiet {busy} onpick={add} />
	{:else}
		<span aria-hidden="true">{(d.personnage.trim()[0] ?? '?').toUpperCase()}</span>
	{/if}
</div>
{#if open && path}
	<Lightbox {path} name="Portrait de {d.personnage || 'ce personnage'}" onclose={() => (open = false)}>
		{#snippet actions()}
			{#if editor.editable}
				<ImageInput label="Changer le portrait" {busy} onpick={add} />
				<button type="button" class="btn" disabled={busy} onclick={drop}>Retirer</button>
			{/if}
		{/snippet}
	</Lightbox>
{/if}

<style>
	.frame {
		flex-shrink: 0;
		width: 64px;
		height: 64px;
		display: grid;
		place-items: stretch;
		border: 1px dashed var(--line2);
		border-radius: 14px;
		background: var(--chip);
		overflow: hidden;
	}
	.photo {
		border: 1px solid var(--acc);
	}
	button:not(.btn) {
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
	img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	span {
		align-self: center;
		text-align: center;
		font: 400 1.75rem var(--disp);
		color: var(--acc);
	}
	.frame > :global(.btn) {
		min-height: 0;
		padding: 0;
		border: 0;
		border-radius: 0;
		background: none;
		font-size: 0.75rem;
		font-weight: 400;
		color: var(--sub);
	}
	@media (max-width: 760px) {
		.frame {
			width: 52px;
			height: 52px;
		}
	}
</style>
