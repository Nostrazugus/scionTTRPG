<script lang="ts" generics="K extends Revealable">
	import { reveal, unreveal } from '#lib/supabase/journal.ts';
	import { copyImage, journalFolder, removeImages } from '#lib/supabase/images.ts';
	import Picture from '#lib/ui/Picture.svelte';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import Remove from './Remove.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { citations, type Entities } from './registre.ts';
	import { bodyOf, REVEAL_KIND, revealable, ticked, type Part, type Revealable } from './reveal.ts';

	/** « Révéler aux joueurs » : choisir ce qu'ils verront dans le Journal, et qui le verra. */
	let { c, kind, e }: { c: Campaign; kind: K; e: Entities[K] } = $props();
	const before = $derived(c.reveals.find((r) => r.kind === REVEAL_KIND[kind] && r.source === e.id));
	const what = $derived(revealable(kind, e));
	const image = $derived(kind === 'quetes' ? undefined : c.portrait(e.id));

	/** Personnages à qui c'est réservé ; vide si toute la table le voit. */
	const only = $derived(before && !before.everyone ? c.pjs.filter((p) => before.targets.some((t) => t.character_id === p.id)).map((p) => p.name).join(', ') || 'personne' : '');

	let open = $state(false);
	let name = $state('');
	let on = $state<string[]>([]);
	let picture = $state(false);
	let everyone = $state(true);
	let chosen = $state<string[]>([]);
	let busy = $state(false);
	let error = $state('');
	async function start() {
		busy = true;
		error = '';
		// Ce qui est révélé a pu changer depuis le Journal.
		try {
			await c.readReveals();
			name = before?.title ?? what.name;
			on = ticked(what, before);
			picture = before ? !!before.image : true;
			everyone = before?.everyone ?? true;
			chosen = before?.targets.map((t) => t.character_id).filter((id) => c.pjs.some((p) => p.id === id)) ?? [];
			open = true;
		} catch (x) {
			error = `Impossible pour l’instant : ${(x as Error).message}.`;
		}
		busy = false;
	}
	const parts = $derived(what.parts.filter((p) => on.includes(p.id)));
	/** Noms cités dans ce qui part, que les joueurs ne connaissent pas encore. */
	const leaks = $derived.by(() => {
		const texts: Record<string, unknown> = { ...e };
		const cited = parts.flatMap((p) => citations(String(texts[p.id] ?? '')).filter((x) => x.cited).map((x) => x.text));
		return [...new Set(cited)].filter((n) => c.named(n)?.hidden);
	});
	const ready = $derived(!!name.trim() && (everyone || chosen.length > 0));

	async function send() {
		if (busy || !ready) return;
		busy = true;
		error = '';
		const old = before?.image;
		let copy: string | null = null;
		try {
			// Les joueurs n'ouvrent pas les images du registre : ils en reçoivent une copie.
			if (picture && image) copy = await copyImage(image, journalFolder(c.table.id, c.me));
			await reveal(c.table.id, {
				kind: REVEAL_KIND[kind],
				source: e.id,
				title: name.trim(),
				subtitle: on.includes(what.line.id) ? what.line.text.slice(0, 500) : '',
				body: bodyOf(parts),
				image: copy,
				characters: everyone ? [] : $state.snapshot(chosen)
			});
			if (old) void removeImages([old]);
			if (everyone && e.cache) e.cache = false;
			say(before ? 'Mis à jour dans le Journal.' : 'Publié dans le Journal, section « Révélés ».');
			open = false;
			await c.readReveals().catch(() => {});
		} catch (x) {
			if (copy) void removeImages([copy]);
			error = `Non publié : ${(x as Error).message}.`;
		}
		busy = false;
	}
	async function drop() {
		if (busy || !before) return;
		busy = true;
		error = '';
		try {
			await unreveal(before);
			await c.readReveals();
			say('Retiré du Journal.');
			open = false;
		} catch (x) {
			error = `Non retiré : ${(x as Error).message}.`;
		}
		busy = false;
	}
	const show = (d: HTMLDialogElement) => d.showModal();
</script>

{#snippet part(p: Part)}
	<label class="check"><input type="checkbox" bind:group={on} value={p.id} /><span class="stack"><span>{p.label}</span><span class="sub extract">{p.text}</span></span></label>
{/snippet}

<button type="button" class="btn" disabled={busy && !open} onclick={start}>{before ? 'Révélé · modifier' : 'Révéler aux joueurs'}</button>
{#if only}<span class="chip">Révélé seulement à {only}</span>{/if}
{#if !open && error}<span class="sub" role="alert">{error}</span>{/if}

{#if open}
	<dialog aria-label="Révéler aux joueurs" {@attach show} onclose={() => (open = false)}>
		<form class="stack" onsubmit={(x) => { x.preventDefault(); void send(); }}>
			<h2>Révéler aux joueurs</h2>
			<p class="sub">Le Journal le montre dans « Révélés ». Rien d’autre du registre n’est visible.</p>
			<h3>Ce que les joueurs verront</h3>
			<label class="field">Nom montré <input type="text" bind:value={name} maxlength="300" autocomplete="off" /></label>
			{#if image}<label class="check"><input type="checkbox" bind:checked={picture} /><Picture path={image} {name} size={48} />{kind === 'pnj' ? 'Portrait' : 'Image principale'}</label>{/if}
			{#if what.line.text}{@render part(what.line)}{/if}
			{#each what.parts as p (p.id)}{@render part(p)}{/each}
			{#if leaks.length}<p role="alert">Ce texte nomme {leaks.join(', ')}, encore marqué « Inconnu des PJ ».</p>{/if}
			<h3>Qui le voit</h3>
			<label class="check"><input type="checkbox" bind:checked={everyone} />Tout le monde</label>
			{#if !everyone}
				<div class="people">
					{#each c.pjs as p (p.id)}<label class="check"><input type="checkbox" bind:group={chosen} value={p.id} />{p.name}<span class="sub">{p.player}</span></label>
					{:else}<p class="sub">Aucun personnage sur cette table.</p>{/each}
				</div>
			{/if}
			{#if error}<p role="alert">{error}</p>{/if}
			<div class="row">
				<button class="btn primary" disabled={busy || !ready}>{busy ? 'Un instant…' : before ? 'Mettre à jour le Journal' : 'Publier dans le Journal'}</button>
				<button type="button" class="btn quiet" onclick={(x) => x.currentTarget.closest('dialog')?.close()}>Annuler</button>
			</div>
			{#if before}<Remove label="Retirer du Journal" warn="Les joueurs ne le verront plus." onremove={drop} />{/if}
		</form>
	</dialog>
{/if}

<style>
	dialog {
		width: min(560px, calc(100vw - 24px));
		max-width: none;
		max-height: calc(100dvh - 24px);
		margin: auto;
		padding: clamp(18px, 4vw, 28px);
		overflow-y: auto;
		border: 1px solid var(--line2);
		border-radius: 20px;
		background: var(--panel);
		color: var(--text);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.6);
	}
	form {
		gap: 12px;
	}
	.check .stack {
		gap: 2px;
		min-width: 0;
	}
	.extract {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
		overflow: hidden;
		white-space: pre-line;
	}
	.people {
		padding-left: 34px;
	}
</style>
