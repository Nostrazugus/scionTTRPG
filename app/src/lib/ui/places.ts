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
