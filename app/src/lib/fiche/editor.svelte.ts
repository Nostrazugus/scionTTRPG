import { AutoSaver, type Version } from '#lib/autosave.svelte.ts';
import { getCharacter, saveCharacter } from '#lib/supabase/characters.ts';
import { explainClash } from './labels.ts';
import { prepareSheet, type Sheet } from './sheet.ts';
import type { CharacterRow, FicheData } from './types.ts';

const version = (row: CharacterRow): Version<FicheData> => ({ data: row.data, version: row.updated_at });

/** La fiche ouverte. */
export class SheetEditor extends AutoSaver<Sheet, FicheData> {
	readonly id: string;
	/** Fiche d'avant l'import, pour revenir en arrière. */
	beforeImport = $state.raw<FicheData | null>(null);

	constructor(row: CharacterRow, editable: boolean) {
		super(
			{
				key: `scion-v2-fiche:${row.id}`,
				read: async () => {
					const now = await getCharacter(row.id);
					return now && version(now);
				},
				write: async (data, from) => {
					const saved = await saveCharacter(row.id, data, from);
					return saved === 'changed' ? saved : saved.updated_at;
				},
				prepare: (raw) => prepareSheet(raw, row.name),
				what: 'cette fiche',
				updated: 'Fiche mise à jour : elle avait changé ailleurs.',
				explain: explainClash
			},
			version(row),
			editable
		);
		this.id = row.id;
	}

	/** Le fichier remplace les champs qu'il contient, comme sur la fiche d'origine. Le portrait reste celui de ce personnage. */
	importData(incoming: FicheData) {
		const before = $state.snapshot(this.data) as FicheData;
		this.beforeImport = before;
		this.data = prepareSheet({ ...before, ...incoming, portrait: before.portrait });
	}
	undoImport() {
		if (this.beforeImport) this.data = prepareSheet({ ...this.beforeImport, portrait: this.data.portrait });
		this.beforeImport = null;
	}
}
