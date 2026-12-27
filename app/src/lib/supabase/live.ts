import type { RealtimeChannel } from '@supabase/supabase-js';
import { sawTable } from '#lib/table/codes.svelte.ts';
import { supabase } from './client.ts';

export interface OnlineUser {
	user_id: string;
	name: string;
}

interface LiveHandlers {
	/** La ligne de la table a changé (Momentum, Dés Collatéraux, message épinglé, nom…). */
	ontable?: (row: Record<string, unknown>) => void;
	/** La quête ou ses étapes ont changé : on relit. */
	onquest?: () => void;
	/** Un joueur ou un personnage a changé, est arrivé ou parti : on relit. */
	onpeople?: () => void;
	/** Qui est sur la page de la table en ce moment. */
	onpresence?: (users: OnlineUser[]) => void;
}

export interface LiveTable {
	/** Prévenir les autres de relire la quête. */
	pingQuest: () => void;
	/** Prévenir les autres de relire les personnages. */
	pingPeople: () => void;
	stop: () => void;
}

/**
 * Abonnement en direct à une table : changements de la base (selon les règles d'accès)
 * et présence des joueurs.
 */
export function watchTable(tableId: string, me: OnlineUser, h: LiveHandlers): LiveTable {
	const filter = `table_id=eq.${tableId}`;
	const channel: RealtimeChannel = supabase
		.channel(`table:${tableId}`, { config: { presence: { key: me.user_id } } })
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, (p) => {
			sawTable(p.new);
			h.ontable?.(p.new as Record<string, unknown>);
		})
		.on('postgres_changes', { event: '*', schema: 'public', table: 'table_quests', filter }, () => h.onquest?.())
		.on('postgres_changes', { event: '*', schema: 'public', table: 'quest_steps', filter }, () => h.onquest?.())
		// Une étape cachée de nouveau ou supprimée n'est pas annoncée aux joueurs par la base
		// (ils n'ont plus le droit de la lire) : un simple signal, sans contenu, leur fait relire la quête.
		.on('broadcast', { event: 'quest' }, () => h.onquest?.())
		.on('broadcast', { event: 'people' }, () => h.onpeople?.())
		.on('presence', { event: 'sync' }, () => {
			const state = channel.presenceState<OnlineUser>();
			const seen = new Map<string, OnlineUser>();
			for (const list of Object.values(state)) for (const u of list) seen.set(u.user_id, { user_id: u.user_id, name: u.name });
			h.onpresence?.([...seen.values()]);
		})
		.subscribe((status) => {
			if (status === 'SUBSCRIBED') channel.track(me);
		});
	const ping = (event: string) => void channel.send({ type: 'broadcast', event, payload: {} });
	return {
		pingQuest: () => ping('quest'),
		pingPeople: () => ping('people'),
		stop: () => void supabase.removeChannel(channel)
	};
}

let watchers = 0;
/** Depuis la barre ou une fiche : seulement les valeurs de la table, sans apparaître parmi les joueurs présents sur sa page. */
export function watchTableRow(tableId: string, ontable: (row: Record<string, unknown>) => void): () => void {
	// Un canal par abonné : la barre et la page suivent la même table en même temps.
	const channel = supabase
		.channel(`fiche:${tableId}:${++watchers}`)
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, (p) => {
			sawTable(p.new);
			ontable(p.new as Record<string, unknown>);
		})
		.subscribe();
	return () => void supabase.removeChannel(channel);
}
