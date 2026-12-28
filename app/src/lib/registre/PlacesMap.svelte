<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { giveTo, writeBorder } from '#lib/ui/border.ts';
	import { BorderEditor } from '#lib/ui/border.svelte.ts';
	import BorderTools from '#lib/ui/BorderTools.svelte';
	import PinMap, { type Area, type Pin, type Spot } from '#lib/ui/PinMap.svelte';
	import PlaceLegend from '#lib/ui/PlaceLegend.svelte';
	import { placeColor, placeType } from '#lib/ui/places.ts';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import type { Campaign } from './campaign.svelte.ts';
	import MapStyleForm from './MapStyleForm.svelte';
	import { above } from './registre.ts';

	/** Une épingle par lieu. Un clic sur la carte propose d'y créer ou d'y placer un lieu. */
	let { c, selected, onhide }: { c: Campaign; selected: string; onhide?: () => void } = $props();

	const parents = $derived(new Set(c.data.lieux.map((l) => l.dans).filter(Boolean)));
	const places = $derived(c.data.lieux.map((l) => ({ id: l.id, name: l.nom.trim() || 'Sans nom', veiled: !!c.item(l.id)?.veiled, type: placeType(l.type), full: parents.has(l.id), at: c.placeOf(l) })).sort((a, b) => a.name.localeCompare(b.name, 'fr')));
	/** Le lieu ouvert, s'il attend encore sa place. */
	const unplaced = $derived(places.find((p) => p.id === selected && !p.at));
	const placed = $derived(places.filter((p) => p.at));
	/** Types masqués depuis la légende ; le lieu ouvert reste toujours visible. */
	let off = $state<string[]>([]);
	const pins: Pin[] = $derived.by(() => {
		const shown = placed.filter((p) => !off.includes(p.type) || p.id === selected);
		const ids = new Set(shown.map((p) => p.id));
		return shown.map((p) => ({
			id: p.id, name: p.name, at: p.at!, color: placeColor(p.type), ring: p.full, secret: p.veiled,
			hint: [p.type, p.full && 'contient d’autres lieux', p.veiled && 'pas encore révélé dans le Journal'].filter(Boolean).join(', '),
			parent: above(c.data.lieux, p.id).findLast((x) => ids.has(x.id))?.id
		}));
	});

	/* ---------- Frontières ---------- */
	let editor = $state.raw<BorderEditor>();
	let every = $state(false);
	const open = $derived(c.get('lieux', selected));
	/** Avec ce qui se retouche, même avant de s'enregistrer. */
	const borders = $derived(editor && open ? c.borders.with(selected, editor.text) : c.borders);
	const areas = $derived.by(() => {
		const known = new Map(places.map((p) => [p.id, p]));
		return borders.ids.flatMap((id): Area[] => {
			const p = known.get(id)!;
			// Le lieu ouvert et ce qu'il contient, ou tout.
			if (id !== selected && !borders.above(id).includes(selected) && !(every && !off.includes(p.type))) return [];
			return [{ id, name: p.name, shape: borders.shape(id), color: placeColor(p.type), trait: borders.border(id)!.trait, depth: borders.depth(id) }];
		});
	});
	const shared = $derived(editor && !editor.busy && borders.has(selected) ? borders.touching(selected).map((x) => ({ ...x, name: places.find((p) => p.id === x.id)!.name, mine: borders.wins(selected, x.id) })) : []);
	function outline() {
		const id = selected;
		spot = null;
		editor = new BorderEditor({ text: open ? c.contourOf(open) : '', onsave: (text) => c.setContour(id, text), plan: c.onImage, roads: () => c.mapStyle?.routes ?? 0 });
	}
	/** La partie commune change de main : le choix s'écrit sur le plus ancien des deux tracés. */
	function give(other: string, winner: string) {
		if (!editor?.b) return;
		const to = giveTo({ id: selected, b: editor.b }, { id: other, b: borders.border(other)! }, winner);
		if (to.id === selected) editor.cede(to.b.cede);
		else c.setContour(other, writeBorder(to.b));
	}
	const center = (): [number, number] => {
		const at = places.find((p) => p.id === selected)?.at ?? map?.view();
		return at ? [at.lat, at.lng] : [0, 0];
	};
	// Un autre lieu, ou l'autre carte : ce tracé est fini.
	$effect(() => {
		void selected;
		void c.onImage;
		return () => untrack(() => (editor = undefined));
	});
	async function all() {
		every = !every;
		await tick();
		if (every) map?.seek();
	}
	/** Toucher la carte à côté du lieu ouvert le referme ; ensuite, ou dans sa frontière, elle propose d'y créer un lieu. */
	function touch(at: Spot) {
		if (selected && !unplaced && !spot) c.go('lieux');
		else if (!c.archived) spot = at;
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key !== 'Escape' || editor || document.querySelector('dialog[open]') || (e.target as Element).closest?.('input, textarea, select')) return;
		if (spot) spot = null;
		else if (selected) c.go('lieux');
	}

	let map: PinMap | undefined = $state();
	/** Endroit cliqué, en attente d'un lieu. */
	let spot = $state.raw<Spot | null>(null);
	let kept = $state(false);
	const round = (v: number) => Number(v.toFixed(6));

	function put(id: string, at: Spot) {
		const l = c.get('lieux', id);
		if (l) Object.assign(l, c.at(at));
		spot = null;
	}
	function create() {
		const at = spot!;
		spot = null;
		c.add('lieux', c.at(at));
	}
	function keepView() {
		const at = map?.view();
		if (!at) return;
		c.v2[c.onImage ? 'cartePlan' : 'carte'] = { lat: round(at.lat), lng: round(at.lng), zoom: at.zoom };
		kept = true;
		setTimeout(() => (kept = false), 2500);
	}
	// Un endroit cliqué sur l'autre carte n'a plus de sens sur celle-ci.
	$effect(() => {
		void c.onImage;
		return () => (spot = null);
	});
	let moving = $state(false);
	let error = $state('');
	async function refresh() {
		moving = true;
		error = '';
		await c.refreshPlaces().then(() => say('Lieux mis à jour dans le Journal.'), (e: Error) => (error = `Journal non mis à jour : ${e.message}.`));
		moving = false;
	}
