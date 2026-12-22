import type { Track } from '#lib/initiative/initiative.ts';
import { supabase } from './client.ts';

/** `track` est vide quand il n'y a pas de combat ; `at` départage deux versions. */
export interface Saved {
	track: Track | null;
	at: number;
}
interface Row {
	track: Track | null;
	updated_at: string;
}
const toSaved = (r: Row): Saved => ({ track: r.track, at: Date.parse(r.updated_at) });
/** PGRST205 : table inconnue. */
const failure = (e: { code?: string; message: string }) => new Error(e.code === 'PGRST205' ? 'le script Supabase de l’initiative n’a pas encore été lancé' : e.message);
/** Le MJ lit la piste complète ; les joueurs, une copie où la base a remplacé les noms cachés par « PNJ ». */
const source = (mj: boolean) => (mj ? 'initiative_mj' : 'initiative_players');

export async function getTrack(tableId: string, mj: boolean): Promise<Saved | null> {
	const { data, error } = await supabase.from(source(mj)).select('track, updated_at').eq('table_id', tableId).maybeSingle();
	if (error) throw failure(error);
	return data ? toSaved(data as Row) : null;
}

/** Réservé au MJ de la table. */
export async function saveTrack(tableId: string, track: Track | null): Promise<Saved> {
	const changed = await supabase.from('initiative_mj').update({ track }).eq('table_id', tableId).select('track, updated_at').maybeSingle();
	if (changed.error) throw failure(changed.error);
	if (changed.data) return toSaved(changed.data as Row);
	const { data, error } = await supabase.from('initiative_mj').insert({ table_id: tableId, track }).select('track, updated_at').single();
	if (error) throw failure(error);
	return toSaved(data as Row);
}

export function watchTrack(tableId: string, mj: boolean, onchange: (s: Saved) => void, onready: () => void): () => void {
	const channel = supabase
		.channel(`initiative:${tableId}:${crypto.randomUUID()}`)
		.on('postgres_changes', { event: 'INSERT', schema: 'public', table: source(mj), filter: `table_id=eq.${tableId}` }, (p) => onchange(toSaved(p.new as Row)))
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: source(mj), filter: `table_id=eq.${tableId}` }, (p) => onchange(toSaved(p.new as Row)))
		.subscribe((status) => status === 'SUBSCRIBED' && onready());
	return () => void supabase.removeChannel(channel);
}
