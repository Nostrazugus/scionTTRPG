import { characterName, of, type CharacterRow } from '#lib/fiche/types.ts';
import { listMyTables, type TableRow } from '#lib/supabase/tables.ts';
import {
	closeReport,
	listAttached,
	listReports,
	moveAttached,
	NotInstalled,
	removeAttached,
	saveAttached,
	sendReport,
	type Attached,
	type Kind,
	type Owner,
	type Report
} from '#lib/supabase/codex.ts';
import { complain, toasts } from '#lib/ui/toasts.svelte.ts';
import type { Codex, Entry } from './catalog.ts';

const TABLE = 'scion-codex-table';
const RECENT = 'scion-codex-recents';
const LAST = 'scion-codex-dernieres';

const read = (key: string) => {
	try {
		return localStorage.getItem(key) ?? '';
	} catch {
		return '';
	}
};
const write = (key: string, value: string) => {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Navigation privée : le choix reste le temps de la visite.
	}
};

function readRecent(): { id: string; name: string }[] {
	try {
		const saved: unknown = JSON.parse(read(RECENT) || '[]');
		return Array.isArray(saved) ? saved.filter((x) => typeof x?.id === 'string' && typeof x?.name === 'string').slice(0, 20) : [];
	} catch {
		return [];
	}
}

/** Dernière entrée ouverte dans chaque onglet. */
function readLast(): Record<string, string> {
	try {
		const saved: unknown = JSON.parse(read(LAST) || '{}');
		return saved && typeof saved === 'object' ? (saved as Record<string, string>) : {};
	} catch {
		return {};
	}
}

type Rows = Record<string, Attached>;
const byEntry = (rows: Attached[]): Rows => Object.fromEntries(rows.map((r) => [r.entry, r]));

export const KIND_LABELS: Record<Kind, string> = {
	codex_favorites: 'Favori',
	codex_notes: 'Note',
	codex_house_rules: 'Règle maison',
	codex_hidden: 'Entrée masquée'
};

/** Ce que le Codex sait du joueur connecté : favoris, notes, personnage, et réglages de sa table. */
class CodexAccount {
	userId = $state('');
	/** Faux tant que le script Supabase du lot 3 n'est pas passé. */
	installed = $state(true);
	error = $state('');
	/** Table demandée à l'ouverture. */
	#asked = '';
	#filling = false;

	/** Celui de la barre du haut, qui le tient à jour. */
	character = $state.raw<CharacterRow | undefined>();
	tables: TableRow[] = $state.raw([]);
	tableId = $state('');
	recent = $state.raw(readRecent());
	last = $state.raw(readLast());

	rows: Record<Kind, Rows> = $state({ codex_favorites: {}, codex_notes: {}, codex_house_rules: {}, codex_hidden: {} });
	reports: Report[] = $state.raw([]);

	/** « de Brann », « d’Aliénor » : quand la fiche est celle d'un autre joueur (le MJ les lit toutes). */
	whose = $derived(this.character && this.character.owner_id !== this.userId ? of(characterName(this.character)) : '');
	table = $derived(this.tables.find((t) => t.id === this.tableId));
	isMj = $derived(!!this.table && this.table.created_by === this.userId);

