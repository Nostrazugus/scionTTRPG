/** Fenêtres flottantes d'une page, de la première ouverte à la dernière. Sans la place pour toutes, la plus ancienne se ferme. */
export class Windows<W extends string> {
	open = $state<W[]>([]);
	/** Elles s'ouvrent sous leurs boutons, sans les couvrir. */
	top = $state(16);
	readonly widths: Record<W, number>;
	readonly #buttons: () => HTMLElement | undefined;

	constructor(widths: Record<W, number>, buttons: () => HTMLElement | undefined) {
		this.widths = widths;
		this.#buttons = buttons;
	}
	has(w: W) {
		return this.open.includes(w);
	}
	close(w: W) {
		this.open = this.open.filter((x) => x !== w);
	}
	show(w: W) {
		if (this.has(w)) return;
		if (!this.open.length) this.top = Math.round(Math.max(16, Math.min((this.#buttons()?.getBoundingClientRect().bottom ?? 0) + 12, innerHeight - 480)));
		this.open = [...this.open, w].slice(innerWidth < 960 ? -1 : innerWidth < 1400 ? -2 : -3);
	}
	toggle(w: W) {
		if (this.has(w)) this.close(w);
		else this.show(w);
	}
	/** Côte à côte depuis la droite. */
	right(w: W) {
		return this.open.slice(0, this.open.indexOf(w)).reduce((x, o) => x + this.widths[o] + 16, 16);
	}
}
