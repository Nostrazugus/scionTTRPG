import { plain, type Kind, type Lien } from './registre.ts';

/** Toile des relations : quels traits, et où placer les cadres. */
export interface Link {
	from: string;
	to: string;
	note: string;
	/** Lien du Destin. */
	fate: boolean;
	/** Sa puissance, 0 si elle n'est pas donnée. */
	destin: number;
	secret: boolean;
}
export interface Edge extends Link {
	key: string;
	/** Pointes de flèche : aucune (rattachement), une, ou deux (réciproque). */
	heads: 0 | 1 | 2;
	/** Une autre flèche court à côté, dans l'autre sens. */
	paired: boolean;
}
export interface Point {
	x: number;
	y: number;
}
export const NODE = { w: 168, h: 52 };

const same = (a: Link, b: Link) => plain(a.note) === plain(b.note) && a.fate === b.fate && a.destin === b.destin;
/** Un seul lien par sens : les doublons (registre et fiche du joueur) sont réunis. */
function join(links: Link[]): Link | null {
	if (!links.length) return null;
	const notes = [...new Map(links.filter((l) => l.note.trim()).map((l) => [plain(l.note), l.note.trim()])).values()];
	return { from: links[0].from, to: links[0].to, note: notes.join(' · '), fate: links.some((l) => l.fate), destin: Math.max(...links.map((l) => l.destin)), secret: links.every((l) => l.secret) };
}
export function edges(kinds: Map<string, Kind>, links: Link[]): Edge[] {
	const pairs = new Map<string, Link[]>();
	for (const l of links) {
		if (l.from === l.to || !kinds.has(l.from) || !kinds.has(l.to)) continue;
		const key = [l.from, l.to].sort().join('|');
		pairs.set(key, [...(pairs.get(key) ?? []), l]);
	}
	const someone = (id: string) => kinds.get(id) === 'pj' || kinds.get(id) === 'pnj';
	return [...pairs].flatMap(([key, all]): Edge[] => {
		const [a] = key.split('|');
		const out = join(all.filter((l) => l.from === a));
		const back = join(all.filter((l) => l.from !== a));
		const one = (out ?? back)!;
		// Lieu, quête ou séance : simple rattachement, sauf Lien du Destin.
		if (!someone(one.from) || !someone(one.to)) {
			const l = join(all)!;
			return [{ ...one, note: l.note, fate: l.fate, destin: l.destin, secret: l.secret, key, heads: l.fate && !(out && back) ? 1 : 0, paired: false }];
		}
		if (!out || !back) return [{ ...one, key, heads: 1, paired: false }];
		if (same(out, back)) return [{ ...out, secret: out.secret && back.secret, key, heads: 2, paired: false }];
		return [out, back].map((l) => ({ ...l, key: `${l.from}>${l.to}`, heads: 1, paired: true }));
	});
}
export const linkOf = (from: string, l: Lien): Link => ({ from, to: l.id, note: l.note, fate: !!l.destin, destin: l.destin ?? 0, secret: l.secret });
/** « Fait partie de » : un lieu tient à celui qui le contient, sauf si un lien écrit à la main les relie déjà. */
export function parts(lieux: { id: string; dans: string }[], links: Link[]): Link[] {
	const tied = (a: string, b: string) => links.some((l) => (l.from === a && l.to === b) || (l.from === b && l.to === a));
	return lieux.filter((l) => l.dans && !tied(l.id, l.dans)).map((l) => ({ from: l.id, to: l.dans, note: '', fate: false, destin: 0, secret: false }));
}

/** Même disposition à chaque ouverture : le départ dépend du nom de l'élément, pas du hasard. */
function hash(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}
/** De quel côté de la droite ab se trouve p. */
const side = (a: Point, b: Point, p: Point) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
/** Un trait passe sous ce cadre. */
function crosses(a: Point, b: Point, p: Point): boolean {
	const [w, h] = [NODE.w / 2 + 8, NODE.h / 2 + 8];
	// Partie du trait comprise entre les bords du cadre, sur chaque axe.
	let [from, to] = [0, 1];
	for (const [start, move, near, far] of [[a.x, b.x - a.x, p.x - w, p.x + w], [a.y, b.y - a.y, p.y - h, p.y + h]]) {
		if (!move) {
			if (start < near || start > far) return false;
			continue;
		}
		const [t1, t2] = [(near - start) / move, (far - start) / move];
		from = Math.max(from, Math.min(t1, t2));
		to = Math.min(to, Math.max(t1, t2));
	}
	return from <= to;
}
/** Défauts d'une disposition : traits cachés par un cadre surtout, puis traits qui se croisent. */
function mess(at: Record<string, Point>, ids: string[], links: { from: string; to: string }[]): number {
	let n = 0;
	links.forEach((l, i) => {
		const [a, b] = [at[l.from], at[l.to]];
		for (const id of ids) if (id !== l.from && id !== l.to && crosses(a, b, at[id])) n += 4;
		for (const m of links.slice(i + 1)) {
			if ([m.from, m.to].some((x) => x === l.from || x === l.to)) continue;
			const [c, d] = [at[m.from], at[m.to]];
			if (side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b)) n += 1;
		}
	});
	return n;
}
/** Essaie plusieurs départs et garde la disposition la plus lisible. */
export function layout(ids: string[], links: { from: string; to: string }[], fixed: Record<string, Point>): Record<string, Point> {
	const free = ids.some((id) => !fixed[id]);
	const tries = !free ? 1 : ids.length <= 30 ? 24 : ids.length <= 70 ? 6 : 1;
	let best = arrange(ids, links, fixed, 0);
	let least = tries > 1 ? mess(best, ids, links) : 0;
	for (let n = 1; n < tries && least; n++) {
		const next = arrange(ids, links, fixed, n);
		const score = mess(next, ids, links);
		if (score < least) [best, least] = [next, score];
	}
	return best;
}
/**
 * Place les cadres sans les superposer, les éléments liés proches les uns des autres.
 * Ceux déjà placés ne bougent pas.
 */
