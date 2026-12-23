import { sameContent } from './fiche/sheet.ts';

type Obj = Record<string, unknown>;
const isObject = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
/** La même ligne, avant et après : même identifiant, ou même contenu si elle n'en a pas. */
const sameItem = (a: unknown, b: unknown) => (isObject(a) && isObject(b) && a.id !== undefined ? a.id === b.id : sameContent(a, b));

/**
 * Annule une suppression sans toucher à ce qui a été écrit depuis : `before` et `after` encadrent la suppression,
 * `now` est le contenu actuel. Seul ce que la suppression a changé revient.
 */
export function undo(before: unknown, after: unknown, now: unknown): unknown {
	if (sameContent(before, after)) return now;
	if (sameContent(after, now)) return before;
	if (typeof before === 'number' && typeof after === 'number' && typeof now === 'number') return now + before - after;
	if (Array.isArray(before) && Array.isArray(after) && Array.isArray(now)) return undoList(before, after, now);
	if (isObject(before) && isObject(after) && isObject(now)) {
		const out = { ...now };
		for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) {
			const value = undo(before[k], after[k], now[k]);
			if (value === undefined) delete out[k];
			else out[k] = value;
		}
		return out;
	}
	// Changé depuis d'une autre façon : le plus récent l'emporte.
	return now;
}

function undoList(before: unknown[], after: unknown[], now: unknown[]): unknown[] {
	const out = [...now];
	const byPlace = before.length === after.length;
	const removed: number[] = [];
	let j = 0;
	before.forEach((b, i) => {
		if (j >= after.length || !(byPlace || sameItem(b, after[j]))) return void removed.push(i);
		const a = after[j];
		const at = isObject(a) && a.id !== undefined ? now.findIndex((n) => sameItem(a, n)) : now.length === after.length ? j : -1;
		if (at >= 0) out[at] = undo(b, a, now[at]);
		j++;
	});
	for (const i of removed) if (!out.some((x) => isObject(x) && x.id !== undefined && sameItem(x, before[i]))) out.splice(Math.min(i, out.length), 0, before[i]);
	return out;
}
