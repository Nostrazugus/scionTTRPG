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
	/** « Fait partie de » : `from` contient `to`. */
	holds?: boolean;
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
			const holds = all.find((l) => l.holds);
			// Un lien écrit à la main entre les deux garde son texte et ses pointillés.
			const own = all.filter((l) => !l.holds);
			const l = join(own.length ? own : all)!;
			if (holds && !l.fate) return [{ ...l, from: holds.from, to: holds.to, key, heads: 1, paired: false }];
			return [{ ...one, note: l.note, fate: l.fate, destin: l.destin, secret: l.secret, key, heads: l.fate && !(out && back) ? 1 : 0, paired: false }];
		}
		if (!out || !back) return [{ ...one, key, heads: 1, paired: false }];
		if (same(out, back)) return [{ ...out, secret: out.secret && back.secret, key, heads: 2, paired: false }];
		return [out, back].map((l) => ({ ...l, key: `${l.from}>${l.to}`, heads: 1, paired: true }));
	});
}
export const linkOf = (from: string, l: Lien): Link => ({ from, to: l.id, note: l.note, fate: !!l.destin, destin: l.destin ?? 0, secret: l.secret });
/** « Fait partie de » : une flèche va du lieu qui contient à celui qu'il contient. */
export const parts = (lieux: { id: string; dans: string }[]): Link[] => lieux.filter((l) => l.dans).map((l) => ({ from: l.dans, to: l.id, note: '', fate: false, destin: 0, secret: false, holds: true }));

