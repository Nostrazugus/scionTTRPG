export interface Toast {
	id: number;
	text: string;
	bad: boolean;
}
/** Le temps de lire : plus long pour un message long ou une erreur. */
const stay = (t: Toast) => Math.min(12_000, 3000 + t.text.length * 50) + (t.bad ? 3000 : 0);

/** Messages discrets en bas de l'écran. Une erreur de saisie reste, elle, à côté du champ. */
class Toasts {
	list = $state<Toast[]>([]);
	#next = 0;

	say(text: string, bad = false) {
		// Le même message ne s'empile pas.
		const t = { id: ++this.#next, text, bad };
		this.list = [...this.list.filter((x) => x.text !== text), t].slice(-3);
		setTimeout(() => this.drop(t.id), stay(t));
	}
	drop = (id: number) => (this.list = this.list.filter((t) => t.id !== id));
}
export const toasts = new Toasts();
export const say = (text: string) => toasts.say(text);
export const complain = (text: string) => toasts.say(text, true);
