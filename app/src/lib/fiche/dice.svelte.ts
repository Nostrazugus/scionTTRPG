import type { Place } from '#lib/ui/FloatPanel.svelte';
import type { Trait } from './dice.ts';

const KEY = 'scion-v2-des';
export type Audience = 'tous' | 'mj';
interface Prefs {
	/** Mode séance affiché à la place de la fiche complète. */
	session: boolean;
	animated: boolean;
	audience: Audience;
	/** Place choisie par le joueur sur grand écran ; sinon le lanceur reste à droite. */
	place: Place;
	/** De même pour les autres fenêtres. */
	placeMj: Place;
	placeEnvois: Place;
	placeInitiative: Place;
	placeCodex: Place;
	/** Carte des lieux masquée dans le registre du MJ. */
	sansCarte: boolean;
	/** « Jets de la séance » replié dans « Jouer ». */
	sansJets: boolean;
}
function read(): Prefs {
	const start: Prefs = { session: false, animated: true, audience: 'tous', place: null, placeMj: null, placeEnvois: null, placeInitiative: null, placeCodex: null, sansCarte: false, sansJets: false };
	try {
		return { ...start, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
	} catch {
		return start;
	}
}

/** Le lanceur s'ouvre depuis n'importe quel onglet : les noms cliqués remplissent ses deux emplacements. */
class DiceTray {
	open = $state(false);
	slots = $state<[Trait | null, Trait | null]>([null, null]);
	/** Emplacement en cours de choix. */
	active = $state<0 | 1 | null>(0);
	/** Change à chaque nouvelle réserve : le résultat précédent s'efface. */
	turn = $state(0);
	prefs = $state(read());

	put(i: 0 | 1, t: Trait | null) {
		this.slots[i] = t;
		this.active = this.slots[0] ? (this.slots[1] ? null : 1) : 0;
		this.turn++;
	}
	/** Vide un emplacement ; si l'autre est rempli, le jet se fait avec lui seul. */
	drop(i: 0 | 1) {
		this.slots[i] = null;
		this.active = this.slots[i ? 0 : 1] ? null : i;
		this.turn++;
	}
	/** Depuis la fiche : une Compétence va dans le premier emplacement, un Attribut dans le second. */
	pick(t: Trait) {
		this.open = true;
		this.put(t.kind === 'comp' ? 0 : 1, t);
	}
	clear() {
		this.slots = [null, null];
		this.active = 0;
		this.turn++;
	}
	setPref<K extends keyof Prefs>(key: K, value: Prefs[K]) {
		this.prefs[key] = value;
		try {
			localStorage.setItem(KEY, JSON.stringify(this.prefs));
		} catch {
			/* stockage indisponible : retenu le temps de la visite */
		}
	}
}
export const tray = new DiceTray();
