import { supabase } from './client.ts';
import type { CharacterRow } from '#lib/fiche/types.ts';

/** Une ligne rattachée à une entrée du Codex. `entry` est son adresse, `entry_name` sert à la retrouver si elle change. */
export interface Attached {
	entry: string;
	entry_name: string;
	body?: string;
}
export interface Report extends Attached {
	id: string;
	author_id: string;
	body: string;
	created_at: string;
}

export type Kind = 'codex_favorites' | 'codex_notes' | 'codex_house_rules' | 'codex_hidden';
/** À qui appartient la ligne : mon compte, ou une table. */
export interface Owner {
	column: 'user_id' | 'table_id';
	id: string;
}

/** Le script du lot 3 n'est pas encore passé : le Codex reste lisible, sans ces fonctions. */
export class NotInstalled extends Error {}

function check(error: { message: string; code?: string } | null) {
	if (!error) return;
	if (error.code === 'PGRST205' || error.code === '42P01') throw new NotInstalled(error.message);
	throw new Error(error.message);
}

export async function listAttached(kind: Kind, owner: Owner): Promise<Attached[]> {
	const cols = kind === 'codex_notes' || kind === 'codex_house_rules' ? 'entry, entry_name, body' : 'entry, entry_name';
	const { data, error } = await supabase.from(kind).select(cols).eq(owner.column, owner.id);
	check(error);
	return (data ?? []) as unknown as Attached[];
}

export async function saveAttached(kind: Kind, owner: Owner, row: Attached) {
	const { error } = await supabase
		.from(kind)
		.upsert(
			{ [owner.column]: owner.id, ...row, ...(row.body === undefined ? {} : { updated_at: new Date().toISOString() }) },
			{ onConflict: `${owner.column},entry` }
		);
	check(error);
}

export async function removeAttached(kind: Kind, owner: Owner, entry: string) {
	const { error } = await supabase.from(kind).delete().eq(owner.column, owner.id).eq('entry', entry);
	check(error);
}

/** Après un changement de nom dans le Sheet. */
export async function moveAttached(kind: Kind, owner: Owner, from: string, to: Attached) {
	const { error } = await supabase
		.from(kind)
		.update({ entry: to.entry, entry_name: to.entry_name })
		.eq(owner.column, owner.id)
		.eq('entry', from);
	check(error);
}

export async function sendReport(tableId: string, row: Attached & { body: string }) {
	const { error } = await supabase.from('codex_reports').insert({ table_id: tableId, ...row });
	check(error);
}

/** Remarques à corriger d'une table, pour son MJ. */
export async function listReports(tableId: string): Promise<Report[]> {
	const { data, error } = await supabase
		.from('codex_reports')
		.select('id, author_id, entry, entry_name, body, created_at')
		.eq('table_id', tableId)
		.eq('done', false)
		.order('created_at');
	check(error);
	return (data ?? []) as Report[];
}

export async function closeReport(id: string) {
	const { data, error } = await supabase.from('codex_reports').update({ done: true }).eq('id', id).select('id');
	check(error);
	if (!data?.length) throw new Error('la base a refusé la modification');
}

export async function listMyCharacters(userId: string): Promise<CharacterRow[]> {
	const { data, error } = await supabase.from('characters').select('*').eq('owner_id', userId).order('created_at');
	check(error);
	return (data ?? []) as CharacterRow[];
}
