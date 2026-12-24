import { keepStyle } from './style.ts';

const KEY = 'scion:texte';
export const TEXT_SIZES = [
	{ id: 'normale', label: 'Normale', scale: 100 },
	{ id: 'grande', label: 'Grande', scale: 112.5 },
	{ id: 'tres-grande', label: 'Très grande', scale: 125 }
] as const;
type Size = (typeof TEXT_SIZES)[number]['id'];

/** Taille du texte, gardée sur cet appareil : toutes les tailles du site sont en « rem », donc suivent la racine. */
class TextSize {
	current = $state<Size>('normale');

	init() {
		try {
			this.#set(localStorage.getItem(KEY));
		} catch {
			/* stockage indisponible : taille normale */
		}
	}
	choose(id: Size) {
		this.#set(id);
		try {
			localStorage.setItem(KEY, id);
		} catch {
			/* sans conséquence : le choix vaut pour cette visite */
		}
	}
	#set(id: string | null) {
		const size = TEXT_SIZES.find((s) => s.id === id) ?? TEXT_SIZES[0];
		this.current = size.id;
		document.documentElement.style.fontSize = size.scale === 100 ? '' : `${size.scale}%`;
		keepStyle();
	}
}
export const textSize = new TextSize();
