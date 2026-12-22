import type { RawRegistre } from '#lib/registre/registre.ts';
import { supabase } from './client.ts';

/** jour : avant la première modification de la journée ; seance : au clic sur « Jouer » ; retour : avant un retour en arrière ; nommee : gardée à la main. */
export type VersionKind = 'jour' | 'seance' | 'retour' | 'nommee';
export interface KeptVersion {
	id: string;
	kind: VersionKind;
	label: string;
	created_at: string;
}
/** PGRST205 : table inconnue ; PGRST202 : fonction inconnue. */
const failure = (e: { code?: string; message: string }) => new Error(e.code === 'PGRST205' || e.code === 'PGRST202' ? 'le script Supabase des versions n’a pas encore été lancé' : e.message);

/** De la plus récente à la plus ancienne. La base ne les donne qu'au MJ. */
export async function listVersions(tableId: string): Promise<KeptVersion[]> {
	const { data, error } = await supabase.from('registre_versions').select('id, kind, label, created_at').eq('table_id', tableId).order('created_at', { ascending: false });
	if (error) throw failure(error);
	return (data ?? []) as KeptVersion[];
}
export async function readVersion(id: string): Promise<RawRegistre> {
	const { data, error } = await supabase.from('registre_versions').select('data').eq('id', id).single();
	if (error) throw failure(error);
	return data.data as RawRegistre;
}
/** Garde le registre tel qu'il est en base : l'enregistrer d'abord. */
export async function keepVersion(tableId: string, how: Exclude<VersionKind, 'jour'>, title = '') {
	const { data, error } = await supabase.rpc('scion_keep_version', { tid: tableId, how, title: title.slice(0, 200) });
	if (error) throw failure(error);
	if (!data) throw new Error('le registre est encore vide');
}
/** Seules les versions nommées se suppriment à la main. */
export async function deleteVersion(id: string) {
	const { data, error } = await supabase.from('registre_versions').delete().eq('id', id).select('id');
	if (error) throw failure(error);
	if (!data?.length) throw new Error('la base a refusé la suppression');
}