</script>

<svelte:window {onkeydown} />
<section class="card">
	<div class="head">
		<h2>Carte</h2>
		<div class="row">
			<button type="button" class="btn quiet" onclick={() => map?.home()}>Recentrer</button>
			{#if !c.archived}<button type="button" class="btn quiet" onclick={keepView}>{kept ? 'Vue gardée ✓' : 'Garder cette vue au départ'}</button>{/if}
			{#if onhide}<button type="button" class="btn quiet" onclick={onhide}>Masquer la carte</button>{/if}
		</div>
	</div>
	<PinMap bind:this={map} look={c.mapStyle} label="Carte des lieux" {pins} {selected} {spot} start={(c.onImage ? c.v2.cartePlan : c.v2.carte) ?? undefined} {areas} {editor} onpick={(id) => (id === selected ? c.go('lieux') : c.go('lieux', id))} oninside={c.archived ? undefined : (at) => (spot = at)} onmove={c.archived ? undefined : put} onspot={touch} />
	{#if editor}
		<BorderTools e={editor} {center} ondone={() => (editor = undefined)}>
			{#each shared as x (x.id)}
				<div class="row">
					<p class="sub">Frontière commune avec {x.name}. La partie commune est à {x.mine ? open?.nom || 'ce lieu' : x.name}.{#if x.whole && !x.mine}{' '}Ce lieu est tout entier chez {x.name} : si c’est voulu, indique-le dans « Fait partie de ».{/if}</p>
					<button type="button" class="btn quiet" disabled={editor.busy} onclick={() => give(x.id, x.mine ? x.id : selected)}>La donner à {x.mine ? x.name : open?.nom || 'ce lieu'}</button>
				</div>
			{/each}
		</BorderTools>
	{:else if c.borders.ids.length || (open && !c.archived)}
		<div class="row">
			{#if open && !c.archived}<button type="button" class="btn" onclick={outline}>{c.borders.has(open.id) ? 'Retoucher la frontière' : 'Dessiner la frontière'}</button>{/if}
			{#if c.borders.ids.length}<button type="button" class={['btn', every ? 'on' : 'quiet']} aria-pressed={every} onclick={all}>Toutes les frontières</button>{/if}
		</div>
	{/if}
	<PlaceLegend types={placed.map((p) => p.type)} bind:off rings={placed.some((p) => p.full)} secrets={placed.some((p) => p.veiled)} />
	{#if !c.archived && (c.outdated.length || moving)}
		<div class="row">
			<p class="sub">{c.outdated.length > 1 ? `${c.outdated.length} lieux révélés ont changé` : 'Un lieu révélé a changé'} de place, de parent ou de frontière depuis.</p>
			<button type="button" class="btn" disabled={moving} onclick={refresh}>{moving ? 'Un instant…' : 'Mettre à jour le Journal'}</button>
		</div>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#if !c.archived}<MapStyleForm {c} />{/if}
	{#if c.archived}
		<p class="sub">Une épingle s’ouvre d’un clic.</p>
	{:else if editor}
		<!-- Ses gestes sont expliqués plus haut. -->
	{:else if spot}
		<div class="row" role="status">
			{#if unplaced}<button type="button" class="btn" onclick={() => put(unplaced.id, spot!)}>Placer « {unplaced.name} » ici</button>{/if}
			<button type="button" class={['btn', { primary: !unplaced }]} onclick={create}>Créer un lieu ici</button>
			{#if places.length}
				<select class="btn" aria-label="Placer ici un lieu existant" value="" onchange={(e) => put(e.currentTarget.value, spot!)}>
					<option value="">Placer ici un lieu existant…</option>
					{#each places as p (p.id)}<option value={p.id}>{p.name}{p.at ? ' (déjà placé)' : ''}</option>{/each}
				</select>
			{/if}
			<button type="button" class="btn quiet" onclick={() => (spot = null)}>Annuler</button>
		</div>
	{:else}
		<p class="sub">{unplaced ? `« ${unplaced.name} » n’est pas encore sur la carte : clique à sa place.` : selected ? 'Clique à côté du lieu ouvert, ou de nouveau dessus, pour le refermer.' : 'Clique sur la carte pour créer ou placer un lieu. Une épingle s’ouvre d’un clic et se déplace en la glissant.'}</p>
	{/if}
</section>

<style>
	/* Sur téléphone, la carte d'abord, ses boutons ensuite. */
	@media (max-width: 760px) {
		.head {
			display: contents;
		}
		.head .row {
			order: 1;
		}
	}
	select {
		max-width: 100%;
		min-width: 0;
	}
</style>
