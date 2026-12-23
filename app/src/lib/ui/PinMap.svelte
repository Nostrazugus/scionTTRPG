<script lang="ts" module>
	export interface Spot {
		lat: number;
		lng: number;
	}
	export interface Pin {
		id: string;
		name: string;
		at: Spot;
		/** Couleur de l'épingle : `known`, `hidden`, ou rien. */
		look?: string;
	}
	export interface View extends Spot {
		zoom: number;
	}
</script>

<script lang="ts">
	import 'leaflet/dist/leaflet.css';
	import type { LeafletMouseEvent, Map as LeafletMap, Marker } from 'leaflet';
	import { untrack } from 'svelte';

	/** Une carte OpenStreetMap et ses épingles. */
	interface Props {
		pins: Pin[];
		label: string;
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
	let { pins, label, selected = '', start, spot = null, spotName = 'Ici', height = 'clamp(260px, 44vh, 400px)', lift = false, onpick, onmove, onspot }: Props = $props();
	/** Montpellier, comme sur l'ancien site, tant que rien n'est placé. */
	const HOME: View = { lat: 43.6109, lng: 3.8772, zoom: 11 };

	let box: HTMLElement | undefined = $state();
	let L: typeof import('leaflet') | undefined;
	let map = $state.raw<LeafletMap>();
	let failed = $state(false);

	/** Revient à la vue de départ. */
	export function home(m = map) {
		if (!m) return;
		const points = pins.map((p) => [p.at.lat, p.at.lng] as [number, number]);
		if (start) m.setView(start, start.zoom);
		else if (points.length > 1) m.fitBounds(points, { padding: [40, 40], maxZoom: 15 });
		else m.setView(points[0] ?? spot ?? HOME, points.length || spot ? 14 : HOME.zoom);
	}
	/** Ce que la carte montre maintenant. */
	export function view(): View | undefined {
		if (!map) return;
		const at = map.getCenter().wrap();
		return { lat: at.lat, lng: at.lng, zoom: map.getZoom() };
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
				made.on('click', (e: LeafletMouseEvent) => onspot?.(e.latlng.wrap()));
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

	function icon(name: string, look: string) {
		const text = document.createElement('b');
		text.textContent = name;
		return L!.divIcon({ className: `pin ${look}`, html: text, iconSize: [18, 18] });
	}
	$effect(() => {
		if (!map) return;
		const m = map;
		const marks: Marker[] = pins.map((p) => {
			const on = p.id === selected;
			const mark = L!.marker(p.at, { icon: icon(p.name, [p.look, on && 'on'].filter(Boolean).join(' ')), draggable: !!onmove, interactive: !!(onpick || onmove), title: p.name, alt: p.name, zIndexOffset: on ? 1000 : 0 });
			mark.on('click', () => onpick?.(p.id));
			mark.on('dragend', () => onmove?.(p.id, mark.getLatLng().wrap()));
			return mark.addTo(m);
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
			const zoom = Math.max(m.getZoom(), 12);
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
		background: #2f8a50;
		box-shadow: 0 1px 6px rgb(0 0 0 / 0.55);
	}
	.map :global(.pin.hidden) {
		background: #b8433f;
	}
	.map :global(.pin.known) {
		background: var(--acc);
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
		font: 600 0.8125rem/1.4 var(--body);
		white-space: nowrap;
		color: #fff;
	}
</style>
