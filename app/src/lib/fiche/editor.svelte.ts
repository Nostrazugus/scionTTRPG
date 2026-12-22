import { untrack } from 'svelte';
import { getCharacter, saveCharacter, SaveError } from '#lib/supabase/characters.ts';
import { prepareSheet, sameContent, type Sheet } from './sheet.ts';
import type { CharacterRow, FicheData } from './types.ts';

/** Pause après la dernière frappe avant d'enregistrer. */
const DELAY = 500;
const RETRY = 15_000;

/** Modifications pas encore enregistrées, gardées dans ce navigateur au cas où la page se ferme. */
interface Draft {
	data: FicheData;
	/** Version de la fiche sur laquelle elles ont été faites. */
	from: string | null;
}
const draftKey = (id: string) => `scion-v2-fiche:${id}`;
function readDraft(id: string): Draft | null {
	try {
		return JSON.parse(localStorage.getItem(draftKey(id)) ?? 'null');
	} catch {
		return null;
	}
}

export type SaveState = 'saved' | 'pending' | 'error' | 'conflict';

/**
 * La fiche ouverte : ses données, modifiées directement par les sections, et son enregistrement
 * automatique. Une version plus récente en base n'est jamais écrasée sans demander.
 */
export class SheetEditor {
	data: Sheet = $state(prepareSheet(null));
	status = $state<SaveState>('saved');
	error = $state('');
	/** Petit message passager (« Fiche mise à jour », « Fiche importée »). */
	notice = $state('');
	/** Fiche d'avant l'import, pour revenir en arrière. */
	beforeImport = $state.raw<FicheData | null>(null);

	readonly id: string;
	readonly editable: boolean;
	#row: CharacterRow;
	/** Contenu de la base tel que nous le connaissons, et le même une fois préparé. */
	#known: { data: FicheData | null; date: string | null; prepared: string };
	#timer: ReturnType<typeof setTimeout> | undefined;
	#saving = false;
	#closed = false;

	constructor(row: CharacterRow, editable: boolean) {
		this.id = row.id;
		this.editable = editable;
		this.#row = row;
		this.#known = this.#load(row);
		const draft = editable ? readDraft(row.id) : null;
		if (!draft) return;
		if (sameContent(draft.data, row.data)) {
			this.#dropDraft();
			return;
		}
		this.data = prepareSheet(draft.data);
		if (draft.from === row.updated_at) {
			this.notice = 'Tes dernières modifications, pas encore enregistrées, ont été retrouvées.';
			this.#schedule();
		} else this.status = 'conflict';
	}

	#load(row: CharacterRow) {
		this.#row = row;
		this.data = prepareSheet(row.data, row.name);
		return { data: row.data, date: row.updated_at, prepared: JSON.stringify(this.data) };
	}

	/** À appeler dans un $effect : lit toute la fiche, donc se relance à chaque modification. */
	watch() {
		const now = JSON.stringify(this.data);
		untrack(() => this.#changed(now));
	}

	#changed(now: string) {
		if (!this.editable) return;
		if (now === this.#known.prepared) {
			// Rien de neuf, ou retour à la version enregistrée.
			if (this.status !== 'conflict' && !this.#saving) this.#settle();
			return;
		}
		this.#keepDraft(now);
		if (this.status !== 'conflict') this.#schedule();
	}

	#keepDraft(json: string) {
		try {
			localStorage.setItem(draftKey(this.id), `{"from":${JSON.stringify(this.#known.date)},"data":${json}}`);
		} catch {
			// Navigateur plein ou navigation privée : l'enregistrement en base suffit.
		}
	}
	#dropDraft() {
		try {
			localStorage.removeItem(draftKey(this.id));
		} catch {
			// Rien à retirer.
		}
	}

	/** Écran et base sont d'accord. */
	#settle() {
		clearTimeout(this.#timer);
		this.status = 'saved';
		this.error = '';
		this.#dropDraft();
	}

	#schedule() {
		if (this.status !== 'error') this.status = 'pending';
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => void this.save(), DELAY);
	}

	async save(): Promise<void> {
		clearTimeout(this.#timer);
		// L'enregistrement en cours reprendra tout seul ce qui a changé entre-temps.
		if (this.#saving || !this.editable || this.status === 'conflict') return;
		const json = JSON.stringify(this.data);
		if (json === this.#known.prepared) return this.#settle();
		const data = JSON.parse(json) as FicheData;
		this.#saving = true;
		this.status = 'pending';
		try {
			let result = await saveCharacter(this.id, data, this.#known.date);
			if (result === 'changed') {
				const row = await getCharacter(this.id);
				if (!row) throw new SaveError("cette fiche n'existe plus, ou tu n'y as plus accès.", false);
				if (row.updated_at === this.#known.date) throw new SaveError('la base a refusé la modification.', false);
				if (!sameContent(row.data, this.#known.data)) {
					this.#row = row;
					this.status = 'conflict';
					return;
				}
				// Seule la date a bougé, pas le contenu : rien à écraser.
				result = await saveCharacter(this.id, data, row.updated_at);
				if (result === 'changed') throw new SaveError('la fiche est en train de changer ailleurs.', true);
			}
			this.#known = { data, date: result.updated_at, prepared: json };
			this.#settle();
		} catch (e) {
			this.status = 'error';
			const temporary = !(e instanceof SaveError) || e.temporary;
			this.error = temporary ? 'connexion interrompue. Nouvel essai automatique.' : (e as Error).message;
			if (temporary && !this.#closed) this.#timer = setTimeout(() => void this.save(), RETRY);
		} finally {
			this.#saving = false;
		}
		if ((this.status as SaveState) !== 'saved') return;
		const now = JSON.stringify(this.data);
		if (now === json) return;
		this.#keepDraft(now);
		if (this.#closed) await this.save();
		else this.#schedule();
	}

	/** Au retour sur la page : reprendre la dernière version si rien n'attend ici. */
	async refresh() {
		if (this.status === 'error') return this.save();
		if (this.status !== 'saved') return;
		const row = await getCharacter(this.id).catch(() => null);
		if (!row || this.status !== 'saved' || row.updated_at === this.#known.date) return;
		if (sameContent(row.data, this.#known.data)) {
			this.#known.date = row.updated_at;
			return;
		}
		this.#known = this.#load(row);
		this.notice = 'Fiche mise à jour : elle avait changé ailleurs.';
	}

	/** Conflit : abandonner mes dernières modifications et reprendre la version en base. */
	async takeTheirs() {
		const row = (await getCharacter(this.id).catch(() => null)) ?? this.#row;
		this.#known = this.#load(row);
		this.#settle();
	}
	/** Conflit : garder ce que j'ai à l'écran, à la place de la version en base. */
	async keepMine() {
		const row = (await getCharacter(this.id).catch(() => null)) ?? this.#row;
		this.#known = { data: row.data, date: row.updated_at, prepared: '' };
		this.status = 'pending';
		await this.save();
	}

	/** Le fichier remplace les champs qu'il contient, comme sur la fiche d'origine. */
	importData(incoming: FicheData) {
		const before = $state.snapshot(this.data) as FicheData;
		this.beforeImport = before;
		this.data = prepareSheet({ ...before, ...incoming });
	}
	undoImport() {
		if (this.beforeImport) this.data = prepareSheet(this.beforeImport);
		this.beforeImport = null;
	}

	/** Des modifications attendent encore (la fermeture de l'onglet prévient). */
	get unsaved() {
		return this.status !== 'saved';
	}
	close() {
		this.#closed = true;
		void this.save();
	}
}
