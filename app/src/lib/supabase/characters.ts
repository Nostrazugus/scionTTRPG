import { supabase } from './client.ts';
import { failure, french } from './failure.ts';
import type { CharacterRow, FicheData } from '#lib/fiche/types.ts';

/** Un personnage, s'il existe et que j'y ai accès (le mien, ou rendu visible à ma table). */
export async function getCharacter(id: string): Promise<CharacterRow | null> {
	const { data, error } = await supabase.from('characters').select('*').eq('id', id).maybeSingle();
	if (error) throw failure(error);
	return (data as CharacterRow | null) ?? null;
}

/** Pseudo du joueur à qui appartient la fiche, sur une table que nous partageons. */
export async function getOwnerName(ownerId: string): Promise<string> {
	const { data } = await supabase.from('table_members').select('display_name').eq('user_id', ownerId).limit(1);
	return data?.[0]?.display_name ?? '';
}

export type SaveResult = { updated_at: string } | 'changed';

/**
 * Enregistre ma fiche seulement si elle est restée telle que je l'ai lue (`knownDate`).
 * « changed » : aucune ligne modifiée, la fiche a bougé ailleurs ou la base a refusé.
 */
export async function saveCharacter(id: string, data: FicheData, knownDate: string | null): Promise<SaveResult> {
	const query = supabase
		.from('characters')
		.update({ data, name: data.personnage || '(Sans nom)', updated_at: new Date().toISOString() })
		.eq('id', id);
	const { data: rows, error, status } = await (knownDate ? query.eq('updated_at', knownDate) : query.is('updated_at', null)).select('updated_at');
	if (error) throw new SaveError(french(error), status === 0 || status >= 500);
	return rows?.[0] ?? 'changed';
}

export class SaveError extends Error {
	/** Vrai pour une panne passagère (réseau, serveur) : on réessaiera tout seul. */
	temporary: boolean;
	constructor(message: string, temporary: boolean) {
		super(message);
		this.temporary = temporary;
	}
}
