import { gap, thin, type XY } from './border.ts';

/** Suivre une ligne de la carte. Coordonnées : tuiles de zoom 10 (voir `flat`). */
const EXT = 4096;
/** Les lignes d'une tuile, en unités de la tuile. */
export interface Lines {
	x: number;
	y: number;
	lines: XY[][];
}
export interface Net {
	nodes: XY[];
	next: [to: number, length: number][][];
	/** Plus il est grand, plus les tuiles sont fines. */
	f: number;
}
/** La partie du segment p-q dans la tuile, ou rien. */
function clip(p: XY, q: XY): [XY, XY] | undefined {
	let [a, b] = [0, 1];
	const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
	for (const [d, o] of [[-dx, p[0]], [dx, EXT - p[0]], [-dy, p[1]], [dy, EXT - p[1]]]) {
		if (!d) {
			if (o < 0) return;
			continue;
		}
		const r = o / d;
		if (d < 0) a = Math.max(a, r);
		else b = Math.min(b, r);
		if (a > b) return;
	}
	return [[p[0] + a * dx, p[1] + a * dy], [p[0] + b * dx, p[1] + b * dy]];
}
/** Le réseau de ces lignes : ses points, et les voisins de chacun. */
export function network(tiles: Lines[], z: number): Net {
	const f = 2 ** (z - 10);
	const nodes: XY[] = [];
	const next: Net['next'] = [];
	const known = new Map<string, number>();
	const node = (x: number, y: number) => {
		const k = `${Math.round(x * 2048 * f)},${Math.round(y * 2048 * f)}`;
		let i = known.get(k);
		if (i === undefined) {
			i = nodes.length;
			known.set(k, i);
			nodes.push([x, y]);
			next.push([]);
		}
		return i;
	};
	const link = (i: number, j: number, w: number) => {
		if (i === j) return;
		next[i].push([j, w]);
		next[j].push([i, w]);
	};
	for (const t of tiles) for (const line of t.lines) for (let i = 1; i < line.length; i++) {
		const s = clip(line[i - 1], line[i]);
		if (!s) continue;
		const [u, v] = s;
		// Le bord d'une tuile n'est pas une côte.
		if ([0, 1].some((c) => u[c] === v[c] && (u[c] <= 0 || u[c] >= EXT))) continue;
		const a = node((t.x + u[0] / EXT) / f, (t.y + u[1] / EXT) / f);
		const b = node((t.x + v[0] / EXT) / f, (t.y + v[1] / EXT) / f);
		link(a, b, gap(nodes[a], nodes[b]));
	}
	// Une ligne coupée entre deux tuiles se raccorde.
	const cell = (n: XY, dx = 0, dy = 0) => `${Math.floor(n[0] * 100 * f) + dx},${Math.floor(n[1] * 100 * f) + dy}`;
	const cells = new Map<string, number[]>();
	nodes.forEach((n, i) => {
		const k = cell(n);
		const c = cells.get(k);
		if (c) c.push(i);
		else cells.set(k, [i]);
	});
	nodes.forEach((n, i) => {
		if (next[i].length > 1) return;
		for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const j of cells.get(cell(n, dx, dy)) ?? []) {
			const d = gap(n, nodes[j]);
			if (j !== i && d < 0.008 / f) link(i, j, d * 3);
		}
	});
	return { nodes, next, f };
}
/** Le plus court chemin le long du réseau entre deux points, chacun à moins de `reach` d'une ligne. */
export function follow({ nodes, next, f }: Net, A: XY, B: XY, reach: number): XY[] | undefined {
	const near = (p: XY) => nodes.flatMap((n, i): [number, number][] => {
		const d = gap(n, p);
		return d < reach ? [[d * 3, i]] : [];
	});
	const ends = new Map(near(B).map(([d, i]) => [i, d]));
	if (!ends.size) return;
	const dist = new Float64Array(nodes.length).fill(Infinity);
	const from = new Int32Array(nodes.length).fill(-1);
	const heap: [number, number][] = [];
	const push = (e: [number, number]) => {
		let i = heap.push(e) - 1;
		while (i) {
			const u = (i - 1) >> 1;
			if (heap[u][0] <= e[0]) break;
			heap[i] = heap[u];
			i = u;
		}
		heap[i] = e;
	};
	const pop = () => {
		const top = heap[0];
		const e = heap.pop()!;
		if (!heap.length) return top;
		let i = 0;
		for (;;) {
			let c = 2 * i + 1;
			if (c >= heap.length) break;
			if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
			if (heap[c][0] >= e[0]) break;
			heap[i] = heap[c];
			i = c;
		}
		heap[i] = e;
		return top;
	};
	for (const [d, i] of near(A)) {
		dist[i] = d;
		push([d, i]);
	}
	// Un détour énorme n'est pas ce que le MJ voulait.
	let best = 8 * gap(A, B) + 0.2 / f;
	let last = -1;
	while (heap.length) {
		const [d, i] = pop();
		if (d >= best) break;
		if (d > dist[i]) continue;
		const all = d + (ends.get(i) ?? Infinity);
		if (all < best) [best, last] = [all, i];
		for (const [j, w] of next[i]) if (d + w < dist[j]) {
			dist[j] = d + w;
			from[j] = i;
			push([d + w, j]);
		}
	}
	const path: XY[] = [];
	for (let i = last; i >= 0; i = from[i]) path.push(nodes[i]);
	return path.length > 1 ? thin(path.reverse(), 0.0012 / f) : undefined;
}
