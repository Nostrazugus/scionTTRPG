import ClipperLib from 'clipper-lib';

/** Une place sur la carte : latitude, longitude. */
export type Pt = [lat: number, lng: number];
/** Le même endroit à plat : x vers l'est, y vers le sud. */
export type XY = [x: number, y: number];
/** Ce que suit un côté ; rien pour une ligne droite. */
export type Kind = '' | 'water' | 'river' | 'limit' | 'road';
export type Trait = 'plein' | 'pointille' | 'flou';
export const TRAITS: { id: Trait; label: string }[] = [{ id: 'plein', label: 'Plein' }, { id: 'pointille', label: 'Pointillé' }, { id: 'flou', label: 'Flou' }];
export interface Side {
	k: Kind;
	/** La ligne suivie, d'un bout à l'autre. */
	path: Pt[];
}
/** La frontière d'un lieu, sur l'une des deux cartes. */
export interface Border {
	pts: Pt[];
	/** Le côté qui part de chaque point. */
	sides: Side[];
	/** Une zone ronde : son centre et son rayon, à plat. Elle n'a alors ni points ni côtés. */
	round?: { c: Pt; r: number };
	trait: Trait;
	/** Date du premier tracé : le plus ancien garde les parties communes. */
	n: number;
	/** Lieux plus récents à qui celui-ci laisse pourtant la partie commune. */
	cede: string[];
}

/* ---------- À plat ---------- */
const WORLD = 1024;
const onPlan = ([, lng]: Pt) => lng > 180;
/** Monde : tuiles de zoom 10. Image du MJ : ses propres unités. */
export function flat([lat, lng]: Pt, plan: boolean): XY {
	if (plan) return [lng, -lat];
	const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
	return [((lng + 180) / 360) * WORLD, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD];
}
export const unflat = ([x, y]: XY, plan: boolean): Pt => (plan ? [-y, x] : [(Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / WORLD))) * 180) / Math.PI, (x / WORLD) * 360 - 180]);
export const gap = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** Le même tracé avec moins de points : aucun ne s'écarte de plus de `e`. */
export function thin(p: XY[], e: number): XY[] {
	const keep = new Uint8Array(p.length);
	const todo: [number, number][] = [[0, p.length - 1]];
	keep[0] = keep[p.length - 1] = 1;
	for (let job = todo.pop(); job; job = todo.pop()) {
		const [i, j] = job;
		const [a, b] = [p[i], p[j]];
		const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
		const long = Math.hypot(dx, dy);
		let far = e;
		let at = -1;
		for (let k = i + 1; k < j; k++) {
			const d = long ? Math.abs(dx * (a[1] - p[k][1]) - (a[0] - p[k][0]) * dy) / long : gap(p[k], a);
			if (d > far) [far, at] = [d, k];
		}
		if (at < 0) continue;
		keep[at] = 1;
		todo.push([i, at], [at, j]);
	}
	return p.filter((_, i) => keep[i]);
}

/* ---------- Rangée en un seul texte ---------- */
/** Un tracé en quelques caractères par point (« encoded polyline »), au mètre près. */
export function pack(line: Pt[]): string {
	let out = '';
	let [y, x] = [0, 0];
	const put = (d: number) => {
		let v = d < 0 ? ~(d << 1) : d << 1;
		for (; v >= 32; v >>>= 5) out += String.fromCharCode((32 | (v & 31)) + 63);
		out += String.fromCharCode(v + 63);
	};
	for (const [lat, lng] of line) {
		const [ny, nx] = [Math.round(lat * 1e5), Math.round(lng * 1e5)];
		put(ny - y);
		put(nx - x);
		[y, x] = [ny, nx];
	}
	return out;
}
export function unpack(text: string): Pt[] {
	const line: Pt[] = [];
	let i = 0;
	const take = () => {
		let v = 0;
		for (let shift = 0; i < text.length; shift += 5) {
			const c = text.charCodeAt(i++) - 63;
			v |= (c & 31) << shift;
			if (c < 32) break;
		}
		return v & 1 ? ~(v >>> 1) : v >>> 1;
	};
	let [y, x] = [0, 0];
	while (i < text.length) {
		y += take();
		x += take();
		line.push([y / 1e5, x / 1e5]);
	}
	return line;
}
const sane = ([lat, lng]: Pt) => Math.abs(lat) <= 90 && Math.abs(lng) <= 360;
export function writeBorder(b: Border): string {
	return JSON.stringify({ ...(b.round ? { c: pack([b.round.c]), r: Number(b.round.r.toFixed(5)) } : { p: pack(b.pts), ...(b.sides.some((s) => s.k) && { s: b.sides.map((s) => (s.k ? [s.k, pack(s.path)] : 0)) }) }), t: b.trait, n: b.n, ...(b.cede.length && { x: b.cede }) });
}
/** Rien si le texte n'est pas une frontière : il peut venir d'un joueur. */
export function readBorder(text: unknown): Border | null {
	if (typeof text !== 'string' || !text) return null;
	try {
		const o = JSON.parse(text) as Record<string, unknown>;
		const base = { trait: TRAITS.find((t) => t.id === o.t)?.id ?? 'plein', n: Number(o.n) || 0, cede: Array.isArray(o.x) ? o.x.filter((v) => typeof v === 'string') : [] };
		if (typeof o.c === 'string') {
			const [c] = unpack(o.c);
			const r = Number(o.r);
			return c && sane(c) && r > 0 && r < WORLD ? { ...base, pts: [], sides: [], round: { c, r } } : null;
		}
		const pts = unpack(String(o.p ?? ''));
		if (pts.length < 3 || !pts.every(sane)) return null;
		const raw = Array.isArray(o.s) ? o.s : [];
		const sides = pts.map((_, i): Side => {
			const [k, line] = Array.isArray(raw[i]) ? raw[i] : [];
			const path = typeof line === 'string' ? unpack(line) : [];
			return ['water', 'river', 'limit', 'road'].includes(k) && path.length > 1 && path.every(sane) ? { k, path } : { k: '', path: [] };
		});
		return { ...base, pts, sides };
	} catch {
		return null;
	}
}

