import { characterName, type CharacterRow, type FicheData } from './types.ts';

/** Copie de mes fiches sur cet appareil, pour les relire sans réseau. */
const PREFIX = 'scion-copie-fiche:';

export interface SheetCopy {
	row: CharacterRow;
	/** Quand la copie a été prise. */
	at: string;
}

export function keepCopy(row: CharacterRow) {
	try {
		localStorage.setItem(PREFIX + row.id, JSON.stringify({ row, at: new Date().toISOString() } satisfies SheetCopy));
	} catch {
		// Navigateur plein ou navigation privée : on se passe de la copie.
	}
}

function read(key: string): SheetCopy | null {
	try {
		const saved = JSON.parse(localStorage.getItem(key) ?? 'null') as SheetCopy | null;
		return saved?.row?.id ? saved : null;
	} catch {
		return null;
	}
}

/** Ma fiche, avec les modifications faites ici et pas encore envoyées. */
export function readCopy(id: string, userId: string): SheetCopy | null {
	const copy = read(PREFIX + id);
	if (copy?.row.owner_id !== userId) return null;
	try {
		const draft = JSON.parse(localStorage.getItem(`scion-v2-fiche:${id}`) ?? 'null') as { data?: FicheData } | null;
		if (draft?.data) copy.row.data = draft.data;
	} catch {
		// Brouillon illisible : la copie suffit.
	}
	return copy;
}

export function listCopies(userId: string): { id: string; name: string }[] {
	return keys()
		.map(read)
		.filter((c) => c?.row.owner_id === userId)
		.map((c) => ({ id: c!.row.id, name: characterName(c!.row) }))
		.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

/** À la déconnexion : rien ne reste lisible sur un appareil partagé. */
export function dropCopies() {
	for (const k of keys()) localStorage.removeItem(k);
}

function keys(): string[] {
	try {
		return Object.keys(localStorage).filter((k) => k.startsWith(PREFIX));
	} catch {
		return [];
	}
}
