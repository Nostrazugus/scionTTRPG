import { untrack } from 'svelte';
import { SaveError } from '#lib/supabase/characters.ts';
import { sameContent } from './fiche/sheet.ts';
import { merge, type Clash, type Side } from './merge.ts';

/** Pause après la dernière frappe avant d'enregistrer. */
const DELAY = 500;
const RETRY = 15_000;

/** Contenu en base, et le repère (date ou numéro) qui dit s'il a changé depuis. */
export interface Version<R> {
	data: R | null;
	version: string | null;
}
/** Où et comment un document est rangé. */
export interface Source<D, R> {
	/** Nom du brouillon gardé dans ce navigateur. */
	key: string;
	read(): Promise<Version<R> | null>;
	/** N'écrit que si la base en est restée à `from` ; sinon « changed ». */
	write(data: D, from: string | null): Promise<string | 'changed'>;
	/** Forme complète, telle que l'écran la modifie. */
	prepare(raw: R | D | null): D;
	/** « cette fiche », « ce registre » : pour les messages. */
	what: string;
	/** Affiché quand une version plus récente vient d'être reprise. */
	updated: string;
	/**
	 * Deux versions changées en même temps sont réunies, et seuls les champs contradictoires, dits ici en toutes
	 * lettres, sont à choisir. Sans elle, il faut choisir une version entière.
	 */
	explain?(clash: Clash): Choice;
}
export interface Choice {
	what: string;
	mine: string;
	theirs: string;
}

/** Modifications pas encore enregistrées, gardées dans ce navigateur au cas où la page se ferme. */
interface Draft<D> {
	data: D;
	/** Version sur laquelle elles ont été faites. */
	from: string | null;
	/** Contenu de cette version, pour réunir les deux si elle a changé ailleurs. */
	base?: D;
}

export type SaveState = 'saved' | 'pending' | 'error' | 'conflict';

/**
 * Un document ouvert : ses données, modifiées directement par l'écran, et son enregistrement
 * automatique. Une version plus récente en base n'est jamais écrasée sans demander.
 */
export class AutoSaver<D extends object, R = D> {
	data: D = $state()!;
	status = $state<SaveState>('saved');
	error = $state('');
	/** Petit message passager (« Fiche mise à jour », « Fiche importée »). */
	notice = $state('');
	/** Conflit : les champs à choisir ; vide, c'est tout ou rien. */
	choices = $state.raw<(Choice & { key: string })[]>([]);

	/** Peut changer en cours de route : une table qu'on archive. */
	readonly #can: () => boolean;
	get editable() {
		return this.#can();
	}
	readonly #source: Source<D, R>;
	/** Contenu de la base tel que nous le connaissons, et le même une fois préparé. */
	#known: Version<R> & { prepared: string };
	/** Conflit : la version de la base, en attendant les choix. */
	#theirs: Version<R> | null = null;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#saving = false;
	#closed = false;

	constructor(source: Source<D, R>, first: Version<R>, editable: boolean | (() => boolean)) {
		this.#can = typeof editable === 'function' ? editable : () => editable;
		this.#source = source;
		const start = source.prepare(first.data);
		const draft = this.editable ? this.#readDraft() : null;
		const kept = draft && !sameContent(draft.data, first.data) ? draft : null;
		if (draft && !kept) this.#dropDraft();
		this.data = kept ? source.prepare(kept.data) : start;
		this.#known = { ...first, prepared: JSON.stringify(start) };
		if (!kept) return;
		if (kept.from === first.version) {
			this.notice = 'Tes dernières modifications, pas encore enregistrées, ont été retrouvées.';
			this.#schedule();
			return;
		}
		if (kept.base && source.explain) {
			this.#known = { data: kept.base as unknown as R, version: kept.from, prepared: JSON.stringify(kept.base) };
			if (this.#join(first)) {
				this.#schedule();
				return;
			}
		}
		this.status = 'conflict';
	}

