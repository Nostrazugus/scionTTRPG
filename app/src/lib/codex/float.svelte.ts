import { fromHash } from './links.ts';

/** Le Codex en fenêtre flottante au-dessus de la fiche. */
class CodexFloat {
	open = $state(false);
	/** Entrée ou onglet affiché ; vide, la recherche. */
	at = $state('');
	#trail: string[] = [];

	show(id = '') {
		if (this.open && id !== this.at) this.#trail.push(this.at);
		if (!this.open) this.#trail = id ? [''] : [];
		this.at = id;
		this.open = true;
	}
	back() {
		this.at = this.#trail.pop() ?? '';
	}
}
export const codexFloat = new CodexFloat();

/** Sur un lien vers le Codex : l'ouvre dans la fenêtre, ou dans un onglet avec Ctrl, ⌘ ou Maj. */
export function toFloat(e: MouseEvent & { currentTarget: HTMLAnchorElement }) {
	if (e.ctrlKey || e.metaKey || e.shiftKey) return;
	e.preventDefault();
	codexFloat.show(fromHash(e.currentTarget.hash));
}
