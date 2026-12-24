import type { Audience } from '#lib/fiche/dice.svelte.ts';
import type { Die, Setup } from '#lib/fiche/dice.ts';
import { supabase } from './client.ts';
import { failure } from './failure.ts';

/** Un jet partagé avec la table. */
export interface Roll {
	id: string;
	character: string;
	/** Titre libre donné par le joueur, « Frappe au marteau ». */
	title: string;
	/** « Athlétisme + Force ». */
	label: string;
	/** « choix » : jet du MJ montré à quelques joueurs. */
	audience: Audience | 'choix';
	/** Joueurs choisis, pour « choix » seulement. */
	viewers: string[];
	at: string;
	dice: Die[];
	setup: Setup;
	/** Son Momentum est déjà reporté dans la réserve ; absent tant que la base ne sait pas le retenir. */
	applied?: boolean;
}

interface Row extends Omit<Roll, 'character' | 'at' | 'applied'> {
	character_name: string;
	created_at: string;
	momentum_applied?: boolean;
}
const toRoll = ({ character_name, created_at, momentum_applied, id, title, label, audience, viewers, dice, setup }: Row): Roll => ({ applied: momentum_applied, id, character: character_name, title, label, audience, viewers: viewers ?? [], at: created_at, dice, setup });

/** Durée d'une séance : les jets plus anciens ne sont plus montrés. */
export const SESSION_MS = 12 * 3600_000;

/** Jets de la séance que j'ai le droit de voir (la base écarte les jets « pour le MJ » des autres), du plus récent au plus ancien. */
export async function listRolls(tableId: string): Promise<Roll[]> {
	const { data, error } = await supabase
		.from('table_rolls')
		.select('*')
		.eq('table_id', tableId)
		.gte('created_at', new Date(Date.now() - SESSION_MS).toISOString())
		.order('created_at', { ascending: false })
		.limit(100);
	if (error) throw failure(error);
	return ((data ?? []) as Row[]).map(toRoll);
}

export async function sendRoll(tableId: string, r: Roll) {
	const { error } = await supabase
		.from('table_rolls')
		.insert({ id: r.id, table_id: tableId, character_name: r.character.slice(0, 200), title: r.title, label: r.label, audience: r.audience, dice: r.dice, setup: r.setup, ...(r.audience === 'choix' ? { viewers: r.viewers } : {}) });
	if (error) throw failure(error);
}

/** Réservé au MJ de la table : la base refuse les autres. */
export async function deleteRoll(id: string) {
	const { data, error } = await supabase.from('table_rolls').delete().eq('id', id).select('id');
	if (error) throw failure(error);
	if (!data?.length) throw new Error('la base a refusé la suppression');
}

/** Réservé au MJ : reporte le Momentum d'un jet dans la réserve de la table, une seule fois. */
export async function applyMomentum(id: string, delta: number) {
	const { error } = await supabase.rpc('scion_apply_momentum', { roll: id, delta });
	if (error) throw failure(error);
}

/** Jets des autres en direct. `onready` est appelé à chaque (re)connexion, pour rattraper ce qui a été manqué. */
export function watchRolls(tableId: string, onroll: (r: Roll) => void, onremoved: (id: string) => void, onready: () => void): () => void {
	const channel = supabase
		// Nom unique : deux abonnements du même nom s'arrêteraient l'un l'autre.
		.channel(`jets:${tableId}:${crypto.randomUUID()}`)
		.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'table_rolls', filter: `table_id=eq.${tableId}` }, (p) => onroll(toRoll(p.new as Row)))
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'table_rolls', filter: `table_id=eq.${tableId}` }, (p) => onroll(toRoll(p.new as Row)))
		// Une suppression n'annonce que l'identifiant du jet, et ne peut pas être filtrée par table.
		.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'table_rolls' }, (p) => onremoved((p.old as { id: string }).id))
		.subscribe((status) => status === 'SUBSCRIBED' && onready());
	return () => void supabase.removeChannel(channel);
}
