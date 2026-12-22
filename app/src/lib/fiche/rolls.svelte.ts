import { SvelteMap } from 'svelte/reactivity';
import { listRolls, sendRoll, watchRolls, type Roll } from '#lib/supabase/rolls.ts';

/** Jets de la séance d'une table, ou d'une fiche sans table : ceux-là restent sur cet appareil, le temps de la visite. */
export class RollFeed {
	readonly tableId: string | undefined;
	#rolls = new SvelteMap<string, Roll>();
	/** Les jets de la table n'ont pas pu être lus. */
	unread = $state(false);
	list = $derived([...this.#rolls.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)));

	constructor(tableId: string | undefined) {
		this.tableId = tableId;
	}
	/** Lit les jets et suit ceux des autres ; renvoie de quoi arrêter. */
	start(): (() => void) | undefined {
		if (!this.tableId) return;
		void this.load();
		const stop = watchRolls(this.tableId, (r) => this.#rolls.set(r.id, r), () => void this.load());
		const onvisible = () => document.visibilityState === 'visible' && void this.load();
		document.addEventListener('visibilitychange', onvisible);
		return () => {
			stop();
			document.removeEventListener('visibilitychange', onvisible);
		};
	}
	async load() {
		try {
			for (const r of await listRolls(this.tableId!)) this.#rolls.set(r.id, r);
			this.unread = false;
		} catch {
			this.unread = true;
		}
	}
	/** Le jet s'affiche tout de suite ici ; échec si la table ne l'a pas reçu. */
	async send(r: Roll) {
		this.#rolls.set(r.id, r);
		if (this.tableId) await sendRoll(this.tableId, r);
	}
}

/** Un fil par table (ou par fiche sans table), gardé quand le lanceur se ferme. */
const feeds = new Map<string, RollFeed>();
export function rollFeed(tableId: string | undefined, characterId = ''): RollFeed {
	const key = tableId ?? `fiche:${characterId}`;
	let feed = feeds.get(key);
	if (!feed) feeds.set(key, (feed = new RollFeed(tableId)));
	return feed;
}
