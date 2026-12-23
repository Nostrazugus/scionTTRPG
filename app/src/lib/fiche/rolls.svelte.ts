import { SvelteMap } from 'svelte/reactivity';
import { applyMomentum, deleteRoll, listRolls, sendRoll, watchRolls, type Roll } from '#lib/supabase/rolls.ts';

/** Jets de la séance d'une table, ou d'une fiche sans table : ceux-là restent sur cet appareil, le temps de la visite. */
export class RollFeed {
	readonly tableId: string | undefined;
	#rolls = new SvelteMap<string, Roll>();
	/** Jets lancés ici que la base n'a pas encore montrés : une relecture ne les efface pas. */
	#pending = new Set<string>();
	/** Les jets de la table n'ont pas pu être lus. */
	unread = $state(false);
	/** Pas un $derived : le fil survit à la page qui l'a créé, un $derived s'arrêterait avec elle. */
	get list(): Roll[] {
		return [...this.#rolls.values()].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
	}

	constructor(tableId: string | undefined) {
		this.tableId = tableId;
	}
	/** Lit les jets et suit ceux des autres ; renvoie de quoi arrêter. */
	start(): (() => void) | undefined {
		if (!this.tableId) return;
		void this.load();
		const stop = watchRolls(this.tableId, (r) => this.#receive(r), (id) => this.#rolls.delete(id), () => void this.load());
		const onvisible = () => document.visibilityState === 'visible' && void this.load();
		document.addEventListener('visibilitychange', onvisible);
		return () => {
			stop();
			document.removeEventListener('visibilitychange', onvisible);
		};
	}
	#receive(r: Roll) {
		this.#pending.delete(r.id);
		this.#rolls.set(r.id, r);
	}
	async load() {
		try {
			const found = await listRolls(this.tableId!);
			const ids = new Set(found.map((r) => r.id));
			for (const id of [...this.#rolls.keys()]) if (!ids.has(id) && !this.#pending.has(id)) this.#rolls.delete(id);
			for (const r of found) this.#receive(r);
			this.unread = false;
		} catch {
			this.unread = true;
		}
	}
	/** Le jet s'affiche tout de suite ici ; échec si la table ne l'a pas reçu. */
	async send(r: Roll) {
		this.#pending.add(r.id);
		this.#rolls.set(r.id, r);
		if (this.tableId) await sendRoll(this.tableId, r);
	}
	/** Pour le MJ : le Momentum du jet va dans la réserve. */
	async apply(r: Roll, delta: number) {
		await applyMomentum(r.id, delta);
		this.#rolls.set(r.id, { ...r, applied: true });
	}
	/** Pour le MJ. */
	async remove(id: string) {
		await deleteRoll(id);
		this.#rolls.delete(id);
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
