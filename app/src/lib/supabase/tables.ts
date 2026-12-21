import { supabase } from './client.ts';
import type { CharacterRow } from '#lib/fiche/types.ts';

export interface TableRow {
	id: string;
	code: string;
	name: string;
	created_by: string;
}

/** Tables que j'ai rejointes (ou créées). */
export async function listMyTables(userId: string): Promise<TableRow[]> {
	const { data, error } = await supabase
		.from('table_members')
		.select('table_id, tables(id, code, name, created_by)')
		.eq('user_id', userId);
	if (error) throw new Error(error.message);
	return ((data ?? []) as unknown as { tables: TableRow | null }[])
		.map((r) => r.tables)
		.filter((t): t is TableRow => !!t)
		.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export async function getTableByCode(code: string): Promise<TableRow | null> {
	const { data, error } = await supabase.from('tables').select('*').eq('code', code).maybeSingle();
	if (error) throw new Error(error.message);
	return (data as TableRow | null) ?? null;
}

/** Rejoindre une table par son code, comme sur le site actuel. */
export async function joinTable(code: string, userId: string, displayName: string): Promise<TableRow> {
	const table = await getTableByCode(code.trim().toLowerCase());
	if (!table) throw new Error("Aucune table avec ce code. Vérifie l'orthographe.");
	const { error } = await supabase
		.from('table_members')
		.upsert({ table_id: table.id, user_id: userId, display_name: displayName }, { onConflict: 'table_id,user_id' });
	if (error) throw new Error(error.message);
	return table;
}

/** Créer une table (tu en deviens le MJ) et la rejoindre. */
export async function createTable(name: string, code: string, userId: string, displayName: string): Promise<TableRow> {
	const cleanCode = code.trim().toLowerCase().replace(/\s+/g, '-');
	const { data, error } = await supabase
		.from('tables')
		.insert({ code: cleanCode, name: name.trim(), created_by: userId })
		.select()
		.single();
	if (error) throw new Error(error.message.includes('duplicate') ? 'Ce code est déjà pris, choisis-en un autre.' : error.message);
	const table = data as TableRow;
	const res = await supabase.from('table_members').insert({ table_id: table.id, user_id: userId, display_name: displayName });
	if (res.error) throw new Error(res.error.message);
	return table;
}

export async function listMembers(tableId: string): Promise<string[]> {
	const { data, error } = await supabase.from('table_members').select('display_name').eq('table_id', tableId);
	if (error) throw new Error(error.message);
	return ((data ?? []) as { display_name: string | null }[]).map((m) => m.display_name || 'Joueur');
}

/** Personnages de la table que je peux voir : les miens, et ceux rendus visibles par les autres. */
export async function listTableCharacters(tableId: string): Promise<CharacterRow[]> {
	const { data, error } = await supabase.from('characters').select('*').eq('table_id', tableId).order('created_at');
	if (error) throw new Error(error.message);
	return (data ?? []) as CharacterRow[];
}
