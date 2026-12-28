import type { Wound } from '#lib/fiche/wounds.ts';
import { supabase } from './client.ts';
import { failure } from './failure.ts';

const SCRIPT = 'des envois';

/** Ce que le MJ envoie à un personnage. `seance` : celle du registre qui rapporte cette XP. */
export type Sent =
	| { kind: 'condition'; name: string; effet: string; resolution: string }
	| { kind: 'xp'; amount: number; label: string; seance?: string }
	/** `name` : nom de la Blessure, facultatif ; `from` : qui l'a faite, facultatif. */
	| { kind: 'blessure'; sante: Wound; name: string; from: string };

/** `envoye` : la fiche ne l'a pas encore vu ; `recu` : Condition active sur la fiche ; `fini` : Condition résolue, XP ou blessure prise en compte. */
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
	if (error) throw failure(error, SCRIPT);
	return ((data ?? []) as Row[]).map(toSend);
}

/** Réservé au MJ de la table. */
export async function sendTo(tableId: string, items: { character: string; content: Sent }[]) {
	const { error } = await supabase.from('character_sends').insert(items.map((i) => ({ table_id: tableId, character_id: i.character, content: i.content })));
	// La base ne connaît pas encore les blessures : ce refus-là n'est pas une faute de saisie.
	if (error?.code === '23514' && items.some((i) => i.content.kind === 'blessure')) throw new Error('le script Supabase des blessures n’a pas encore été lancé');
	if (error) throw failure(error, SCRIPT);
}

/** Réservé au MJ, tant que la fiche ne l'a pas reçu. */
export async function cancelSend(id: string) {
	const { data, error } = await supabase.from('character_sends').delete().eq('id', id).eq('status', 'envoye').select('id');
	if (error) throw failure(error, SCRIPT);
	if (!data?.length) throw new Error('trop tard, le joueur l’a déjà reçu');
}

/** Réservé au joueur du personnage. */
export async function markSend(id: string, status: SendStatus) {
	const { data, error } = await supabase.from('character_sends').update({ status }).eq('id', id).select('id');
	if (error) throw failure(error, SCRIPT);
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
