import { supabase } from './client.ts';

/** Ce que le MJ envoie à un personnage. `seance` : celle du registre qui rapporte cette XP. */
export type Sent = { kind: 'condition'; name: string; effet: string; resolution: string } | { kind: 'xp'; amount: number; label: string; seance?: string };

/** `envoye` : la fiche ne l'a pas encore vu ; `recu` : Condition active sur la fiche ; `fini` : Condition résolue ou XP prise en compte. */
export type SendStatus = 'envoye' | 'recu' | 'fini';

export interface Send {
	id: string;
	character: string;
	status: SendStatus;
	at: string;
	content: Sent;
}
interface Row {
	id: string;
	character_id: string;
	status: SendStatus;
	created_at: string;
	content: Sent;
}
const toSend = (r: Row): Send => ({ id: r.id, character: r.character_id, status: r.status, at: r.created_at, content: r.content });

/** Le tableau n'existe pas encore en base (PGRST205 : table inconnue). */
const failure = (e: { code?: string; message: string }) => new Error(e.code === 'PGRST205' ? 'le script Supabase des envois n’a pas encore été lancé' : e.message);

/** Envois d'une table (pour le MJ) ou d'un personnage (pour son joueur), du plus récent au plus ancien. */
export type Scope = { table: string } | { character: string };
const filter = (s: Scope) => ('table' in s ? (['table_id', s.table] as const) : (['character_id', s.character] as const));

export async function listSends(scope: Scope): Promise<Send[]> {
	const [column, value] = filter(scope);
	const { data, error } = await supabase
		.from('character_sends')
		.select('id, character_id, status, content, created_at')
		.eq(column, value)
		.order('created_at', { ascending: false })
		.limit(200);
	if (error) throw failure(error);
	return ((data ?? []) as Row[]).map(toSend);
}

/** Réservé au MJ de la table. */
export async function sendTo(tableId: string, items: { character: string; content: Sent }[]) {
	const { error } = await supabase.from('character_sends').insert(items.map((i) => ({ table_id: tableId, character_id: i.character, content: i.content })));
	if (error) throw failure(error);
}

/** Réservé au MJ, tant que la fiche ne l'a pas reçu. */
export async function cancelSend(id: string) {
	const { data, error } = await supabase.from('character_sends').delete().eq('id', id).eq('status', 'envoye').select('id');
	if (error) throw failure(error);
	if (!data?.length) throw new Error('trop tard, le joueur l’a déjà reçu');
}

/** Réservé au joueur du personnage. */
export async function markSend(id: string, status: SendStatus) {
	const { data, error } = await supabase.from('character_sends').update({ status }).eq('id', id).select('id');
	if (error) throw failure(error);
	if (!data?.length) throw new Error('la base a refusé la modification');
}

/** Prévient à chaque changement, et à chaque (re)connexion. */
export function watchSends(scope: Scope, onchange: () => void): () => void {
	const [column, value] = filter(scope);
	const channel = supabase
		.channel(`envois:${value}:${crypto.randomUUID()}`)
		.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'character_sends', filter: `${column}=eq.${value}` }, onchange)
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'character_sends', filter: `${column}=eq.${value}` }, onchange)
		// Une annulation n'annonce que l'identifiant de l'envoi, et ne peut pas être filtrée.
		.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'character_sends' }, onchange)
		.subscribe((status) => status === 'SUBSCRIBED' && onchange());
	return () => void supabase.removeChannel(channel);
}