/* ---------- Le tracé ---------- */
export const isPlan = (b: Border) => onPlan(b.round?.c ?? b.pts[0] ?? [0, 0]);
/** Une zone ronde en `n` points. */
export function circle({ c, r }: { c: Pt; r: number }, n: number): Pt[] {
	const plan = onPlan(c);
	const [x, y] = flat(c, plan);
	return Array.from({ length: n }, (_, i) => unflat([x + r * Math.cos((2 * Math.PI * i) / n), y + r * Math.sin((2 * Math.PI * i) / n)], plan));
}
export const sideLine = (b: Border, i: number): Pt[] => [b.pts[i], ...b.sides[i].path, b.pts[(i + 1) % b.pts.length]];
export const outline = (b: Border): Pt[] => (b.round ? circle(b.round, 72) : b.pts.flatMap((_, i) => sideLine(b, i).slice(0, -1)));
/** Son milieu, pour un lieu qui n'a pas encore d'épingle. */
export function middle(b: Border): Pt {
	if (b.round) return b.round.c;
	const line = outline(b);
	const plan = isPlan(b);
	const all = line.map((p) => flat(p, plan));
	const [ox, oy] = all[0];
	let [area, x, y] = [0, 0, 0];
	all.forEach(([px, py], i) => {
		const [qx, qy] = all[(i + 1) % all.length];
		const w = (px - ox) * (qy - oy) - (qx - ox) * (py - oy);
		area += w;
		x += w * (px + qx - 2 * ox);
		y += w * (py + qy - 2 * oy);
	});
	return area ? unflat([ox + x / (3 * area), oy + y / (3 * area)], plan) : line[0];
}
/**
 * Ce que le Journal en reçoit : le tracé, sans dire ce que suit chaque côté, et seulement les voisins que `known` connaît.
 */
export const shownBorder = (b: Border, known: (id: string) => boolean): string => {
	const pts = b.round ? [] : outline(b);
	return writeBorder({ ...b, pts, sides: pts.map(() => ({ k: '', path: [] })), cede: b.cede.filter(known) });
};

/* ---------- Frontières communes ---------- */
/** Un lieu et sa frontière. */
export interface Zone {
	id: string;
	text: string;
}
type Path = { X: number; Y: number }[];
const C = ClipperLib;
const FILL = C.PolyFillType.pftNonZero;
/** Moins d'un mètre. */
const SCALE = 40_000;
const areaOf = (paths: Path[]) => Math.abs(paths.reduce((sum, p) => sum + C.Clipper.Area(p), 0));
function cut(how: 'ctDifference' | 'ctIntersection', subject: Path[], others: Path[]): Path[] {
	const c = new C.Clipper();
	const out: Path[] = [];
	c.AddPaths(subject, C.PolyType.ptSubject, true);
	c.AddPaths(others, C.PolyType.ptClip, true);
	c.Execute(C.ClipType[how], out, FILL, FILL);
	return out;
}
interface Known {
	b: Border;
	plan: boolean;
	raw: Path[];
	/** Ouest, nord, est, sud : deux lieux éloignés ne se comparent pas. */
	box: [number, number, number, number];
}
const cache = new Map<string, Known | null>();
function known(text: string): Known | null {
	let k = cache.get(text);
	if (k !== undefined) return k;
	const b = readBorder(text);
	if (b) {
		const plan = isPlan(b);
		const line = outline(b).map((p) => flat(p, plan)).map(([x, y]) => ({ X: Math.round(x * SCALE), Y: Math.round(y * SCALE) }));
		const raw = C.Clipper.SimplifyPolygon(line, FILL);
		const [xs, ys] = [line.map((p) => p.X), line.map((p) => p.Y)];
		const min = (v: number[]) => v.reduce((a, x) => Math.min(a, x), Infinity);
		const max = (v: number[]) => v.reduce((a, x) => Math.max(a, x), -Infinity);
		k = { b, plan, raw, box: [min(xs), min(ys), max(xs), max(ys)] };
	} else k = null;
	if (cache.size > 300) cache.clear();
	cache.set(text, k);
	return k;
}
const apart = (a: Known, b: Known) => a.plan !== b.plan || a.box[0] > b.box[2] || b.box[0] > a.box[2] || a.box[1] > b.box[3] || b.box[1] > a.box[3];

