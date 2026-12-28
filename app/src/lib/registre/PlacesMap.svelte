<script lang="ts">
	import PinMap, { type Pin, type Spot } from '#lib/ui/PinMap.svelte';
	import PlaceLegend from '#lib/ui/PlaceLegend.svelte';
	import { placeColor, placeType } from '#lib/ui/places.ts';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import type { Campaign } from './campaign.svelte.ts';
	import MapStyleForm from './MapStyleForm.svelte';
	import { above } from './registre.ts';

	/** Une épingle par lieu. Un clic sur la carte propose d'y créer ou d'y placer un lieu. */
	let { c, selected, onhide }: { c: Campaign; selected: string; onhide?: () => void } = $props();

	const parents = $derived(new Set(c.data.lieux.map((l) => l.dans).filter(Boolean)));
	const places = $derived(c.data.lieux.map((l) => ({ id: l.id, name: l.nom.trim() || 'Sans nom', hidden: l.cache, type: placeType(l.type), full: parents.has(l.id), at: c.placeOf(l) })).sort((a, b) => a.name.localeCompare(b.name, 'fr')));
	/** Le lieu ouvert, s'il attend encore sa place. */
	const unplaced = $derived(places.find((p) => p.id === selected && !p.at));
	const placed = $derived(places.filter((p) => p.at));
	/** Types masqués depuis la légende ; le lieu ouvert reste toujours visible. */
	let off = $state<string[]>([]);
	const pins: Pin[] = $derived.by(() => {
		const shown = placed.filter((p) => !off.includes(p.type) || p.id === selected);
		const ids = new Set(shown.map((p) => p.id));
		return shown.map((p) => ({
			id: p.id, name: p.name, at: p.at!, color: placeColor(p.type), ring: p.full, secret: p.hidden,
			hint: [p.type, p.full && 'contient d’autres lieux', p.hidden && 'inconnu des PJ'].filter(Boolean).join(', '),
			parent: above(c.data.lieux, p.id).findLast((x) => ids.has(x.id))?.id
		}));
	});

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
	async function movePins() {
		moving = true;
		error = '';
		await c.movePins().then(() => say('Places mises à jour dans le Journal.'), (e: Error) => (error = `Places non mises à jour : ${e.message}.`));
		moving = false;
	}
</script>

<section class="card">
	<div class="head">
		<h2>Carte</h2>
		<div class="row">
			<button type="button" class="btn quiet" onclick={() => map?.home()}>Recentrer</button>
			{#if !c.archived}<button type="button" class="btn quiet" onclick={keepView}>{kept ? 'Vue gardée ✓' : 'Garder cette vue au départ'}</button>{/if}
			{#if onhide}<button type="button" class="btn quiet" onclick={onhide}>Masquer la carte</button>{/if}
		</div>
	</div>
	<PinMap bind:this={map} look={c.mapStyle} label="Carte des lieux" {pins} {selected} {spot} start={(c.onImage ? c.v2.cartePlan : c.v2.carte) ?? undefined} onpick={(id) => c.go('lieux', id)} onmove={c.archived ? undefined : put} onspot={c.archived ? undefined : (at) => (spot = at)} />
	<PlaceLegend types={placed.map((p) => p.type)} bind:off rings={placed.some((p) => p.full)} secrets={placed.some((p) => p.hidden)} />
	{#if !c.archived && (c.outdated.length || moving)}
		<div class="row">
			<p class="sub">{c.outdated.length > 1 ? `${c.outdated.length} lieux révélés n’ont pas` : 'Un lieu révélé n’a pas'} cette place dans le Journal.</p>
			<button type="button" class="btn" disabled={moving} onclick={movePins}>{moving ? 'Un instant…' : 'Montrer ces places aux joueurs'}</button>
		</div>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	{#if !c.archived}<MapStyleForm {c} />{/if}
	{#if c.archived}
		<p class="sub">Une épingle s’ouvre d’un clic.</p>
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
		<p class="sub">{unplaced ? `« ${unplaced.name} » n’est pas encore sur la carte : clique à sa place.` : 'Clique sur la carte pour créer ou placer un lieu. Une épingle s’ouvre d’un clic et se déplace en la glissant.'}</p>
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
