import { newDraft, type Draft } from './generateur.ts';

const KEY = 'scion-v2-generateur';
function read(): Draft | null {
	try {
		const kept = localStorage.getItem(KEY);
		return kept ? { ...newDraft(), ...JSON.parse(kept) } : null;
	} catch {
		return null;
	}
}
const kept = read();
/** Adversaire en préparation, retrouvé tel quel d'un onglet ou d'une visite à l'autre. `fresh` : rien n'a encore été tiré. */
export const workshop = $state({ g: kept ?? newDraft(), fresh: !kept });
export function keepDraft() {
	const now = JSON.stringify(workshop.g);
	if (workshop.fresh) return;
	try {
		localStorage.setItem(KEY, now);
	} catch {
		// Stockage indisponible : retenu le temps de la visite.
	}
}
