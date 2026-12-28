<script lang="ts" module>
	export interface Spot {
		lat: number;
		lng: number;
	}
	export interface Pin {
		id: string;
		name: string;
		at: Spot;
		/** Couleur de l'épingle ; sinon, celle du thème. */
		color?: string;
		/** Anneau noir : le lieu en contient d'autres. */
		ring?: boolean;
		/** Œil barré devant le nom : inconnu des PJ. */
		secret?: boolean;
		/** Ce que disent la couleur et les signes, pour le survol et les lecteurs d'écran. */
		hint?: string;
		/** L'épingle derrière laquelle celle-ci se range quand la carte est vue de loin. */
		parent?: string;
	}
	export interface View extends Spot {
		zoom: number;
	}
</script>

<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import type { Layer, LeafletMouseEvent, Map as LeafletMap, Marker } from 'leaflet';
	import { untrack } from 'svelte';
	import { imageBounds, insideImage, IMAGE_REACH, PLAIN_MAP, restyle, sameMap, shownImage, wrapped, type GlStyle, type MapImage, type MapStyle } from './mapStyle.ts';
	import { pictures } from './pictures.svelte.ts';

	/** Une carte OpenStreetMap, ou l'image du MJ, et ses épingles. */
	interface Props {
		pins: Pin[];
		label: string;
		/** Style choisi par le MJ ; rien tant qu'il se lit. */
		look: MapStyle | undefined;
		selected?: string;
		/** Vue de départ ; sinon, toutes les épingles. */
		start?: View;
		/** Endroit cliqué. */
		spot?: Spot | null;
		spotName?: string;
		height?: string;
		/** L'épingle choisie se place en haut de la carte, au-dessus d'un volet. */
		lift?: boolean;
		onpick?: (id: string) => void;
		onmove?: (id: string, at: Spot) => void;
		onspot?: (at: Spot) => void;
	}
	let { pins, label, look, selected = '', start, spot = null, spotName = 'Ici', height = 'clamp(260px, 44vh, 400px)', lift = false, onpick, onmove, onspot }: Props = $props();
	/** Montpellier, comme sur l'ancien site, tant que rien n'est placé. */
	const HOME: View = { lat: 43.6109, lng: 3.8772, zoom: 11 };

	let box: HTMLElement | undefined = $state();
	let L: typeof import('leaflet') | undefined;
	let map = $state.raw<LeafletMap>();
	let failed = $state(false);
	let zoom = $state(0);
	/** Plus près que cela, en pixels, un lieu se range derrière celui qui le contient. */
	const NEAR = 48;
	/** De si près, plus rien ne se range : deux lieux au même endroit restent atteignables. */
	const CLOSE = 16;
	const CLOSE_IMAGE = 7;
	/** L'image et sa taille : la carte se refait quand elles changent. */
	const imageKey = $derived(look && JSON.stringify(shownImage(look) ?? null));
	const image = $derived(imageKey ? (JSON.parse(imageKey) as MapImage | null) : null);
	/** Une place que cette carte peut montrer. */
	const kept = (at: Spot): Spot => (image ? insideImage(at, image) : wrapped(at));

	/** Revient à la vue de départ. */
	export function home(m = map) {
		if (!m) return;
		const points = pins.map((p) => [p.at.lat, p.at.lng] as [number, number]);
		if (start) m.setView(start, start.zoom);
		else if (image) m.fitBounds(imageBounds(image));
		else if (points.length > 1) m.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
		else m.setView(points[0] ?? spot ?? HOME, points.length || spot ? 14 : HOME.zoom);
	}
	/** Ce que la carte montre maintenant. */
	export function view(): View | undefined {
		if (!map) return;
		const at = kept(map.getCenter());
		return { lat: at.lat, lng: at.lng, zoom: map.getZoom() };
	}

	$effect(() => {
		if (!box || !imageKey) return;
		const el = box;
		const plan = image;
		let made: LeafletMap | undefined;
		let gone = false;
		const sizes = new ResizeObserver(() => made?.invalidateSize());
		import('leaflet').then(
			(lib) => {
				if (gone) return;
				L = lib.default ?? lib;
				made = plan ? L.map(el, { crs: L.CRS.Simple, minZoom: 1, maxZoom: 8, zoomSnap: 0.25, maxBounds: IMAGE_REACH }) : L.map(el, { maxZoom: 19 });
				home(made);
				made.on('click', (e: LeafletMouseEvent) => {
					if (!plan || L!.latLngBounds(imageBounds(plan)).contains(e.latlng)) onspot?.(kept(e.latlng));
				});
				sizes.observe(el);
				const seen = made;
				zoom = seen.getZoom();
				seen.on('zoomend', () => (zoom = seen.getZoom()));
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

	const link = (href: string, name: string) => `<a href="${href}" target="_blank" rel="noopener">${name}</a>`;
	const OSM = `© ${link('https://www.openstreetmap.org/copyright', 'OpenStreetMap')}`;
	/** Le fond retouché, dessiné par MapLibre à partir des données libres d'OpenFreeMap. */
	async function redrawn(style: MapStyle, onbroken: () => void): Promise<Layer> {
		const [{ loadMaplibre }, { maplibreGL }, res] = await Promise.all([import('./maplibre.ts'), import('@maplibre/maplibre-gl-leaflet'), fetch('https://tiles.openfreemap.org/styles/liberty', { signal: AbortSignal.timeout(10_000) })]);
		if (!res.ok) throw new Error(String(res.status));
		const [base] = await Promise.all([res.json() as Promise<GlStyle>, loadMaplibre()]);
		const layer = maplibreGL({ style: restyle(base, style) as never, attributionControl: { customAttribution: `${link('https://openfreemap.org', 'OpenFreeMap')} © ${link('https://www.openmaptiles.org/', 'OpenMapTiles')} ${OSM}` } });
		layer.on('add', () => {
			const gl = layer.getMaplibreMap();
			// Une pièce manquante en cours de route ne change rien ; la carte qui n'arrive jamais, si.
			let ready = false;
			gl.on('sourcedata', (e) => (ready ||= !!e.tile));
			gl.on('error', () => ready || onbroken());
		});
		return layer;
	}
	const wanted = $derived(look && JSON.stringify(look));
	$effect(() => {
		if (!map || !wanted || image) return;
		const m = map;
		const style = JSON.parse(wanted) as MapStyle;
		let on: Layer | undefined;
		let gone = false;
		const show = (layer: Layer) => {
			if (gone) return;
			on?.remove();
			on = layer.addTo(m);
		};
		const plainMap = () => show(L!.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM }));
		if (sameMap(style, PLAIN_MAP)) plainMap();
		// Sans OpenFreeMap ou sans WebGL : la carte actuelle.
		else redrawn(style, () => setTimeout(plainMap)).then(show).catch(plainMap);
		return () => {
			gone = true;
			on?.remove();
		};
	});

	const url = $derived(image ? pictures.url(image.path) : undefined);
	let broken = $state(false);
	$effect(() => {
		if (image) pictures.want(image.path);
	});
	$effect(() => {
		broken = false;
		if (!map || !image || !url) return;
		const on = L!.imageOverlay(url, imageBounds(image)).on('error', () => (broken = true)).addTo(map);
		return () => on.remove();
	});

	/** Épingles rangées derrière une autre, et combien chacune en cache. */
	const folded = $derived.by(() => {
		const behind = new Map<string, string>();
		const count = new Map<string, number>();
		if (!map || zoom >= (image ? CLOSE_IMAGE : CLOSE)) return { behind, count };
		const all = new Map(pins.map((p) => [p.id, p]));
		for (const p of pins) {
			const up = all.get(p.parent ?? '');
			if (up && p.id !== selected && map.project(p.at, zoom).distanceTo(map.project(up.at, zoom)) < NEAR) behind.set(p.id, up.id);
		}
		for (const id of [...behind.keys()]) {
			// Jusqu'à une épingle visible. Deux lieux qui se contiennent l'un l'autre : le premier reste montré.
			const seen = new Set([id]);
			let top = behind.get(id);
			while (top && behind.has(top) && !seen.has(top)) {
				seen.add(top);
				top = behind.get(top);
			}
			if (!top || seen.has(top)) behind.delete(id);
			else count.set(top, (count.get(top) ?? 0) + 1);
		}
		return { behind, count };
	});

	const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM4 21 20 3"/><circle cx="12" cy="12" r="3"/></svg>';
	function icon(name: string, look: string, more: { secret?: boolean; count?: number } = {}) {
		const text = document.createElement('b');
		if (more.secret) text.innerHTML = EYE;
		text.append(name);
		if (more.count) {
			const n = document.createElement('i');
			n.textContent = `+${more.count}`;
			text.append(n);
		}
		return L!.divIcon({ className: `pin ${look}`, html: text, iconSize: [20, 20] });
	}
	$effect(() => {
		if (!map) return;
		const m = map;
		const { behind, count } = folded;
		const marks: Marker[] = pins.filter((p) => !behind.has(p.id)).map((p) => {
			const on = p.id === selected;
			const more = count.get(p.id) ?? 0;
			const title = [p.name, p.hint, more && `${more} ${more > 1 ? 'lieux rangés' : 'lieu rangé'} derrière, zoome pour ${more > 1 ? 'les' : 'le'} voir`].filter(Boolean).join(', ');
			const mark = L!.marker(p.at, { icon: icon(p.name, [p.ring && 'ring', on && 'on'].filter(Boolean).join(' '), { secret: p.secret, count: more }), draggable: !!onmove, interactive: !!(onpick || onmove), title, alt: title, zIndexOffset: on ? 1000 : 0 });
			mark.on('click', () => onpick?.(p.id));
			mark.on('dragend', () => onmove?.(p.id, kept(mark.getLatLng())));
			mark.addTo(m);
			if (p.color) mark.getElement()?.style.setProperty('--pin', p.color);
			return mark;
		});
		return () => marks.forEach((x) => x.remove());
	});
	$effect(() => {
		if (!map || !spot) return;
		const mark = L!.marker(spot, { icon: icon(spotName, 'new'), interactive: false }).addTo(map);
		return () => mark.remove();
	});
	// Le lieu choisi ailleurs vient dans la vue.
	$effect(() => {
		const id = selected;
		const m = map;
		const up = lift;
		if (!m) return;
		untrack(() => {
			const at = pins.find((p) => p.id === id)?.at;
			if (!at) return;
			const zoom = image ? m.getZoom() : Math.max(m.getZoom(), 12);
			if (up) {
				const size = m.getSize();
				m.setView(m.unproject(m.project(at, zoom).add([0, size.y * 0.32]), zoom), zoom);
			} else if (!m.getBounds().contains(at)) m.setView(at, zoom);
		});
	});
</script>

{#if failed}
	<p class="sub" role="alert">La carte ne se charge pas. La liste des lieux reste utilisable.</p>
{:else}
	<div class="map" style:height bind:this={box} role="application" aria-label={label}></div>
	{#if image && (broken || url === '')}<p class="sub" role="alert">L’image de cette carte ne se charge pas. Les épingles restent à leur place.</p>{/if}
{/if}

<style>
	.map {
		/* Les calques de Leaflet restent sous les fenêtres flottantes. */
		isolation: isolate;
		border-radius: 14px;
		background: var(--chip);
		font: 0.75rem/1.5 var(--body);
	}
	.map :global(.pin) {
		border: 3px solid #fff;
		border-radius: 50%;
		background: var(--pin, var(--acc));
		box-shadow: 0 1px 6px rgb(0 0 0 / 0.55);
	}
	.map :global(.pin.ring) {
		border-color: #14121c;
		box-shadow: 0 0 0 1.5px #fff, 0 1px 6px 1px rgb(0 0 0 / 0.55);
	}
	.map :global(.pin.on),
	.map :global(.pin.new) {
		outline: 3px solid #b3801f;
		outline-offset: 1.5px;
	}
	.map :global(.pin b) {
		position: absolute;
		left: 50%;
		top: 20px;
		display: flex;
		align-items: center;
		gap: 5px;
		translate: -50% 0;
		padding: 2px 8px;
		border-radius: 999px;
		background: rgb(20 18 28 / 0.88);
		font: 600 0.8125rem/1.4 var(--body);
		white-space: nowrap;
		color: #fff;
	}
	.map :global(.pin svg) {
		width: 14px;
		height: 14px;
		fill: none;
		stroke: currentColor;
		stroke-width: 2.4;
		stroke-linecap: round;
	}
	.map :global(.pin i) {
		font-style: normal;
		color: #f0cf86;
	}
</style>
