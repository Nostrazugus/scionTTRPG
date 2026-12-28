/** Une couleur d'épingle par type de lieu, dans l'ordre des listes. Lisibles sur la carte, et distinctes pour un daltonien. */
export const PLACE_COLORS: Record<string, string> = {
	'Lieu du Monde': '#1f6fc4',
	'Terra Incognita': '#b583ea',
	'Outre-Monde': '#1aa6b8',
	Enfer: '#b3261e',
	Sanctuaire: '#3aa655',
	Royaume: '#e0731a',
	Autre: '#5b5f69'
};
export const TYPES_LIEU = Object.keys(PLACE_COLORS);
/** Le type d'un lieu du registre ; ce qui n'est pas dans la liste compte comme « Autre ». */
export const placeType = (type: string) => (Object.hasOwn(PLACE_COLORS, type) ? type : 'Autre');
/** Le type qu'annonce la ligne d'un lieu révélé (« Enfer · Montpellier »), ou rien si le MJ ne l'a pas montré. */
export function shownType(line: string): string {
	const first = line.split(' · ')[0].trim();
	return Object.hasOwn(PLACE_COLORS, first) ? first : '';
}
/** Sans type connu, la couleur d'accent du thème. */
export const placeColor = (type: string) => PLACE_COLORS[type] ?? 'var(--acc)';

interface Shown {
	id: string;
	title: string;
	subtitle: string;
}
const same = (v: string) => v.trim().toLocaleLowerCase('fr');
/**
 * Dans quel lieu révélé se trouve chaque lieu révélé, d'après la ligne que lisent les joueurs (« Enfer · Montpellier »).
 * Un parent qu'ils ne connaissent pas n'y est jamais : rien ne le laisse deviner.
 */
export function shownParents(places: Shown[]): Map<string, string> {
	return new Map(
		places.flatMap((p) => {
			const parent = same(p.subtitle.split(' · ').slice(1).join(' · '));
			const found = places.filter((x) => parent && same(x.title) === parent);
			// Deux lieux du même nom : on ne sait pas lequel.
			return found.length === 1 && found[0].id !== p.id ? [[p.id, found[0].id] as const] : [];
		})
	);
}
