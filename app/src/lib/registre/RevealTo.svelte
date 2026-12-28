<script lang="ts" generics="K extends Revealable">
	import { untrack } from 'svelte';
	import { BORDER_SCRIPT, canShowBorders, reveal, unreveal } from '#lib/supabase/journal.ts';
	import { copyImage, journalFolder, removeImages } from '#lib/supabase/images.ts';
	import PinMap from '#lib/ui/PinMap.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import { Borders } from '#lib/ui/border.ts';
	import { onImage } from '#lib/ui/mapStyle.ts';
	import { placeColor, shownType } from '#lib/ui/places.ts';
	import { complain, say } from '#lib/ui/toasts.svelte.ts';
	import Remove from './Remove.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { citations, type Entities } from './registre.ts';
	import { bodyOf, REVEAL_KIND, revealable, seenBy, ticked, type Part, type Revealable } from './reveal.ts';

	/** « Révéler aux joueurs » : choisir ce qu'ils verront dans le Journal, et qui le verra. */
	interface Props {
		c: Campaign;
		kind: K;
		e: Entities[K];
		/** Sans bouton : la fenêtre s'ouvre tout de suite, et prévient quand elle se ferme. */
		onclose?: () => void;
	}
	let { c, kind, e, onclose }: Props = $props();
	const before = $derived(c.revealOf(kind, e.id));
	const what = $derived(revealable(kind, e, 'dans' in e ? c.get('lieux', e.dans) : undefined));
	const image = $derived(kind === 'quetes' ? undefined : c.portrait(e.id));

	const at = $derived('lat' in e ? c.placeOf(e) : null);
	/** L'épingle des joueurs n'est plus là où le registre place le lieu. */
	const moved = $derived(!!at && before?.lat != null && c.moved(before, at));

	/** Sa frontière, telle que les joueurs la recevraient. */
	const contour = $derived(at && 'contour' in e ? c.contourToShow(e) : null);
	const areas = $derived.by(() => {
		if (!contour) return [];
		// Seule ici : les voisins que les joueurs connaissent la découperont dans le Journal.
		const all = new Borders([{ id: e.id, text: contour }], new Map());
		return [{ id: e.id, name, shape: all.shape(e.id), color: placeColor(on.includes(what.line.id) ? shownType(what.line.text) : ''), trait: all.border(e.id)!.trait, depth: 0 }];
	});

	/** Personnages à qui c'est réservé ; vide si toute la table le voit. */
	const only = $derived.by(() => {
		const who = seenBy(before, c.pjs);
		return !before || who === 'tous' ? '' : who.map((p) => p.name).join(', ') || 'personne';
	});

	let open = $state(false);
	let name = $state('');
	let on = $state<string[]>([]);
	let picture = $state(false);
	let mapped = $state(false);
	let bordered = $state(false);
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
			// Déjà révélé sans sa place : elle ne part pas par mégarde.
			mapped = !!at && (!before || before.lat !== null);
			bordered = !!contour && canShowBorders() && (!before || !!before.border);
			everyone = before?.everyone ?? true;
			chosen = before?.targets.map((t) => t.character_id).filter((id) => c.pjs.some((p) => p.id === id)) ?? [];
			open = true;
		} catch (x) {
			error = `Impossible pour l’instant : ${(x as Error).message}.`;
			if (onclose) {
				complain(error);
				onclose();
			}
		}
		busy = false;
	}
	function shut() {
		open = false;
		onclose?.();
	}
	$effect(() => untrack(() => void (onclose && start())));
	$effect(() => {
		if (c.revealing !== e.id) return;
		c.revealing = '';
		untrack(() => void start());
	});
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
		// Pas encore placé sur cette carte : sa place sur l'autre reste connue.
		const spot = at ? mapped && at : before && before.lat !== null && onImage(before) !== c.onImage && { lat: before.lat, lng: before.lng };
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
				lat: spot ? spot.lat : null,
				lng: spot ? spot.lng : null,
				border: at ? (mapped && bordered && canShowBorders() ? contour : null) : spot && before ? before.border : null,
				characters: everyone ? [] : $state.snapshot(chosen)
			});
			if (old) void removeImages([old]);
			if (everyone && e.cache) e.cache = false;
			say(before ? 'Mis à jour dans le Journal.' : 'Publié dans le Journal, section « Révélés ».');
			await c.readReveals().catch(() => {});
			shut();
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
			shut();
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

{#if !onclose}
	<button type="button" class="btn" disabled={busy && !open} onclick={start}>{before ? 'Révélé · modifier' : 'Révéler aux joueurs'}</button>
	{#if only}<span class="chip">Révélé seulement à {only}</span>{/if}
	{#if !open && error}<span class="sub" role="alert">{error}</span>{/if}
{/if}

{#if open}
	<dialog aria-label="Révéler aux joueurs" {@attach show} onclose={shut}>
		<form class="stack" onsubmit={(x) => { x.preventDefault(); void send(); }}>
			<h2>Révéler aux joueurs</h2>
			<p class="sub">Le Journal le montre dans « Révélés ». Rien d’autre du registre n’est visible.</p>
			<h3>Ce que les joueurs verront</h3>
			<label class="field">Nom montré <input type="text" bind:value={name} maxlength="300" autocomplete="off" /></label>
			{#if image}<label class="check"><input type="checkbox" bind:checked={picture} /><Picture path={image} {name} size={48} />{kind === 'pnj' ? 'Portrait' : 'Image principale'}</label>{/if}
			{#if what.line.text}{@render part(what.line)}{/if}
			{#each what.parts as p (p.id)}{@render part(p)}{/each}
			{#if at}
				<label class="check"><input type="checkbox" bind:checked={mapped} />Sa place sur la carte du Journal</label>
				{#if mapped && contour}<label class="check"><input type="checkbox" bind:checked={bordered} disabled={!canShowBorders()} /><span class="stack"><span>Sa frontière</span>{#if !canShowBorders()}<span class="sub">Impossible pour l’instant : {BORDER_SCRIPT}.</span>{/if}</span></label>{/if}
				{#if mapped}<PinMap look={c.mapStyle} label="Sa place" height="190px" areas={bordered ? areas : []} selected={e.id} pins={[{ id: e.id, name: name.trim() || 'Sans nom', at, color: placeColor(on.includes(what.line.id) ? shownType(what.line.text) : '') }]} />
				{:else}<p class="sub">Le lieu sera dans « Révélés », sans son emplacement.</p>{/if}
				{#if moved}<p class="sub">Ce lieu a changé de place depuis : les joueurs n’ont encore que l’ancienne.</p>{/if}
				{#if before?.border && contour !== before.border && !moved}<p class="sub">Sa frontière a changé depuis : les joueurs ont encore l’ancienne.</p>{/if}
			{/if}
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