	/** Réunit ce qui est à l'écran et la version de la base. Non s'il reste des champs à choisir. */
	#join(row: Version<R>): boolean {
		const { prepare, explain, what } = this.#source;
		const theirs = prepare(row.data);
		const { data, clashes } = merge(JSON.parse(this.#known.prepared) as D, $state.snapshot(this.data) as D, theirs);
		this.#show(data);
		this.choices = clashes.map((c) => ({ key: c.key, ...explain!(c) }));
		if (clashes.length) {
			this.#theirs = row;
			return false;
		}
		this.#known = { ...row, prepared: JSON.stringify(theirs) };
		this.notice = `${what[0].toUpperCase()}${what.slice(1)} avait aussi changé ailleurs : les deux versions ont été réunies.`;
		return true;
	}
	/** Remplace seulement les champs qui changent : le reste de l'écran ne bouge pas. */
	#show(next: D) {
		const now = $state.snapshot(this.data) as Record<string, unknown>;
		const data = this.data as Record<string, unknown>;
		const to = next as Record<string, unknown>;
		for (const k of new Set([...Object.keys(now), ...Object.keys(to)])) {
			if (!(k in to)) delete data[k];
			else if (!sameContent(now[k], to[k])) data[k] = to[k];
		}
	}
	/** Conflit : chaque champ prend la version choisie, sans perdre ce qui a été écrit entre-temps. */
	async settleChoices(sides: Record<string, Side>) {
		const row = this.#theirs;
		if (!row) return;
		const base = JSON.parse(this.#known.prepared) as D;
		const theirs = this.#source.prepare(row.data);
		const now = $state.snapshot(this.data) as D;
		this.#show(merge(base, now, theirs, (key) => sides[key] ?? 'mine').data);
		this.#theirs = null;
		this.choices = [];
		this.#known = { ...row, prepared: JSON.stringify(theirs) };
		this.status = 'pending';
		await this.save();
	}

	#load(v: Version<R>) {
		this.data = this.#source.prepare(v.data);
		this.#known = { ...v, prepared: JSON.stringify(this.data) };
	}

	/** À appeler dans un $effect : lit tout le document, donc se relance à chaque modification. */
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

	#readDraft(): Draft<D> | null {
		try {
			return JSON.parse(localStorage.getItem(this.#source.key) ?? 'null');
		} catch {
			return null;
		}
	}
	#keepDraft(json: string) {
		try {
			localStorage.setItem(this.#source.key, `{"from":${JSON.stringify(this.#known.version)},"data":${json}${this.#source.explain ? `,"base":${this.#known.prepared}` : ''}}`);
		} catch {
			// Navigateur plein ou navigation privée : l'enregistrement en base suffit.
		}
	}
	#dropDraft() {
		try {
			localStorage.removeItem(this.#source.key);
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
		// Ce qui attendait déjà part quand même.
		if (this.#saving || (!this.editable && this.status === 'saved') || this.status === 'conflict') return;
		const json = JSON.stringify(this.data);
		if (json === this.#known.prepared) return this.#settle();
		const data = JSON.parse(json) as D;
		const { write, read, what } = this.#source;
		let joined = false;
		this.#saving = true;
		this.status = 'pending';
		try {
			let version = await write(data, this.#known.version);
			if (version === 'changed') {
				const row = await read();
				if (!row) throw new SaveError(`${what} n'existe plus, ou tu n'y as plus accès.`, false);
				if (row.version === this.#known.version) throw new SaveError('la base a refusé la modification.', false);
				if (!sameContent(row.data, this.#known.data)) {
					// Réunies, elles repartent aussitôt ; sinon, le joueur choisit.
					if (this.#source.explain && this.#join(row)) joined = true;
					else this.status = 'conflict';
					return;
				}
				// Seul le repère a bougé, pas le contenu : rien à écraser.
				version = await write(data, row.version);
				if (version === 'changed') throw new SaveError(`${what} est en train de changer ailleurs.`, true);
			}
			this.#known = { data: data as unknown as R, version, prepared: json };
			this.#settle();
		} catch (e) {
			this.status = 'error';
			const temporary = !(e instanceof SaveError) || e.temporary;
			this.error = temporary ? 'connexion interrompue. Nouvel essai automatique.' : (e as Error).message;
			if (temporary && !this.#closed) this.#timer = setTimeout(() => void this.save(), RETRY);
		} finally {
			this.#saving = false;
			if (joined) {
				if (this.#closed) void this.save();
				else this.#schedule();
			}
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
		const row = await this.#source.read().catch(() => null);
		if (!row || this.status !== 'saved' || row.version === this.#known.version) return;
		if (sameContent(row.data, this.#known.data)) {
			this.#known.version = row.version;
			return;
		}
		this.#load(row);
		this.notice = this.#source.updated;
	}

	/** Conflit : abandonner mes dernières modifications et reprendre la version en base. */
	async takeTheirs() {
		const row = await this.#source.read().catch(() => null);
		if (!row) return void (this.notice = 'Connexion interrompue : réessaie dans un instant.');
		this.#load(row);
		this.#settle();
	}
	/** Conflit : garder ce que j'ai à l'écran, à la place de la version en base. */
	async keepMine() {
		const row = await this.#source.read().catch(() => null);
		if (!row) return void (this.notice = 'Connexion interrompue : réessaie dans un instant.');
		this.#known = { ...row, prepared: '' };
		this.status = 'pending';
		await this.save();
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
