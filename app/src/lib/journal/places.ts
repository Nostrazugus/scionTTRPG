import type { Reveal } from '#lib/supabase/journal.ts';

export interface PlaceMention {
	place: Reveal;
	/** Le mot trouvé dans le texte. */
	text: string;
}
const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const holds = (body: string, words: string) => new RegExp(`(?<![\\p{L}\\p{N}])${escape(words)}(?![\\p{L}\\p{N}])`, 'u').test(body);

/**
 * Lieux révélés que le texte nomme : en entier, ou par un nom propre de leur titre
 * (« Babote » pour « Tour de la Babote ») qu'aucun autre lieu ne porte.
 */
export function placeMentions(body: string, places: Reveal[], skip: string[]): PlaceMention[] {
	const names = (r: Reveal) => r.title.match(/[\p{L}\p{N}-]+/gu)?.filter((w, i) => i > 0 && w.length > 3 && /^\p{Lu}/u.test(w)) ?? [];
	const count = new Map<string, number>();
	for (const p of places) for (const w of new Set(names(p))) count.set(w, (count.get(w) ?? 0) + 1);
	return places.flatMap((place) => {
		if (skip.includes(place.id)) return [];
		const text = [place.title.trim(), ...names(place).filter((w) => count.get(w) === 1)].find((w) => holds(body, w));
		return text ? [{ place, text }] : [];
	});
}