	#owner(kind: Kind): Owner {
		return kind === 'codex_favorites' || kind === 'codex_notes' ? { column: 'user_id', id: this.userId } : { column: 'table_id', id: this.tableId };
	}

	/** Lecture qui n'empêche jamais d'ouvrir le Codex. Vrai si elle a marché. */
	async #try(fn: () => Promise<boolean | void>): Promise<boolean> {
		try {
			return (await fn()) ?? true;
		} catch (e) {
			if (e instanceof NotInstalled) {
				this.installed = false;
				return true;
			}
			this.error = `Favoris, notes ou réglages non chargés : ${(e as Error).message}.`;
			return false;
		}
	}

	async load(userId: string, tableId: string) {
		this.userId = userId;
		this.error = '';
		this.tables = [];
		this.tableId = '';
		this.reports = [];
		this.rows = { codex_favorites: {}, codex_notes: {}, codex_house_rules: {}, codex_hidden: {} };
		this.#asked = tableId;
		if (userId) await this.#fill(userId);
	}
	/** À appeler dans un $effect : ce qui n'a pas pu être lu l'est au retour du réseau, sans vider l'écran. */
	follow(): () => void {
		const retry = () => {
			if (this.error && this.userId && !this.#filling && navigator.onLine && document.visibilityState === 'visible') void this.#fill(this.userId);
		};
		const timer = setInterval(retry, 15_000);
		addEventListener('online', retry);
		document.addEventListener('visibilitychange', retry);
		return () => {
			clearInterval(timer);
			removeEventListener('online', retry);
			document.removeEventListener('visibilitychange', retry);
		};
	}
	async #fill(userId: string) {
		const mine = () => this.userId === userId;
		this.#filling = true;
		const done = await Promise.all([
			this.#try(async () => {
				const list = await listMyTables(userId);
				if (!mine()) return;
				this.tables = list;
				const wanted = this.tableId || this.#asked || read(TABLE);
				return this.setTable((list.find((t) => t.id === wanted || t.code === wanted) ?? (list.length === 1 ? list[0] : undefined))?.id ?? '');
			}),
			this.#try(async () => {
				const [favorites, notes] = await Promise.all((['codex_favorites', 'codex_notes'] as const).map((k) => listAttached(k, { column: 'user_id', id: userId })));
				if (!mine()) return;
				this.rows.codex_favorites = byEntry(favorites);
				this.rows.codex_notes = byEntry(notes);
			})
		]);
		this.#filling = false;
		if (mine() && done.every(Boolean)) this.error = '';
	}

	/** Table demandée par l'adresse (code ou identifiant), une fois les tables connues. */
	async useTable(asked: string) {
		const t = this.tables.find((x) => x.id === asked || x.code === asked);
		if (!t) this.#asked = asked;
		else if (t.id !== this.tableId) await this.setTable(t.id);
	}

	async setTable(id: string): Promise<boolean> {
		if (id !== this.tableId) {
			this.rows.codex_house_rules = {};
			this.rows.codex_hidden = {};
			this.reports = [];
		}
		this.tableId = id;
		write(TABLE, id);
		if (!id) return true;
		return this.#try(async () => {
			const [rules, hidden, reports] = await Promise.all([
				listAttached('codex_house_rules', { column: 'table_id', id }),
				listAttached('codex_hidden', { column: 'table_id', id }),
				this.isMj ? listReports(id) : []
			]);
			// Une autre table a pu être choisie entre-temps.
			if (this.tableId !== id) return;
			this.rows.codex_house_rules = byEntry(rules);
			this.rows.codex_hidden = byEntry(hidden);
			this.reports = reports;
		});
	}

	visited(e: Entry) {
		if (this.last[e.tab] !== e.id) {
			this.last = { ...this.last, [e.tab]: e.id };
			write(LAST, JSON.stringify(this.last));
		}
		if (this.recent[0]?.id === e.id) return;
		this.recent = [{ id: e.id, name: e.name }, ...this.recent.filter((r) => r.id !== e.id)].slice(0, 20);
		write(RECENT, JSON.stringify(this.recent));
	}

	has(kind: Kind, id: string): boolean {
		return !!this.rows[kind][id];
	}

	/** Favori ou entrée masquée : affiché tout de suite, annulé si la base refuse. */
	async toggle(kind: 'codex_favorites' | 'codex_hidden', e: Entry) {
		const owner = this.#owner(kind);
		const row = { entry: e.id, entry_name: e.name };
		const had = this.rows[kind][e.id];
		if (had) delete this.rows[kind][e.id];
		else this.rows[kind][e.id] = row;
		try {
			await (had ? removeAttached(kind, owner, e.id) : saveAttached(kind, owner, row));
		} catch (err) {
			if (had) this.rows[kind][e.id] = had;
			else delete this.rows[kind][e.id];
			throw err;
		}
	}

	/** Note ou règle maison ; un texte vide la retire. */
	async write(kind: 'codex_notes' | 'codex_house_rules', e: Entry, text: string) {
		const owner = this.#owner(kind);
		const body = text.trim();
		if (body) {
			const row = { entry: e.id, entry_name: e.name, body };
			await saveAttached(kind, owner, row);
			this.rows[kind][e.id] = row;
		} else {
			await removeAttached(kind, owner, e.id);
			delete this.rows[kind][e.id];
		}
	}

	report(e: Entry, body: string) {
		return sendReport(this.tableId, { entry: e.id, entry_name: e.name, body: body.trim() });
	}
	async refreshReports() {
		if (this.isMj) this.reports = await listReports(this.tableId);
	}
	async fixed(r: Report) {
		await closeReport(r.id);
		this.reports = this.reports.filter((x) => x.id !== r.id);
	}

	/** Éléments dont l'entrée a changé de nom ou disparu du Sheet ; ceux de la table, pour son MJ seulement. */
	lost(codex: Codex): { kind: Kind; row: Attached }[] {
		const kinds: Kind[] = this.isMj ? ['codex_favorites', 'codex_notes', 'codex_house_rules', 'codex_hidden'] : ['codex_favorites', 'codex_notes'];
		return kinds.flatMap((kind) => Object.values(this.rows[kind]).filter((row) => !codex.entries.has(row.entry)).map((row) => ({ kind, row })));
	}
	async reattach(kind: Kind, row: Attached, to: Entry) {
		if (this.rows[kind][to.id]) {
			if (row.body !== undefined) throw new Error(`« ${to.name} » a déjà un texte. Copie celui-ci dedans, puis supprime-le ici.`);
			return this.forget(kind, row);
		}
		const next = { ...row, entry: to.id, entry_name: to.name };
		await moveAttached(kind, this.#owner(kind), row.entry, next);
		delete this.rows[kind][row.entry];
		this.rows[kind][to.id] = next;
	}
	async forget(kind: Kind, row: Attached) {
		await removeAttached(kind, this.#owner(kind), row.entry);
		delete this.rows[kind][row.entry];
	}
	/** Supprime, puis laisse dix secondes pour se raviser. */
	async remove(kind: Kind, row: Attached) {
		const owner = this.#owner(kind);
		await this.forget(kind, row);
		const back = async () => {
			await saveAttached(kind, owner, row);
			if (this.#owner(kind).id === owner.id) this.rows[kind][row.entry] = row;
		};
		toasts.offer({
			text: `Supprimé : ${KIND_LABELS[kind].toLowerCase()} « ${row.entry_name} »`,
			label: 'Annuler',
			run: () => void back().catch((e: Error) => complain(`Non rétabli : ${e.message}.`))
		});
	}
}

export const account = new CodexAccount();