/** Toutes les frontières d'une carte, et ce qu'elles deviennent côte à côte. */
export class Borders {
	#zones: Map<string, Zone>;
	#ups: Map<string, string>;
	constructor(zones: Zone[], ups: Map<string, string>) {
		this.#zones = new Map(zones.filter((z) => known(z.text)).map((z) => [z.id, z]));
		this.#ups = ups;
	}
	get ids() {
		return [...this.#zones.keys()];
	}
	has = (id: string) => this.#zones.has(id);
	#of = (id: string) => known(this.#zones.get(id)!.text)!;
	border = (id: string) => (this.has(id) ? this.#of(id).b : undefined);
	/** Les lieux qui le contiennent, du plus proche au plus grand. */
	above(id: string): string[] {
		const out: string[] = [];
		for (let up = this.#ups.get(id); up && up !== id && !out.includes(up); up = this.#ups.get(up)) out.push(up);
		return out;
	}
	/** Combien de lieux qui ont une frontière le contiennent. */
	depth = (id: string) => this.above(id).filter(this.has).length;
	#kin = (a: string, b: string) => this.above(a).includes(b) || this.above(b).includes(a);
	/** De deux lieux, le premier garde-t-il la partie commune ? */
	wins(a: string, b: string): boolean {
		const [x, y] = [this.#of(a).b, this.#of(b).b];
		const first = x.n < y.n || (x.n === y.n && a < b);
		return first ? !x.cede.includes(b) : y.cede.includes(a);
	}
	#others = (id: string) => this.ids.filter((x) => x !== id && !this.#kin(x, id) && !apart(this.#of(x), this.#of(id)));
	/** Ce qu'on montre d'un lieu : son tracé, arrêté à la frontière des voisins qui passent avant lui. */
	shape(id: string): Pt[][] {
		const { raw, plan } = this.#of(id);
		const first = this.#others(id).filter((x) => this.wins(x, id)).flatMap((x) => this.#of(x).raw);
		// Les miettes ne comptent pas. Tout entier chez un voisin, un lieu se montre quand même.
		const rest = first.length ? cut('ctDifference', raw, first).filter((p) => Math.abs(C.Clipper.Area(p)) > areaOf(raw) / 500) : raw;
		return (rest.length ? rest : raw).map((p) => p.map((q) => unflat([q.X / SCALE, q.Y / SCALE], plan)));
	}
	/** Les voisins avec qui il partage une partie, et s'il est tout entier chez eux. */
	touching(id: string): { id: string; whole: boolean }[] {
		const mine = this.#of(id).raw;
		return this.#others(id).flatMap((x) => {
			const theirs = this.#of(x).raw;
			const both = areaOf(cut('ctIntersection', mine, theirs));
			return both > Math.min(areaOf(mine), areaOf(theirs)) / 200 ? [{ id: x, whole: both > areaOf(mine) * 0.98 }] : [];
		});
	}
	/** La même carte avec un tracé en cours de retouche. */
	with(id: string, text: string | null): Borders {
		return new Borders([...[...this.#zones.values()].filter((z) => z.id !== id), ...(text ? [{ id, text }] : [])], this.#ups);
	}
}
/** Dans quel ordre deux tracés passent l'un devant l'autre : le choix du MJ, écrit sur le plus ancien des deux. */
export function giveTo(a: { id: string; b: Border }, b: { id: string; b: Border }, winner: string) {
	const [first, second] = a.b.n < b.b.n || (a.b.n === b.b.n && a.id < b.id) ? [a, b] : [b, a];
	const cede = first.b.cede.filter((x) => x !== second.id);
	return { id: first.id, b: { ...first.b, cede: winner === second.id ? [...cede, second.id] : cede } };
}
/** Plus un lieu est à l'intérieur d'autres, plus il est foncé. */
export const shade = (color: string, depth: number) => (depth ? `color-mix(in srgb, ${color} ${Math.round(100 * 0.62 ** depth)}%, black)` : color);
export const veil = (depth: number) => Math.min(0.5, 0.14 + 0.12 * depth);
