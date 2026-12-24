import { getQuest, showQuest, type Quest, type QuestStep } from '#lib/supabase/tables.ts';
import type { Campaign } from './campaign.svelte.ts';
import { flat, onTable } from './registre.ts';

/** Pause après la dernière frappe avant de recopier la quête sur la Table. */
const DELAY = 800;
/** La base peut écrire la même date autrement : on compare l'instant. */
const same = (a: string | null, b: string) => (a ? Date.parse(a) : 0) === (b ? Date.parse(b) : 0);

/**
 * « Acte de groupe de la table » : le bloc « Quête de groupe » de la Table montre une quête du registre et suit
 * ses changements. Un texte écrit sur la Table par quelqu'un d'autre n'est jamais remplacé sans demander.
 */
export class GroupQuest {
	readonly #c: Campaign;
	/** Ce que la Table dit déjà, avant de le remplacer par la quête `id`. */
	asking = $state.raw<{ id: string; quest: Quest; steps: QuestStep[] } | null>(null);
	/** Texte écrit sur la Table depuis notre dernier passage. */
	crossed = $state.raw<Quest | null>(null);
	error = $state('');
	busy = $state(false);
	/** Un envoi à la fois, dans l'ordre. */
	#queue = Promise.resolve();

	constructor(c: Campaign) {
		this.#c = c;
	}

	/** La quête montrée sur la Table. */
	get id() {
		return this.#c.v2.groupe?.quete ?? '';
	}
	#shown(id = this.id) {
		const q = this.#c.get('quetes', id);
		return q && onTable(q);
	}

	/** À appeler dans un $effect : lit la quête montrée, donc se relance dès qu'elle change. */
	follow() {
		if (!JSON.stringify(this.#shown()) || this.#c.archived) return;
		const timer = setTimeout(this.push, DELAY);
		return () => clearTimeout(timer);
	}
	push = () => (this.#queue = this.#queue.then(() => this.#send()));
	async #send() {
		const c = this.#c;
		const link = c.v2.groupe;
		const want = this.#shown();
		if (!link || !want || c.archived || c.editor.status === 'conflict') return;
		try {
			const now = await getQuest(c.table.id);
			const free = same(now.quest.updated_at, link.date) || now.quest.body === want.body;
			const { saved, quest } = free ? await showQuest(c.table.id, c.me, want, now) : { saved: false, quest: now.quest };
			this.error = '';
			if (c.v2.groupe !== link) return;
			this.crossed = saved ? null : quest;
			if (saved) link.date = quest.updated_at ?? '';
		} catch (e) {
			this.error = `La Table ne montre pas encore tes changements : ${(e as Error).message}.`;
		}
	}

	/** Coche la case. Si la Table dit déjà autre chose, on le montre avant de le remplacer. */
	async choose(id: string) {
		this.busy = true;
		this.error = '';
		try {
			const now = await getQuest(this.#c.table.id);
			const ours = this.id && same(now.quest.updated_at, this.#c.v2.groupe!.date);
			if (!ours && (now.quest.body.trim() || now.steps.length) && now.quest.body !== this.#shown(id)?.body) this.asking = { id, ...now };
			else this.#link(id, now.quest);
		} catch (e) {
			this.error = `La Table n’a pas pu être lue : ${(e as Error).message}.`;
		}
		this.busy = false;
	}
	replace() {
		if (this.asking) this.#link(this.asking.id, this.asking.quest);
	}
	#link(id: string, over: Quest) {
		this.asking = this.crossed = null;
		this.#c.v2.groupe = { quete: id, date: over.updated_at ?? '' };
		// Les joueurs vont la lire.
		this.#c.get('quetes', id)!.cache = false;
	}
	/** Décoche la case : la Table garde ce qu'elle montre. */
	drop() {
		this.asking = this.crossed = null;
		this.error = '';
		this.#c.v2.groupe = null;
	}

	/** Remet le texte du registre sur la Table. */
	keepMine() {
		this.#settle();
		void this.push();
	}
	/** Le texte écrit sur la Table devient le résumé de la quête. */
	takeTheirs() {
		const q = this.#c.get('quetes', this.id);
		if (!q || !this.crossed) return;
		const [text, title] = [this.crossed.body, flat(q.titre)];
		q.resume = (text.startsWith(title) ? text.slice(title.length) : text).trim();
		this.#settle();
	}
	#settle() {
		const link = this.#c.v2.groupe;
		if (link && this.crossed) link.date = this.crossed.updated_at ?? '';
		this.crossed = null;
	}
}
