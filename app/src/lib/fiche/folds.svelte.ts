import { SvelteMap } from 'svelte/reactivity';

/**
 * « Déplier / Replier toutes les descriptions » : vaut pour toute la fiche, le temps de la visite.
 * Tant que le bouton n'a pas servi, chaque ligne garde son état de départ.
 */
export const folds = $state<{ all: boolean | null }>({ all: null });

const KEY = 'scion-v2-fiche-blocs';
function read(): Record<string, boolean> {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
	} catch {
		return {};
	}
}

/** Blocs ouverts ou repliés, retenus dans ce navigateur d'une visite à l'autre. */
class Blocs {
	#saved = $state<Record<string, boolean>>(read());
	/** Blocs affichés sous les onglets en ce moment, et leur état de départ. */
	#shown = new SvelteMap<string, boolean>();

	isOpen = (id: string, start = true) => this.#saved[id] ?? start;
	set(id: string, open: boolean) {
		this.#saved[id] = open;
		try {
			localStorage.setItem(KEY, JSON.stringify(this.#saved));
		} catch {
			/* stockage indisponible : retenu le temps de la visite */
		}
	}
	show(id: string, start: boolean) {
		this.#shown.set(id, start);
		return () => void this.#shown.delete(id);
	}
	allClosed = $derived([...this.#shown].every(([id, start]) => !this.isOpen(id, start)));
	setAll(open: boolean) {
		for (const id of this.#shown.keys()) this.set(id, open);
	}
}
export const blocs = new Blocs();
