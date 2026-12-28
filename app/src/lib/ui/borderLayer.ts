import type { LatLng, LeafletMouseEvent, Map as LeafletMap } from 'leaflet';
import type { BorderEditor } from './border.svelte.ts';
import { circle, flat, gap, outline, sideLine, type Border, type Pt } from './border.ts';

const DARK = '#14121c';
const GOLD = '#ffd98a';
/**
 * Les poignées d'une frontière en cours de tracé. À appeler dans un $effect : tout se redessine quand elle change.
 * `kept` ramène un endroit touché dans la carte.
 */
export function editLayer(L: typeof import('leaflet'), map: LeafletMap, e: BorderEditor, zoom: number, kept: (at: LatLng) => Pt): () => void {
	const all = L.layerGroup().addTo(map);
	const line = (pts: Pt[], color: string, weight: number, dash?: string) => L.polyline(pts, { pane: 'frontieres', color, weight, dashArray: dash, interactive: false }).addTo(all);
	const grip = (at: Pt, look: string, title: string, z: number, draggable = true) => L.marker(at, { icon: L.divIcon({ className: `grip ${look}`, iconSize: [40, 40] }), draggable, title, alt: title, zIndexOffset: z, bubblingMouseEvents: false }).addTo(all);
	const end = () => void all.remove();
	const still = e.busy;

	if (e.open) {
		const pts = e.open;
		if (e.hand) {
			const stop = freehand(L, map, kept, (stroke) => e.stroke(stroke));
			return () => {
				stop();
				end();
			};
		}
		if (pts.length > 1) line(pts, DARK, 4);
		pts.forEach((p, i) => {
			const close = i === 0 && pts.length > 2;
			grip(p, close ? 'sel' : '', close ? 'Refermer la frontière' : `Point ${i + 1}`, close ? 900 : 500, false).on('click', () => close && e.close());
		});
		return end;
	}
	const b = e.b;
	if (!b) return end;
	/** Le tracé tel qu'il sera, pendant qu'on glisse. */
	const ghost = (x: Border) => {
		live.setLatLngs([...outline(x), outline(x)[0]]);
	};
	const live = line([], DARK, 2.5, '5 6');
	const rest: L.Layer[] = [];
	if (b.round) {
		const { c, r } = b.round;
		const plan = e.plan;
		ghost(b);
		const [edge] = circle(b.round, 1);
		const centre = grip(c, '', 'Déplacer la zone', 1200, !still);
		const rim = grip(edge, '', 'Changer la taille de la zone', 1300, !still);
		const moved = () => ({ c: kept(centre.getLatLng()), r });
		const sized = () => ({ c, r: Math.max(1e-4, gap(flat(kept(rim.getLatLng()), plan), flat(c, plan))) });
		centre.on('drag', () => {
			ghost({ ...b, round: moved() });
			rim.setLatLng(circle(moved(), 1)[0]);
		}).on('dragend', () => e.reround(moved()));
		rim.on('drag', () => ghost({ ...b, round: sized() })).on('dragend', () => e.reround(sized()));
		return end;
	}
	const n = b.pts.length;
	/** Glisser un point ne redessine que ses deux côtés, droits en attendant. */
	const during = (pts: Pt[], sides: Border['sides'], i: number) => {
		rest.forEach((x) => x.remove());
		const bare = { k: '' as const, path: [] };
		ghost({ ...b, pts, sides: sides.map((s, j) => (j === i || j === (i + pts.length - 1) % pts.length ? bare : s)) });
	};
	b.sides.forEach((_, i) => {
		const pts = sideLine(b, i);
		const on = i === e.side;
		if (on) rest.push(line(pts, DARK, 9));
		rest.push(on ? line(pts, GOLD, 5) : line(pts, DARK, 2, '5 6'));
		if (!e.simple) rest.push(L.polyline(pts, { pane: 'frontieres', weight: 28, opacity: 0, bubblingMouseEvents: false }).on('click', () => void e.pickSide(i)).addTo(all));
		// De loin, seuls les longs côtés ont leur petit rond.
		const at = pts.length > 2 ? pts[pts.length >> 1] : L.latLngBounds([pts[0], pts[1]]).getCenter();
		const [p, q] = [map.project(pts[0], zoom), map.project(pts.at(-1)!, zoom)];
		if (p.distanceTo(q) < 56) return;
		const half: Pt = Array.isArray(at) ? at : [at.lat, at.lng];
		const g = grip(half, 'half', 'Glisser pour ajouter un point', 300, !still);
		g.on('click', () => void e.pickSide(i));
		g.on('drag', () => during(b.pts.toSpliced(i + 1, 0, kept(g.getLatLng())), b.sides.toSpliced(i, 1, b.sides[i], b.sides[i]), i + 1));
		g.on('dragend', () => void e.insert(i, kept(g.getLatLng())));
	});
	b.pts.forEach((p, i) => {
		const g = grip(p, i === e.point ? 'sel' : '', `Point ${i + 1} sur ${n}`, i === e.point ? 800 : 500, !still);
		g.on('click', () => e.pickPoint(i));
		g.on('drag', () => during(b.pts.with(i, kept(g.getLatLng())), b.sides, i));
		g.on('dragend', () => void e.move(i, kept(g.getLatLng())));
	});
	return end;
}

/** Un trait dessiné d'un geste, au doigt, au stylet ou à la souris. La carte ne bouge pas pendant ce temps. */
function freehand(L: typeof import('leaflet'), map: LeafletMap, kept: (at: LatLng) => Pt, ondone: (line: Pt[]) => void): () => void {
	const box = map.getContainer();
	const touch = box.style.touchAction;
	box.style.touchAction = 'none';
	map.dragging.disable();
	map.touchZoom.disable();
	map.doubleClickZoom.disable();
	let pts: Pt[] | undefined;
	let id = -1;
	const ink = L.polyline([], { pane: 'frontieres', color: DARK, weight: 4, interactive: false }).addTo(map);
	const at = (e: PointerEvent) => kept(map.mouseEventToLatLng(e as unknown as LeafletMouseEvent['originalEvent']));
	const down = (e: PointerEvent) => {
		if (pts || e.button || (e.target as Element).closest('.leaflet-control')) return;
		id = e.pointerId;
		pts = [at(e)];
		box.setPointerCapture(id);
	};
	const move = (e: PointerEvent) => {
		if (!pts || e.pointerId !== id) return;
		pts.push(at(e));
		ink.setLatLngs(pts);
	};
	const up = (e: PointerEvent) => {
		if (!pts || e.pointerId !== id) return;
		const line = pts;
		pts = undefined;
		ink.setLatLngs([]);
		// Le clic qui suit le geste ne doit rien trouver à lâcher.
		if (e.type === 'pointerup') setTimeout(() => ondone(line));
	};
	box.addEventListener('pointerdown', down);
	box.addEventListener('pointermove', move);
	box.addEventListener('pointerup', up);
	box.addEventListener('pointercancel', up);
	return () => {
		box.removeEventListener('pointerdown', down);
		box.removeEventListener('pointermove', move);
		box.removeEventListener('pointerup', up);
		box.removeEventListener('pointercancel', up);
		box.style.touchAction = touch;
		ink.remove();
		map.dragging.enable();
		map.touchZoom.enable();
		map.doubleClickZoom.enable();
	};
}
