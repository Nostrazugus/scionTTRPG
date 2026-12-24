import { updateTable, type TableRow } from '#lib/supabase/tables.ts';

export type CounterKey = 'momentum' | 'collateraux';

/**
 * Momentum et Dés Collatéraux de la table, modifiés par le MJ. Les clics s'affichent tout de suite et partent
 * en une fois après une courte pause, pour que des clics rapides ne se croisent pas.
 */
export class TableCounters {
	error = $state('');
	#pending = $state<Partial<Record<CounterKey, number>>>({});
	#timers: Partial<Record<CounterKey, ReturnType<typeof setTimeout>>> = {};
	readonly #table: () => TableRow;
	readonly #onsaved: (key: CounterKey, value: number) => void;

	constructor(table: () => TableRow, onsaved: (key: CounterKey, value: number) => void) {
		this.#table = table;
		this.#onsaved = onsaved;
	}
	shown(key: CounterKey) {
		return this.#pending[key] ?? this.#table()[key] ?? 0;
	}
	bump(key: CounterKey, delta: number) {
		const next = Math.max(0, this.shown(key) + delta);
		if (next === this.shown(key)) return;
		this.#pending[key] = next;
		this.error = '';
		clearTimeout(this.#timers[key]);
		this.#timers[key] = setTimeout(() => void this.#save(key, next), 350);
	}
	async #save(key: CounterKey, value: number) {
		try {
			await updateTable(this.#table().id, { [key]: value });
			this.#onsaved(key, value);
		} catch (e) {
			this.error = `Non enregistré : ${(e as Error).message}.`;
		}
		// Un clic plus récent attend peut-être encore : on ne l'efface pas.
		if (this.#pending[key] === value) delete this.#pending[key];
	}
}
