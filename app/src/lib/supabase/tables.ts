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

export interface Member {
	user_id: string;
	display_name: string;
}

export async function listMembers(tableId: string): Promise<Member[]> {
	const { data, error } = await supabase.from('table_members').select('user_id, display_name').eq('table_id', tableId);
	if (error) throw new Error(error.message);
	return ((data ?? []) as { user_id: string; display_name: string | null }[]).map((m) => ({
		user_id: m.user_id,
		display_name: m.display_name || 'Joueur'
	}));
}

/** Personnages de la table que je peux voir : les miens, et ceux rendus visibles par les autres. */
export async function listTableCharacters(tableId: string): Promise<CharacterRow[]> {
	const { data, error } = await supabase.from('characters').select('*').eq('table_id', tableId).order('created_at');
	if (error) throw new Error(error.message);
	return (data ?? []) as CharacterRow[];
}

/** Échec si la base n'a modifié aucune ligne (droits insuffisants, ligne déjà supprimée…). */
function ensureChanged(res: { error: { message: string } | null; data: unknown[] | null }, what: string) {
	if (res.error) throw new Error(res.error.message);
	if (!res.data || res.data.length === 0) throw new Error(`la base a refusé ${what}`);
}

/** Nouveau personnage, visible par défaut (choix d'Hugues). */
export async function createCharacter(tableId: string, ownerId: string, name: string): Promise<CharacterRow> {
	const { data, error } = await supabase
		.from('characters')
		.insert({ table_id: tableId, owner_id: ownerId, name: name.trim() || 'Nouveau Scion', visible: true, data: {} })
		.select()
		.single();
	if (error) throw new Error(error.message);
	return data as CharacterRow;
}

export async function setCharacterVisible(id: string, visible: boolean) {
	ensureChanged(await supabase.from('characters').update({ visible }).eq('id', id).select('id'), 'la modification');
}

export async function deleteCharacter(id: string) {
	ensureChanged(await supabase.from('characters').delete().eq('id', id).select('id'), 'la suppression');
}

/** Quitter la table : mes personnages y restent, mais masqués aux autres joueurs. */
export async function leaveTable(tableId: string, userId: string) {
	const hide = await supabase.from('characters').update({ visible: false }).eq('table_id', tableId).eq('owner_id', userId);
	if (hide.error) throw new Error(hide.error.message);
	ensureChanged(
		await supabase.from('table_members').delete().eq('table_id', tableId).eq('user_id', userId).select('table_id'),
		'le départ de la table'
	);
}

export async function renameTable(tableId: string, name: string) {
	ensureChanged(await supabase.from('tables').update({ name: name.trim() }).eq('id', tableId).select('id'), 'le changement de nom');
}

/** Nouveau code d'invitation : l'ancien cesse de marcher. */
export async function changeTableCode(tableId: string, code: string): Promise<string> {
	const clean = code.trim().toLowerCase().replace(/\s+/g, '-');
	const res = await supabase.from('tables').update({ code: clean }).eq('id', tableId).select('id');
	if (res.error?.message.includes('duplicate')) throw new Error('Ce code est déjà pris, choisis-en un autre.');
	ensureChanged(res, 'le changement de code');
	return clean;
}

/** Pseudo propre à cette table. */
export async function setTablePseudo(tableId: string, userId: string, name: string) {
	ensureChanged(
		await supabase.from('table_members').update({ display_name: name.trim() }).eq('table_id', tableId).eq('user_id', userId).select('table_id'),
		'le changement de pseudo'
	);
}

export interface JournalPreview {
	id: string;
	title: string | null;
	author_id: string;
	signed_as: string | null;
	session_number: number | null;
	created_at: string;
	isNew: boolean;
	newComments: number;
}

/**
 * Les 3 derniers articles du Journal, avec les mêmes mentions « Nouveau » que le Journal :
 * depuis la dernière visite du Journal enregistrée dans ce navigateur.
 */
export async function latestJournal(tableId: string, userId: string): Promise<JournalPreview[]> {
	const { data, error } = await supabase
		.from('journal_entries')
		.select('id, title, author_id, signed_as, session_number, created_at, journal_comments(author_id, created_at)')
		.eq('table_id', tableId)
		.order('created_at', { ascending: false })
		.limit(3);
	if (error) throw new Error(error.message);
	let since: number | null = null;
	try {
		const prev = localStorage.getItem('scionJournal:lastVisit:' + tableId);
		const ms = prev ? new Date(prev).getTime() : NaN;
		since = isNaN(ms) ? null : ms;
	} catch {
		since = null;
	}
	const after = (iso: string) => since !== null && new Date(iso).getTime() > since;
	type Raw = Omit<JournalPreview, 'isNew' | 'newComments'> & { journal_comments: { author_id: string; created_at: string }[] | null };
	return ((data ?? []) as Raw[]).map(({ journal_comments, ...e }) => ({
		...e,
		isNew: e.author_id !== userId && after(e.created_at),
		newComments: (journal_comments ?? []).filter((c) => c.author_id !== userId && after(c.created_at)).length
	}));
}