/** Même disposition à chaque ouverture : le départ dépend du nom de l'élément, pas du hasard. */
function hash(s: string): number {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
}
/** Un trait passe sous ce cadre. */
function crosses(a: Point, b: Point, p: Point): boolean {
	const [w, h] = [NODE.w / 2 + 8, NODE.h / 2 + 8];
	const [ax, ay, bx, by] = [a.x - p.x, a.y - p.y, b.x - p.x, b.y - p.y];
	if ((ax < -w && bx < -w) || (ax > w && bx > w) || (ay < -h && by < -h) || (ay > h && by > h)) return false;
	// Le trait touche le cadre, sauf si les quatre coins sont du même côté de lui.
	return Math.abs(ax * by - ay * bx) <= w * Math.abs(by - ay) + h * Math.abs(bx - ax);
}
/** De quel côté de la droite ab se trouve p. */
const side = (a: Point, b: Point, p: Point) => Math.sign((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x));
/** Les traits ab et cd se croisent. */
const cut = (a: Point, b: Point, c: Point, d: Point) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
/** Deux cadres liés si proches que le trait, sa pointe ou son texte ne se voient plus. */
function tight(a: Point, b: Point): boolean {
	const [dx, dy] = [Math.abs(b.x - a.x), Math.abs(b.y - a.y)];
	return Math.hypot(dx, dy) * (1 - 2 * Math.min((NODE.w / 2 + 5) / dx, (NODE.h / 2 + 5) / dy)) < 70;
}
/** Défauts d'une disposition : traits cachés par un cadre surtout, puis trop courts, puis qui se croisent. */
function mess(at: Record<string, Point>, ids: string[], links: { from: string; to: string }[]): number {
	let n = 0;
	links.forEach((l, i) => {
		const [a, b] = [at[l.from], at[l.to]];
		if (tight(a, b)) n += 2;
		for (const id of ids) if (id !== l.from && id !== l.to && crosses(a, b, at[id])) n += 4;
		for (const m of links.slice(i + 1)) {
			// Deux traits qui partent du même cadre ne se croisent pas.
			if ([m.from, m.to].some((x) => x === l.from || x === l.to)) continue;
			if (cut(a, b, at[m.from], at[m.to])) n += 1;
		}
	});
	return n;
}
/** Vérifications de traits permises par disposition : même dessin à chaque fois, sans figer la page. */
const EFFORT = 12_000_000;
/** Essaie plusieurs départs, démêle chacun, et garde la disposition la plus lisible. */
export function layout(ids: string[], links: { from: string; to: string }[], fixed: Record<string, Point>): Record<string, Point> {
	const loose = ids.filter((id) => !fixed[id]);
	const tries = !loose.length ? 1 : ids.length <= 30 ? 12 : ids.length <= 70 ? 4 : 1;
	let best: Record<string, Point> = {};
	let [least, widest] = [Infinity, Infinity];
	for (let n = 0; n < tries; n++) {
		const next = arrange(ids, links, fixed, n);
		if (loose.length) untangle(next, ids, links, loose, EFFORT / tries);
		const score = tries > 1 ? mess(next, ids, links) : 0;
		// À lisibilité égale, la plus étroite : elle tient mieux à l'écran.
		const xs = ids.map((id) => next[id].x);
		const width = Math.max(...xs) - Math.min(...xs);
		if (score < least || (score === least && width < widest)) [best, least, widest] = [next, score, width];
	}
	return best;
}
/** Déplace un cadre libre, ou en échange deux, tant que cela retire des croisements. */
function untangle(at: Record<string, Point>, ids: string[], links: { from: string; to: string }[], loose: string[], effort: number) {
	const index = new Map(ids.map((id, i) => [id, i]));
	const spots = ids.map((id) => at[id]);
	const from = links.map((l) => index.get(l.from)!);
	const to = links.map((l) => index.get(l.to)!);
	const ties: number[][] = ids.map((_, i) => links.flatMap((_l, k) => (from[k] === i || to[k] === i ? [k] : [])));
	/** Défauts où ces cadres ont une part, et longueur gênante de leurs traits pour départager. */
	let [faults, length] = [0, 0];
	function measure(i: number, j = -1) {
		[faults, length] = [0, 0];
		const mine = j < 0 ? ties[i] : [...ties[i], ...ties[j].filter((k) => !ties[i].includes(k))];
		effort -= links.length + mine.length * (ids.length + links.length);
		for (let k = 0; k < links.length; k++) {
			if (from[k] === i || to[k] === i || from[k] === j || to[k] === j) continue;
			const [a, b] = [spots[from[k]], spots[to[k]]];
			if (crosses(a, b, spots[i])) faults += 4;
			if (j >= 0 && crosses(a, b, spots[j])) faults += 4;
		}
		for (let n = 0; n < mine.length; n++) {
			const k = mine[n];
			const [a, b] = [spots[from[k]], spots[to[k]]];
			if (tight(a, b)) faults += 2;
			// L'écart à une longueur confortable : ni collés, ni aux deux bouts de la toile.
			length += Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - 280);
			for (let o = 0; o < ids.length; o++) if (o !== from[k] && o !== to[k] && crosses(a, b, spots[o])) faults += 4;
			for (let m = 0; m < links.length; m++) {
				if (from[m] === from[k] || from[m] === to[k] || to[m] === from[k] || to[m] === to[k]) continue;
				// Deux traits déplacés ensemble ne se comptent qu'une fois.
				const both = from[m] === i || to[m] === i || from[m] === j || to[m] === j;
				if ((!both || m > k) && cut(a, b, spots[from[m]], spots[to[m]])) faults += 1;
			}
		}
	}
	const clear = (i: number, p: Point) => spots.every((o, k) => k === i || Math.abs(o.x - p.x) >= NODE.w + 24 || Math.abs(o.y - p.y) >= NODE.h + 24);
	const free = loose.map((id) => index.get(id)!);
	for (let round = 0; round < 6; round++) {
		let changed = false;
		for (const i of free) {
			measure(i);
			if (!faults) continue;
			let [least, shortest] = [faults, length];
			// Des places autour des éléments liés, de plus en plus loin ; à défaut, autour de lui-même.
			const near = ties[i].map((k) => spots[from[k] === i ? to[k] : from[k]]);
			for (const c of near.length ? near : [spots[i]])
				for (const far of [1, 1.6, 2.4])
					for (let k = 0; k < 12; k++) {
						const p = { x: Math.round(c.x + Math.cos((k * Math.PI) / 6) * 230 * far), y: Math.round(c.y + Math.sin((k * Math.PI) / 6) * 130 * far) };
						if (effort <= 0 || !clear(i, p)) continue;
						const was = spots[i];
						spots[i] = p;
						measure(i);
						if (faults < least || (faults === least && length < shortest - 1)) [least, shortest, changed] = [faults, length, true];
						else spots[i] = was;
					}
			for (const j of free) {
				if (j === i || effort <= 0) continue;
				measure(i, j);
				[least, shortest] = [faults, length];
				[spots[i], spots[j]] = [spots[j], spots[i]];
				measure(i, j);
				if (faults < least || (faults === least && length < shortest - 1)) changed = true;
				else [spots[i], spots[j]] = [spots[j], spots[i]];
			}
		}
		if (!changed || effort <= 0) break;
	}
	ids.forEach((id, i) => (at[id] = spots[i]));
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
