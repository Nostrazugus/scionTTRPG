import { circle, flat, gap, outline, readBorder, thin, unflat, writeBorder, type Border, type Kind, type Pt, type Trait } from './border.ts';
import { lineBetween } from './lines.ts';

export const FOLLOWS: Record<Exclude<Kind, ''>, { name: string; label: string }> = {
	water: { name: 'la côte ou la rive', label: 'Côte ou rive' },
	river: { name: 'la rivière', label: 'Rivière' },
	limit: { name: 'la limite administrative', label: 'Limite de département ou de pays' },
	road: { name: 'la route', label: 'Route' }
};
type Sort = keyof typeof FOLLOWS;
const straight = () => ({ k: '' as const, path: [] as Pt[] });
/** Une frontière garde moins de points que cela : elle voyage avec le registre. */
const MOST = 4000;

interface Options {
	/** Ce qui était enregistré. */
	text: string;
	/** Enregistre ; rien pour effacer. */
	onsave: (text: string | null) => void;
	/** La carte est l'image du MJ : rien à suivre. */
	plan: boolean;
	/** Routes montrées sur la carte, en ce moment. */
	roads: () => number;
	/** Un joueur trace sans ajuster. */
	simple?: boolean;
}

/** Une frontière en cours de tracé ou de retouche, sur la carte. */
export class BorderEditor {
	/** Le tracé fermé, celui qui s'enregistre. */
	b = $state.raw<Border | null>(null);
	/** Les points posés d'un tracé pas encore refermé. */
	open = $state.raw<Pt[] | null>(null);
	/** Dessin à main levée. */
	hand = $state(false);
	side = $state(-1);
	point = $state(-1);
	busy = $state(false);
	/** Ce qui vient de se passer. */
	said = $state('');
	/** Pour le côté choisi : les lignes qui passent assez près. Rien tant qu'elles se cherchent. */
	found = $state.raw<Partial<Record<Sort, Pt[] | undefined>> | null>(null);
	/** Zoom de la carte : de près, l'ajustement est plus précis. */
	zoom = $state(11);
	#past = $state.raw<string[]>([]);
	#next = $state.raw<string[]>([]);
	#job = 0;
	readonly #o: Options;

	constructor(o: Options) {
		this.#o = o;
		this.b = readBorder(o.text);
	}
	get plan() {
		return this.#o.plan;
	}
	get simple() {
		return !!this.#o.simple;
	}
	/** Ce qui peut être suivi. Une route, seulement si elle est affichée. */
	get kinds(): Sort[] {
		return this.plan || this.simple ? [] : this.#o.roads() || this.b?.sides[this.side]?.k === 'road' ? ['water', 'river', 'limit', 'road'] : ['water', 'river', 'limit'];
	}
	get text() {
		return this.b ? writeBorder(this.b) : '';
	}
	get canUndo() {
		return this.#past.length > 0 || !!this.open?.length;
	}
	get canRedo() {
		return this.#next.length > 0;
	}

