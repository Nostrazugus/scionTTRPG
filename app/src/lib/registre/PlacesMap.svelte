<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import type { LeafletMouseEvent, Map as LeafletMap, Marker } from 'leaflet';
	import { untrack } from 'svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { place } from './registre.ts';

	/** Une épingle par lieu. Un clic sur la carte propose d'y créer ou d'y placer un lieu. */
	let { c, selected, onhide }: { c: Campaign; selected: string; onhide: () => void } = $props();
	/** Montpellier, comme sur l'ancien site, tant que rien n'est placé. */
	const HOME = { lat: 43.6109, lng: 3.8772, zoom: 11 };

	const places = $derived(c.data.lieux.map((l) => ({ id: l.id, name: l.nom.trim() || 'Sans nom', hidden: l.cache, at: place(l) })).sort((a, b) => a.name.localeCompare(b.name, 'fr')));
	const placed = $derived(places.filter((p) => p.at));

	let box: HTMLElement | undefined = $state();
	let L: typeof import('leaflet') | undefined;
	let map = $state.raw<LeafletMap>();
	let failed = $state(false);
	/** Endroit cliqué, en attente d'un lieu. */
	let spot = $state.raw<{ lat: number; lng: number } | null>(null);
	let kept = $state(false);

	const round = (v: number) => v.toFixed(6);
	function home(m: LeafletMap) {
		const start = c.v2.carte;
		const points = placed.map((p) => [p.at!.lat, p.at!.lng] as [number, number]);
		if (start) m.setView(start, start.zoom);
		else if (points.length > 1) m.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
		else m.setView(points[0] ?? HOME, points.length ? 14 : HOME.zoom);
	}

	$effect(() => {
		if (!box) return;
		const el = box;
		let made: LeafletMap | undefined;
		let gone = false;
		const sizes = new ResizeObserver(() => made?.invalidateSize());
		import('leaflet').then(
			(lib) => {
				if (gone) return;
				L = lib.default ?? lib;
				made = L.map(el);
				L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' }).addTo(made);
				home(made);
				made.on('click', (e: LeafletMouseEvent) => (spot = e.latlng.wrap()));
				sizes.observe(el);
				map = made;
			},
			() => (failed = true)
		);
		return () => {
			gone = true;
			sizes.disconnect();
			made?.remove();
			map = undefined;
		};
	});

	function pin(name: string, look: string) {
		const label = document.createElement('b');
		label.textContent = name;
		return L!.divIcon({ className: `pin ${look}`, html: label, iconSize: [18, 18] });
	}
	$effect(() => {
		if (!map) return;
		const m = map;
		const marks: Marker[] = placed.map((p) => {
			const mark = L!.marker(p.at!, { icon: pin(p.name, [p.hidden && 'hidden', p.id === selected && 'on'].filter(Boolean).join(' ')), draggable: true, title: p.name, alt: p.name, zIndexOffset: p.id === selected ? 1000 : 0 });
			mark.on('click', () => c.go('lieux', p.id));
			mark.on('dragend', () => put(p.id, mark.getLatLng().wrap()));
			return mark.addTo(m);
		});
		return () => marks.forEach((x) => x.remove());
	});
	$effect(() => {
		if (!map || !spot) return;
		const mark = L!.marker(spot, { icon: pin('Ici', 'new'), interactive: false }).addTo(map);
		return () => mark.remove();
	});
	// Le lieu ouvert depuis la liste vient dans la vue.
	$effect(() => {
		const id = selected;
		const m = map;
		if (!m) return;
		untrack(() => {
			const at = placed.find((p) => p.id === id)?.at;
			if (at && !m.getBounds().contains(at)) m.setView(at, Math.max(m.getZoom(), 12));
		});
	});

	function put(id: string, at: { lat: number; lng: number }) {
		const l = c.get('lieux', id);
		if (l) Object.assign(l, { lat: round(at.lat), lng: round(at.lng) });
	}
	function create() {
		const at = spot!;
		spot = null;
		c.add('lieux', { lat: round(at.lat), lng: round(at.lng) });
	}
	function keepView() {
		const at = map!.getCenter().wrap();
		c.v2.carte = { lat: Number(round(at.lat)), lng: Number(round(at.lng)), zoom: map!.getZoom() };
		kept = true;
		setTimeout(() => (kept = false), 2500);
	}
</script>

<section class="card">
	<div class="head">
		<h2>Carte</h2>
		<div class="row">
			{#if map}
				<button type="button" class="btn quiet" onclick={() => home(map!)}>Recentrer</button>
				<button type="button" class="btn quiet" onclick={keepView}>{kept ? 'Vue gardée ✓' : 'Garder cette vue au départ'}</button>
			{/if}
			<button type="button" class="btn quiet" onclick={onhide}>Masquer la carte</button>
		</div>
	</div>
	{#if failed}
		<p class="sub" role="alert">La carte ne se charge pas. La liste des lieux reste utilisable.</p>
	{:else}
		<div class="map" bind:this={box} role="application" aria-label="Carte des lieux"></div>
		{#if spot}
			<div class="row" role="status">
				<button type="button" class="btn primary" onclick={create}>Créer un lieu ici</button>
				{#if places.length}
					<select class="btn" aria-label="Placer ici un lieu existant" value="" onchange={(e) => { put(e.currentTarget.value, spot!); spot = null; }}>
						<option value="">Placer ici un lieu existant…</option>
						{#each places as p (p.id)}<option value={p.id}>{p.name}{p.at ? ' (déjà placé)' : ''}</option>{/each}
					</select>
				{/if}
				<button type="button" class="btn quiet" onclick={() => (spot = null)}>Annuler</button>
			</div>
		{:else}
			<p class="sub">Clique sur la carte pour créer ou placer un lieu. Une épingle s’ouvre d’un clic et se déplace en la glissant.</p>
		{/if}
	{/if}
</section>

<style>
	.map {
		/* Les calques de Leaflet restent sous les fenêtres flottantes. */
		isolation: isolate;
		height: clamp(260px, 44vh, 400px);
		border-radius: 14px;
		background: var(--chip);
		font: 12px/1.5 var(--body);
	}
	select {
		max-width: 100%;
		min-width: 0;
	}
	.map :global(.pin) {
		border: 3px solid #fff;
		border-radius: 50%;
		background: #2f8a50;
		box-shadow: 0 1px 6px rgb(0 0 0 / 0.55);
	}
	.map :global(.pin.hidden) {
		background: #b8433f;
	}
	.map :global(.pin.on),
	.map :global(.pin.new) {
		outline: 3px solid #b3801f;
	}
	.map :global(.pin b) {
		position: absolute;
		left: 50%;
		top: 18px;
		translate: -50% 0;
		padding: 2px 8px;
		border-radius: 999px;
		background: rgb(20 18 28 / 0.88);
		font: 600 13px/1.4 var(--body);
		white-space: nowrap;
		color: #fff;
	}
</style>
