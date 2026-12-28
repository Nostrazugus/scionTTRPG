import { listSends, markSend, watchSends, type Send, type SendStatus } from '#lib/supabase/sends.ts';
import { hasHurt, takeHurt } from './rules.ts';
import type { SheetEditor } from './editor.svelte.ts';
import type { HealthMark, Sheet } from './sheet.ts';
import { gain, xpLeft } from './xp.ts';

/** Range sur la fiche les Conditions envoyées qui n'y sont pas encore. Seul « C'est résolu » les retire pour de bon. */
export function receive(d: Sheet, sends: Send[]) {
	for (const s of [...sends].reverse()) {
		if (s.content.kind !== 'condition' || s.status === 'fini' || d.conditions.some((c) => c.mj?.id === s.id)) continue;
		const { name, effet, resolution } = s.content;
		d.conditions.push({ name, effet, resolution, check: true, mj: { id: s.id, vue: false } });
	}
}

/** Ce que le MJ a envoyé à la fiche ouverte. Le joueur seul le reçoit ; en lecture seule, rien ne bouge. */
export class Inbox {
	readonly #editor: SheetEditor;
	#sends = $state.raw<Send[]>([]);
	/** XP à prendre en compte, de la plus ancienne à la plus récente. Celle déjà notée sur la fiche porte le même identifiant. */
	xp = $derived(this.#sends.flatMap((s) => (s.content.kind === 'xp' && s.status !== 'fini' && !this.#noted(s.id) ? [{ id: s.id, ...s.content }] : [])).reverse());

	/** Blessures à cocher, de la plus ancienne à la plus récente. */
	hurts = $derived(this.#sends.flatMap((s) => (s.content.kind === 'blessure' && s.status !== 'fini' && !hasHurt(this.#editor.data, s.id) ? [{ id: s.id, ...s.content }] : [])).reverse());

	constructor(editor: SheetEditor) {
		this.#editor = editor;
	}
	#noted(id: string) {
		return this.#editor.data.xpGains.some((g) => g.id === id);
	}
	get data() {
		return this.#editor.data;
	}
	get fresh() {
		return this.#editor.editable ? this.#editor.data.conditions.filter((c) => c.mj && !c.mj.vue) : [];
	}
	start(): (() => void) | undefined {
		if (!this.#editor.editable) return;
		return watchSends({ character: this.#editor.id }, () => void this.load());
	}
	async load() {
		const sends = await listSends({ character: this.#editor.id }).catch(() => null);
		if (!sends) return;
		this.#sends = sends;
		receive(this.#editor.data, sends);
		for (const s of sends) if (s.content.kind === 'condition' && s.status === 'envoye') void markSend(s.id, 'recu').catch(() => {});
		this.#close();
	}
	/** L'XP notée ou la blessure cochée n'est « finie » qu'une fois la fiche enregistrée : une coupure ne la perd pas et ne la compte pas deux fois. */
	#close() {
		if (this.#editor.unsaved) return;
		for (const s of this.#sends) {
			if (s.status === 'fini') continue;
			const done = s.content.kind === 'xp' ? this.#noted(s.id) : s.content.kind === 'blessure' && hasHurt(this.#editor.data, s.id);
			if (done) void markSend(s.id, 'fini').then(() => this.#set(s.id, 'fini'), () => {});
		}
	}
	/** Le joueur a ouvert l'onglet Conditions. */
	seen() {
		for (const c of this.fresh) c.mj!.vue = true;
	}
	async #mark(id: string, status: SendStatus): Promise<boolean> {
		try {
			await markSend(id, status);
		} catch (e) {
			this.#editor.notice = `Pas enregistré : ${(e as Error).message}.`;
			void this.load();
			return false;
		}
		this.#set(id, status);
		return true;
	}
	#set(id: string, status: SendStatus) {
		this.#sends = this.#sends.map((s) => (s.id === id ? { ...s, status } : s));
	}
	async resolve(id: string) {
		if (!(await this.#mark(id, 'fini'))) return;
		const d = this.#editor.data;
		const done = d.conditions.find((c) => c.mj?.id === id);
		d.conditions = d.conditions.filter((c) => c !== done);
		this.#editor.notice = `« ${done?.name} » est résolue.`;
	}
	/** Coche une case de santé pour cette blessure. `mark` absent : le joueur l'a déjà fait lui-même. */
	async hurt(id: string, mark?: HealthMark) {
		const h = this.hurts.find((x) => x.id === id);
		if (!h) return;
		if (!mark) return void (await this.#mark(id, 'fini'));
		// « Reçue » d'abord : le MJ ne peut plus l'annuler pendant qu'elle se coche.
		if (!(await this.#mark(id, 'recu'))) return;
		takeHurt(this.#editor.data, mark, h);
		this.#editor.notice = `${h.sante} : case cochée, Blessure ajoutée à tes Conditions.`;
		await this.#editor.save();
		this.#close();
	}
	/** `add` : ajoutée au total ; sinon le joueur l'avait déjà comptée. */
	async take(id: string, amount: number, label: string, add: boolean) {
		// « Reçue » d'abord : le MJ ne peut plus l'annuler pendant qu'elle s'ajoute.
		if (!(await this.#mark(id, 'recu')) || this.#noted(id)) return;
		const d = this.#editor.data;
		gain(d, label, amount, !add, new Date(), id);
		this.#editor.notice = add ? `${amount} XP ajoutés : total ${d.xpTotale}, reste ${xpLeft(d)}.` : 'XP notée, ton total n’a pas changé.';
		await this.#editor.save();
		this.#close();
	}
}
