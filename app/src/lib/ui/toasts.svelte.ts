import { sentence } from '#lib/supabase/failure.ts';

export interface Toast {
	id: number;
	text: string;
	bad: boolean;
	/** Bouton du message : une action, ou un lien. */
	label?: string;
	run?: () => void;
	href?: string;
	/** Un seul message de cette sorte à la fois : le nouveau prend la place de l'ancien. */
	kind?: string;
	/** Le message part sans que son bouton ait servi. */
	onend?: () => void;
}
/** Le temps de lire : plus long pour un message long ou une erreur. */
const stay = (t: Toast) => Math.min(12_000, 3000 + t.text.length * 50) + (t.bad ? 3000 : 0);
/** Le temps de se raviser. */
const UNDO_MS = 10_000;

/** Messages discrets en bas de l'écran. Une erreur de saisie reste, elle, à côté du champ. */
class Toasts {
	list = $state.raw<Toast[]>([]);
	#next = 0;

	#show(t: Omit<Toast, 'id'>, ms?: number): number {
		const made = { ...t, id: ++this.#next };
		const all = [...this.list, made];
		this.list = all.slice(-3);
		for (const old of all.slice(0, -3)) old.onend?.();
		if (ms) setTimeout(() => this.drop(made.id), ms);
		return made.id;
	}
	say(text: string, bad = false) {
		// Le même message ne s'empile pas.
		this.list = this.list.filter((x) => x.text !== text || x.run);
		const t = { id: 0, text, bad };
		this.#show(t, stay(t));
	}
	/** Un message avec une action, qui attend 10 secondes. */
	offer(t: { text: string; label: string; run: () => void; onend?: () => void; kind?: string }) {
		if (t.kind) this.list = this.list.filter((x) => x.kind !== t.kind);
		this.#show({ ...t, bad: false }, UNDO_MS);
	}
	/** Un message avec un lien, qui reste jusqu'à ce qu'on le retire. */
	pin(t: { text: string; label: string; href: string }): number {
		return this.#show({ ...t, bad: false });
	}
	drop = (id: number) => {
		const t = this.list.find((x) => x.id === id);
		this.list = this.list.filter((x) => x.id !== id);
		t?.onend?.();
	};
	use(t: Toast) {
		this.list = this.list.filter((x) => x.id !== t.id);
		t.run?.();
	}
	/** La page se ferme : ses suppressions deviennent définitives. */
	settle() {
		for (const t of this.list) if (t.run) this.drop(t.id);
	}
}
export const toasts = new Toasts();
export const say = (text: string) => toasts.say(text);
export const complain = (text: string) => toasts.say(sentence(text), true);