function arrange(ids: string[], links: { from: string; to: string }[], fixed: Record<string, Point>, attempt: number): Record<string, Point> {
	// Les cadres sont plus larges que hauts : on calcule dans un plan étiré en hauteur.
	const FLAT = 0.6;
	const nodes = ids.map((id) => {
		const at = fixed[id];
		const h = hash(attempt ? `${id}#${attempt}` : id);
		const turn = ((h % 3600) / 3600) * Math.PI * 2;
		const far = 150 + ((h >>> 12) % 300);
		return { id, still: !!at, x: at?.x ?? Math.cos(turn) * far, y: at ? at.y / FLAT : Math.sin(turn) * far, vx: 0, vy: 0 };
	});
	const out = () => Object.fromEntries(nodes.map((n) => [n.id, { x: Math.round(n.x), y: Math.round(n.y * FLAT) }]));
	if (nodes.every((n) => n.still)) return out();
	const index = new Map(nodes.map((n, i) => [n.id, i]));
	const springs = links.map((l) => [nodes[index.get(l.from)!], nodes[index.get(l.to)!]]);
	const loose = nodes.filter((n) => !n.still);
	const middle = nodes.length > loose.length ? nodes.filter((n) => n.still).reduce((m, n, _, all) => ({ x: m.x + n.x / all.length, y: m.y + n.y / all.length }), { x: 0, y: 0 }) : { x: 0, y: 0 };
	const rounds = nodes.length > 120 ? 220 : 420;
	for (let r = 0; r < rounds; r++) {
		const heat = 1 - r / rounds;
		for (let i = 0; i < nodes.length; i++)
			for (let j = i + 1; j < nodes.length; j++) {
				const [a, b] = [nodes[i], nodes[j]];
				const dx = b.x - a.x || 0.5;
				const dy = b.y - a.y || 0.5;
				const d2 = Math.max(dx * dx + dy * dy, 400);
				const f = 78000 / d2 / Math.sqrt(d2);
				a.vx -= dx * f;
				a.vy -= dy * f;
				b.vx += dx * f;
				b.vy += dy * f;
			}
		for (const [a, b] of springs) {
			const dx = b.x - a.x;
			const dy = b.y - a.y;
			const d = Math.hypot(dx, dy) || 1;
			const f = ((d - 340) / d) * 0.045;
			a.vx += dx * f;
			a.vy += dy * f;
			b.vx -= dx * f;
			b.vy -= dy * f;
		}
		for (const n of loose) {
			n.vx += (middle.x - n.x) * 0.012;
			n.vy += (middle.y - n.y) * 0.012;
			n.x += Math.max(-40, Math.min(40, n.vx)) * heat;
			n.y += Math.max(-40, Math.min(40, n.vy)) * heat;
		}
		for (const n of nodes) {
			n.vx *= 0.55;
			n.vy *= 0.55;
		}
	}
	// Deux cadres se touchent encore : ils s'écartent par le chemin le plus court.
	const gap = { w: NODE.w + 24, h: (NODE.h + 24) / FLAT };
	for (let r = 0; r < 400; r++) {
		let moved = false;
		for (const a of loose)
			for (const b of nodes) {
				if (a === b) continue;
				const dx = a.x - b.x;
				const dy = a.y - b.y;
				const [ox, oy] = [gap.w - Math.abs(dx), gap.h - Math.abs(dy)];
				if (ox <= 0 || oy <= 0) continue;
				moved = true;
				const axis = ox < oy ? 'x' : 'y';
				const push = (Math.min(ox, oy) + 1) * ((axis === 'x' ? dx : dy) < 0 ? -1 : 1);
				// Un cadre déjà placé ne cède pas : l'autre fait tout le chemin.
				a[axis] += b.still ? push : push / 2;
				if (!b.still) b[axis] -= push / 2;
			}
		if (!moved) break;
	}
	return out();
}

/** Trait d'un cadre à l'autre, arrêté à leurs bords ; `side` le décale pour laisser passer l'autre flèche. */
export function segment(a: Point, b: Point, side = 0): { x1: number; y1: number; x2: number; y2: number } | null {
	const dx = b.x - a.x;
	const dy = b.y - a.y;
	const d = Math.hypot(dx, dy);
	if (!d) return null;
	const [ox, oy] = [(-dy / d) * side, (dx / d) * side];
	const reach = (w: number, h: number) => Math.min(dx ? w / Math.abs(dx) : Infinity, dy ? h / Math.abs(dy) : Infinity);
	const k = reach(NODE.w / 2 + 5, NODE.h / 2 + 5);
	if (k * 2 >= 1) return null;
	return { x1: a.x + dx * k + ox, y1: a.y + dy * k + oy, x2: b.x - dx * k + ox, y2: b.y - dy * k + oy };
}
