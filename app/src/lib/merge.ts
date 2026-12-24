import { sameContent } from './fiche/sheet.ts';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const idOf = (v: unknown) => (isObject(v) && typeof v.id === 'string' ? v.id : undefined);
/** La même ligne : même identifiant, ou même contenu si elle n'en a pas. */
const sameItem = (a: unknown, b: unknown) => (idOf(a) !== undefined || idOf(b) !== undefined ? idOf(a) === idOf(b) : sameContent(a, b));
/** Le nom sous lequel une ligne est montrée. */
const nameOf = (v: unknown, i: number): string => {
	const name = isObject(v) ? [v.nom, v.name, v.titre, v.title, v.label, v.type].find((x) => x && typeof x === 'string') : '';
	return name ? String(name) : String(i + 1);
};

/** Un champ changé des deux côtés, de deux façons différentes. */
export interface Clash {
	key: string;
	/** Champs traversés ; une ligne de liste y porte son nom. */
	path: string[];
	mine: unknown;
	theirs: unknown;
}
export type Side = 'mine' | 'theirs';

/**
 * Réunit deux versions parties du même contenu. Ce qui n'a changé que d'un côté est repris ; ce qui a changé
 * des deux, différemment, est rendu dans `clashes` et suit `choose` (à défaut, ma version).
 * Une ligne retirée d'un côté et modifiée de l'autre est gardée.
 */
export function merge<T>(base: T, mine: T, theirs: T, choose: (key: string) => Side = () => 'mine'): { data: T; clashes: Clash[] } {
	const clashes: Clash[] = [];

	function join(b: unknown, m: unknown, t: unknown, key: string, path: string[]): unknown {
		if (sameContent(m, t) || sameContent(b, t)) return m;
		if (sameContent(b, m)) return t;
		if (isObject(m) && isObject(t)) {
			const from = isObject(b) ? b : {};
			const out: Obj = {};
			for (const k of new Set([...Object.keys(t), ...Object.keys(m)])) {
				const value = join(from[k], m[k], t[k], `${key}/${k}`, [...path, k]);
				if (value !== undefined) out[k] = value;
			}
			return out;
		}
		// Une suite de nombres (les points d'un trait) est une seule valeur.
		const list = [m, t].every((x) => Array.isArray(x) && !x.some((n) => typeof n === 'number'));
		if (list) return joinLists(Array.isArray(b) ? b : [], m as unknown[], t as unknown[], key, path);
		clashes.push({ key, path, mine: m, theirs: t });
		return choose(key) === 'mine' ? m : t;
	}

	function joinLists(b: unknown[], m: unknown[], t: unknown[], key: string, path: string[]): unknown[] {
		const row = (bi: unknown, mi: unknown, ti: unknown, i: number) => join(bi, mi, ti, `${key}/${idOf(ti) ?? i}`, [...path, nameOf(ti, i)]);
		const keyed = [...b, ...m, ...t].some((x) => idOf(x) !== undefined);
		if (!keyed && b.length === m.length && b.length === t.length) return b.map((x, i) => row(x, m[i], t[i], i));

		const pair = (list: unknown[]) => {
			const taken = new Set<number>();
			return b.map((x) => {
				const at = list.findIndex((y, j) => !taken.has(j) && sameItem(x, y));
				if (at >= 0) taken.add(at);
				return at;
			});
		};
		const inMine = pair(m);
		const inTheirs = pair(t);
		const added = (list: unknown[], pairs: number[]) => list.map((_, j) => j).filter((j) => !pairs.includes(j));
		const newMine = added(m, inMine);
		const newTheirs = added(t, inTheirs);
		// Sans identifiant, une ligne disparue des deux côtés est une ligne récrite des deux côtés.
		const rewritten = new Map<number, { from: number; mine: number }>();
		if (!keyed) {
			b.forEach((_, i) => {
				if (inMine[i] >= 0 || inTheirs[i] >= 0) return;
				const k = rewritten.size;
				if (k < newMine.length && k < newTheirs.length) rewritten.set(newTheirs[k], { from: i, mine: newMine[k] });
			});
			newMine.splice(0, rewritten.size);
		}

		const out: { value: unknown; mine: number }[] = [];
		t.forEach((x, j) => {
			const i = inTheirs.indexOf(j);
			const again = rewritten.get(j);
			if (again) out.push({ value: row(b[again.from], m[again.mine], x, j), mine: again.mine });
			else if (i >= 0 && inMine[i] >= 0) out.push({ value: row(b[i], m[inMine[i]], x, j), mine: inMine[i] });
			// Retirée ici : elle ne reste que si elle a été modifiée ailleurs.
			else if (i < 0 || !sameContent(b[i], x)) out.push({ value: x, mine: -1 });
		});
		const insert = (j: number) => {
			let after = -1;
			out.forEach((o, k) => {
				if (o.mine >= 0 && o.mine < j && (after < 0 || o.mine > out[after].mine)) after = k;
			});
			out.splice(after < 0 ? out.length : after + 1, 0, { value: m[j], mine: j });
		};
		b.forEach((x, i) => {
			if (inTheirs[i] < 0 && inMine[i] >= 0 && !sameContent(x, m[inMine[i]])) insert(inMine[i]);
		});
		// Ajoutée à l'identique des deux côtés : une seule fois.
		for (const j of newMine) if (!newTheirs.some((k) => sameItem(t[k], m[j]))) insert(j);
		return out.map((o) => o.value);
	}

	return { data: join(base, mine, theirs, '', []) as T, clashes };
}
