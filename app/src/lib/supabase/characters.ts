import { supabase } from './client.ts';
import type { CharacterRow } from '#lib/fiche/types.ts';

/** Un personnage, s'il existe et que j'y ai accès (le mien, ou rendu visible à ma table). */
export async function getCharacter(id: string): Promise<CharacterRow | null> {
	const { data, error } = await supabase.from('characters').select('*').eq('id', id).maybeSingle();
	if (error) throw new Error(error.message);
	return (data as CharacterRow | null) ?? null;
}
