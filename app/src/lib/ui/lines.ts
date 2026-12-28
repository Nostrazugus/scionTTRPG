import type { VectorTile } from '@mapbox/vector-tile';
import { flat, type Kind, type Pt, type XY } from './border.ts';
import { follow, network, type Lines, type Net } from './follow.ts';
import { roadClasses } from './mapStyle.ts';

/** Les côtes, rivières, limites et routes d'OpenFreeMap : les données que dessine déjà la carte. */
type Sort = Exclude<Kind, ''>;
const LAYER: Record<Sort, string> = { water: 'water', river: 'waterway', limit: 'boundary', road: 'transportation' };
function wanted(k: Sort, p: Record<string, unknown>, roads: string[]) {
	if (k === 'water') return p.brunnel !== 'tunnel';
	if (k === 'river') return p.class === 'river' && p.brunnel !== 'tunnel';
	if (k === 'limit') return Number(p.admin_level) <= 6 && Number(p.maritime ?? 0) !== 1;
	return roads.includes(String(p.class)) && Number(p.ramp ?? 0) !== 1;
}

let address: Promise<string> | undefined;
const template = () =>
	(address ??= fetch('https://tiles.openfreemap.org/planet', { signal: AbortSignal.timeout(10_000) })
		.then(async (r) => {
			if (!r.ok) throw new Error(String(r.status));
			return ((await r.json()) as { tiles: string[] }).tiles[0];
		})
		.catch((e) => {
			address = undefined;
			throw e;
		}));
const tiles = new Map<string, Promise<VectorTile | null>>();
function tile(z: number, x: number, y: number): Promise<VectorTile | null> {
	const key = `${z}/${x}/${y}`;
	let t = tiles.get(key);
	if (!t) {
		t = (async () => {
			const [url, { VectorTile }, { PbfReader }] = await Promise.all([template(), import('@mapbox/vector-tile'), import('pbf')]);
			const res = await fetch(url.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), { signal: AbortSignal.timeout(20_000) });
			// Rien à cet endroit : en pleine mer, par exemple.
			if (res.status === 204 || res.status === 404) return null;
			if (!res.ok) throw new Error(String(res.status));
			const data = await res.arrayBuffer();
			return data.byteLength ? new VectorTile(new PbfReader(new Uint8Array(data))) : null;
		})();
		t.catch(() => tiles.delete(key));
		if (tiles.size > 150) tiles.clear();
		tiles.set(key, t);
	}
	return t;
}
function linesOf(t: VectorTile | null, x: number, y: number, k: Sort, roads: string[]): Lines {
	const layer = t?.layers[LAYER[k]];
	const lines: XY[][] = [];
	for (let i = 0; layer && i < layer.length; i++) {
		const f = layer.feature(i);
		if (!wanted(k, f.properties, roads)) continue;
		const size = 4096 / f.extent;
		for (const line of f.loadGeometry()) lines.push(line.map((p) => [p.x * size, p.y * size]));
	}
	return { x, y, lines };
}

/** Au plus tant de tuiles pour un côté : de loin, le tracé est plus grossier, comme la carte. */
const MOST = 20;
/** Les tuiles autour d'un côté, au zoom le plus fin qui en demande peu. */
function around(A: XY, B: XY, zoom: number) {
	const margin = Math.max(0.35 * Math.hypot(A[0] - B[0], A[1] - B[1]), 40 / (256 * 2 ** (zoom - 10)));
	for (let z = Math.max(4, Math.min(14, Math.round(zoom) + 1)); ; z--) {
		const f = 2 ** (z - 10);
		const edge = 2 ** z - 1;
		const range = (c: 0 | 1) => [Math.max(0, Math.floor((Math.min(A[c], B[c]) - margin) * f)), Math.min(edge, Math.floor((Math.max(A[c], B[c]) + margin) * f))];
		const [[x0, x1], [y0, y1]] = [range(0), range(1)];
		if ((x1 - x0 + 1) * (y1 - y0 + 1) <= MOST || z <= 3) return { z, x0, x1, y0, y1 };
	}
}
let nets = new Map<string, Net>();
/** Une ligne de cette sorte qui passe à moins de `px` pixels des deux points, ou rien. */
export async function lineBetween(a: Pt, b: Pt, k: Sort, zoom: number, roads: number, px = 60): Promise<XY[] | undefined> {
	const [A, B] = [flat(a, false), flat(b, false)];
	const { z, x0, x1, y0, y1 } = around(A, B, zoom);
	const key = `${k}${k === 'road' ? roads : ''}:${z}:${x0}:${x1}:${y0}:${y1}`;
	let net = nets.get(key);
	if (!net) {
		const all: Promise<Lines>[] = [];
		for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) all.push(tile(z, x, y).then((t) => linesOf(t, x, y, k, roadClasses(roads))));
		net = network(await Promise.all(all), z);
		if (nets.size > 12) nets = new Map();
		nets.set(key, net);
	}
	return follow(net, A, B, Math.min(4, px / (256 * 2 ** (zoom - 10))));
}
