import type { Version } from '#lib/autosave.svelte.ts';
import type { RawRegistre, Registre } from '#lib/registre/registre.ts';
import { SaveError } from './characters.ts';
import { supabase } from './client.ts';
import { failure, french } from './failure.ts';

/** Le registre d'une table ; vide s'il n'a jamais été écrit. La base ne le donne qu'au MJ. */
export async function getRegistre(tableId: string): Promise<Version<RawRegistre>> {
	const { data, error } = await supabase.from('registres_mj').select('data, rev').eq('table_id', tableId).maybeSingle();
	if (error) throw failure(error);
	return data ? { data: data.data as RawRegistre, version: String(data.rev) } : { data: null, version: null };
}

/** Même numérotation que l'ancien site : chacun voit que l'autre a écrit. */
export async function saveRegistre(tableId: string, data: Registre, from: string | null): Promise<string | 'changed'> {
	const rev = Number(from ?? 0) + 1;
	const row = { data, rev, updated_at: new Date().toISOString() };
	const table = supabase.from('registres_mj');
	const { data: rows, error, status } = await (from === null ? table.insert({ table_id: tableId, ...row }) : table.update(row).eq('table_id', tableId).eq('rev', Number(from))).select('rev');
	// Il vient d'être créé ailleurs.
	if (error?.code === '23505') return 'changed';
	if (error) throw new SaveError(french(error), status === 0 || status >= 500);
	return rows?.[0] ? String(rows[0].rev) : 'changed';
}

export interface Article {
	id: string;
	title: string | null;
	body: string | null;
	session_number: number | null;
	author_id: string;
	signed_as: string | null;
	created_at: string;
}
export async function listArticles(tableId: string): Promise<Article[]> {
	const { data, error } = await supabase
		.from('journal_entries')
		.select('id, title, body, session_number, author_id, signed_as, created_at')
		.eq('table_id', tableId)
		.order('created_at', { ascending: false });
	if (error) throw failure(error);
	return (data ?? []) as Article[];
}

/** Date de dernière modification de chaque fiche : pour ne relire que lorsqu'il y a du nouveau. */
export async function sheetDates(ids: string[]): Promise<string> {
	const { data, error } = await supabase.from('characters').select('id, updated_at').in('id', ids).order('id');
	if (error) throw failure(error);
	return JSON.stringify(data);
}