	/* ---------- Enregistrer, annuler ---------- */
	#set(b: Border | null, said = '') {
		const before = this.text;
		this.b = b;
		if (this.text !== before) {
			this.#past = [...this.#past.slice(-99), before];
			this.#next = [];
			this.#o.onsave(this.text || null);
		}
		this.said = said;
	}
	#leave() {
		this.side = this.point = -1;
		this.found = null;
		this.#job++;
	}
	undo() {
		if (this.busy) return;
		// Pendant le tracé, on retire les points un par un.
		if (this.open) {
			this.open = this.open.length ? this.open.slice(0, -1) : null;
			return;
		}
		this.#go(this.#past, (rest) => (this.#past = rest), (now) => (this.#next = [...this.#next, now]));
	}
	redo() {
		if (this.busy || this.open) return;
		this.#go(this.#next, (rest) => (this.#next = rest), (now) => (this.#past = [...this.#past, now]));
	}
	#go(from: string[], left: (rest: string[]) => void, keep: (now: string) => void) {
		if (!from.length) return;
		keep(this.text);
		this.b = readBorder(from.at(-1)!);
		left(from.slice(0, -1));
		this.#leave();
		this.said = '';
		this.#o.onsave(this.text || null);
	}

	/* ---------- Tracer ---------- */
	begin(hand = false) {
		this.#leave();
		this.open = [];
		this.hand = hand;
		this.said = '';
	}
	/** Abandonne un tracé pas encore refermé. */
	cancel() {
		this.open = null;
		this.hand = false;
	}
	add(at: Pt) {
		if (this.open) this.open = [...this.open, at];
	}
	get #start() {
		return { trait: this.b?.trait ?? ('plein' as Trait), n: this.b?.n ?? Date.now(), cede: this.b?.cede ?? [] };
	}
	close(pts = this.open) {
		if (!pts || pts.length < 3) return;
		const b = { ...this.#start, pts, sides: pts.map(straight) };
		this.cancel();
		this.#set(b);
	}
	/** Un trait dessiné d'un geste, ramené à quelques points. */
	stroke(line: Pt[]) {
		const all = line.map((p) => flat(p, this.plan));
		// Cinq pixels de l'écran : un doigt ne fait pas mieux.
		const pixel = this.plan ? 2 ** -this.zoom : 4 / 2 ** this.zoom;
		const pts = all.length > 2 ? thin(all, 5 * pixel) : [];
		while (pts.length > 3 && gap(pts[0], pts.at(-1)!) < 12 * pixel) pts.pop();
		if (pts.length < 3) {
			this.said = 'Trait trop court : fais le tour de la zone d’un seul geste.';
			return;
		}
		this.close(pts.map((p) => unflat(p, this.plan)));
	}
	/** Une zone ronde de 60 pixels autour de ce point. */
	circle(c: Pt) {
		this.#leave();
		this.cancel();
		this.#set({ ...this.#start, pts: [], sides: [], round: { c, r: this.plan ? 60 / 2 ** this.zoom : 240 / 2 ** this.zoom } });
	}
	reround(round: { c: Pt; r: number }) {
		if (this.b?.round) this.#set({ ...this.b, round });
	}
	/** La zone ronde devient un tracé à retoucher. */
	toPoints() {
		if (!this.b?.round) return;
		const { round, ...rest } = this.b;
		const pts = circle(round, 12);
		this.#set({ ...rest, pts, sides: pts.map(straight) });
	}
	clear() {
		this.#leave();
		this.cancel();
		this.#set(null);
	}
	trait(trait: Trait) {
		if (this.b) this.#set({ ...this.b, trait });
	}
	/** Un changement venu du panneau : à qui va une partie commune. */
	cede(cede: string[]) {
		if (this.b) this.#set({ ...this.b, cede });
	}

	/* ---------- Retoucher ---------- */
	pickPoint(i: number) {
		const same = this.point === i;
		this.#leave();
		this.point = same ? -1 : i;
		this.said = '';
	}
	async pickSide(i: number) {
		if (this.simple || this.busy) return;
		const same = this.side === i;
		this.#leave();
		this.said = '';
		if (same) return;
		this.side = i;
		if (!this.plan) await this.look();
	}
	/** Rien n'est plus choisi. Vrai s'il y avait quelque chose à lâcher. */
	letGo(): boolean {
		const had = this.side >= 0 || this.point >= 0;
		this.#leave();
		return had;
	}
	/** Le point `i` se pose ailleurs ; ses côtés ajustés suivent à nouveau leur ligne. */
	async move(i: number, at: Pt) {
		if (!this.b || this.busy) return;
		await this.#moved(this.b, i, at);
	}
	/** Un point de plus au milieu du côté `i`. */
	async insert(i: number, at: Pt) {
		if (!this.b || this.busy) return;
		const { pts, sides } = this.b;
		await this.#moved({ ...this.b, pts: pts.toSpliced(i + 1, 0, at), sides: sides.toSpliced(i, 1, sides[i], sides[i]) }, i + 1, at);
	}
	async #moved(from: Border, i: number, at: Pt) {
		this.#leave();
		const n = from.pts.length;
		const both = [(i + n - 1) % n, i];
		const kinds = both.map((s) => from.sides[s].k);
		let b: Border = { ...from, pts: from.pts.with(i, at), sides: from.sides.map((s, j) => (both.includes(j) ? straight() : s)) };
		const lost: string[] = [];
		// Le tracé suit déjà le doigt pendant que les lignes se cherchent ; il ne s'enregistre qu'après.
		const before = this.b;
		this.b = b;
		if (kinds.some(Boolean)) await this.#wait(async () => {
			for (const [j, k] of kinds.entries()) if (k) {
				const done = snapped(b, both[j], k, await this.#route(b, both[j], k));
				if (done) b = done;
				else lost.push(FOLLOWS[k].name);
			}
		});
		this.b = before;
		this.#set(b, lost.length ? `Ce point est trop loin de ${lost[0]} : le côté redevient droit.` : '');
		this.point = i;
	}
	async drop() {
		const b = this.b;
		const i = this.point;
		if (!b || i < 0 || b.pts.length < 4 || this.busy) return;
		const n = b.pts.length;
		const before = (i + n - 1) % n;
		const k = b.sides[before].k === b.sides[i].k ? b.sides[i].k : '';
		let next: Border = { ...b, pts: b.pts.toSpliced(i, 1), sides: b.sides.with(before, straight()).toSpliced(i, 1) };
		const s = i ? i - 1 : n - 2;
		this.#leave();
		if (k) await this.#wait(async () => {
			next = snapped(next, s, k, await this.#route(next, s, k)) ?? next;
		});
		this.#set(next);
	}

	/* ---------- Ajuster ---------- */
	async #wait(job: () => Promise<void>) {
		this.busy = true;
		await job().catch(() => (this.said = 'Les lignes de la carte ne se chargent pas. Réessaie.'));
		this.busy = false;
	}
	async #route(b: Border, i: number, k: Sort, px?: number): Promise<Pt[] | undefined> {
		const line = await lineBetween(b.pts[i], b.pts[(i + 1) % b.pts.length], k, this.zoom, this.#o.roads() || 1, px);
		return line?.map((p) => unflat(p, false));
	}
	/** Cherche ce que le côté choisi peut suivre. */
	async look() {
		const b = this.b;
		const i = this.side;
		if (!b || i < 0) return;
		const job = ++this.#job;
		this.found = null;
		try {
			const lines = await Promise.all(this.kinds.map(async (k) => [k, await this.#route(b, i, k)] as const));
			if (job === this.#job) this.found = Object.fromEntries(lines);
		} catch {
			if (job !== this.#job) return;
			this.found = {};
			this.said = 'Les lignes de la carte ne se chargent pas. Réessaie dans un instant.';
		}
	}
	/** Le côté choisi suit cette ligne, ou redevient droit. */
	snap(k: Kind) {
		const b = this.b;
		const i = this.side;
		if (!b || i < 0) return;
		if (!k) return this.#set({ ...b, sides: b.sides.with(i, straight()) });
		const done = snapped(b, i, k, this.found?.[k]);
		if (done) this.#set(done);
	}
	/** Chaque côté dont les deux bouts sont déjà tout près d'une côte ou d'une rivière la suit. */
	async all() {
		if (!this.b || this.busy) return;
		this.#leave();
		let b = this.b;
		let count = 0;
		let broken = true;
		await this.#wait(async () => {
			for (let i = 0; i < b.pts.length; i++) {
				if (b.sides[i].k) continue;
				const [A, B] = [b.pts[i], b.pts[(i + 1) % b.pts.length]].map((p) => flat(p, false));
				const lines = await Promise.all((['water', 'river'] as const).map(async (k) => ({ k, path: await this.#route(b, i, k, 25) })));
				const best = lines.flatMap(({ k, path }) => {
					if (!path) return [];
					const line = path.map((p) => flat(p, false));
					const long = line.reduce((sum, p, j) => (j ? sum + gap(p, line[j - 1]) : 0), 0);
					return long < 3 * gap(A, B) ? [{ k, path, cost: long + 3 * (gap(A, line[0]) + gap(B, line.at(-1)!)) }] : [];
				}).sort((x, y) => x.cost - y.cost)[0];
				const done = best && snapped(b, i, best.k, best.path);
				if (done) [b, count] = [done, count + 1];
			}
			broken = false;
		});
		if (count || !broken) this.#set(b, count ? `${count} ${count > 1 ? 'côtés suivent' : 'côté suit'} maintenant une côte ou une rivière. Les autres n’ont pas changé.` : 'Aucun autre côté n’a de côte ni de rivière assez près de ses deux bouts.');
	}
}
/** Le côté `i` suit cette ligne ; ses bouts s'y posent, sauf s'ils tiennent déjà le côté voisin. */
function snapped(b: Border, i: number, k: Sort, path: Pt[] | undefined): Border | undefined {
	if (!path || path.length < 2) return;
	const n = b.pts.length;
	const j = (i + 1) % n;
	const pts = [...b.pts];
	if (!b.sides[(i + n - 1) % n].k) pts[i] = path[0];
	if (!b.sides[j].k) pts[j] = path.at(-1)!;
	const next = { ...b, pts, sides: b.sides.with(i, { k, path }) };
	return outline(next).length > MOST ? undefined : next;
}
