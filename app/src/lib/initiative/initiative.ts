/** Piste d'initiative : des emplacements « joueurs » ou « PNJ », et qui les prend. Chacun garde le sien d'un round à l'autre. */
export type Side = 'pj' | 'pnj';
export interface Fighter {
	id: string;
	name: string;
	side: Side;
	/** Son nom est montré aux joueurs ; sinon ils lisent « PNJ ». */
	shown: boolean;
	/** Son état en un mot, si le MJ le montre aux joueurs. */
	state?: string;
}
export interface Slot {
	id: string;
	side: Side;
	score: number;
	/** Le combattant qui l'occupe : au départ, celui qui a fait ce résultat. */
	by: string;
}
export interface Track {
	round: number;
	/** L'emplacement en cours. */
	current: string;
	slots: Slot[];
	fighters: Fighter[];
}
export type Entry = Omit<Fighter, 'id'> & { id?: string; score: number };

const make = ({ score, id, ...f }: Entry): [Fighter, Slot] => {
	const fighter = { ...f, id: id ?? crypto.randomUUID() };
	return [fighter, { id: crypto.randomUUID(), side: f.side, score, by: fighter.id }];
};
/** Du plus haut au plus bas ; à égalité, les joueurs passent avant les PNJ. */
const before = (a: Slot, b: Slot) => a.score > b.score || (a.score === b.score && a.side === 'pj' && b.side === 'pnj');

function insert(slots: Slot[], s: Slot): Slot[] {
	const i = slots.findIndex((x) => before(s, x));
	return i < 0 ? [...slots, s] : [...slots.slice(0, i), s, ...slots.slice(i)];
}

export function start(entries: Entry[]): Track {
	const made = entries.map(make);
	const slots = made.reduce<Slot[]>((all, [, s]) => insert(all, s), []);
	return { round: 1, current: slots[0].id, slots, fighters: made.map(([f]) => f) };
}
export const position = (t: Track) => t.slots.findIndex((s) => s.id === t.current);
export const taker = (t: Track, s: Slot) => t.fighters.find((f) => f.id === s.by)!;
/** Ceux du même camp qui peuvent échanger leur place avec lui : ni lui ni eux n'ont encore agi ce round. */
export function swaps(t: Track, slot: Slot): Fighter[] {
	const coming = t.slots.slice(position(t));
	return coming.includes(slot) ? coming.filter((s) => s.side === slot.side && s !== slot).map((s) => taker(t, s)) : [];
}

export function next(t: Track): Track {
	const i = position(t);
	if (i < t.slots.length - 1) return { ...t, current: t.slots[i + 1].id };
	return { ...t, round: t.round + 1, current: t.slots[0].id };
}
export const back = (t: Track): Track => ({ ...t, current: t.slots[Math.max(0, position(t) - 1)].id });

/** Il prend cet emplacement ; celui qui l'occupait prend le sien. */
export function take(t: Track, slot: string, by: string): Track {
	const old = t.slots.find((s) => s.id === slot)!.by;
	return { ...t, slots: t.slots.map((s) => (s.id === slot ? { ...s, by } : s.by === by ? { ...s, by: old } : s)) };
}
export function add(t: Track, entry: Entry): Track {
	const [fighter, slot] = make(entry);
	return { ...t, fighters: [...t.fighters, fighter], slots: insert(t.slots, slot) };
}
/** L'emplacement en cours recule : le tour passe à celui qui prend sa place, le premier à n'avoir pas encore joué. */
function reorder(t: Track, slots: Slot[]): Track {
	const i = position(t);
	const back = slots.findIndex((s) => s.id === t.current) > i;
	return { ...t, slots, current: back ? slots[i].id : t.current };
}
export function setScore(t: Track, slot: string, score: number): Track {
	const s = { ...t.slots.find((x) => x.id === slot)!, score };
	const slots = insert(t.slots.filter((x) => x.id !== slot), s);
	return slot === t.current ? reorder(t, slots) : { ...t, slots };
}
export function move(t: Track, slot: string, by: -1 | 1): Track {
	const slots = [...t.slots];
	const i = slots.findIndex((s) => s.id === slot);
	if (!slots[i + by]) return t;
	[slots[i], slots[i + by]] = [slots[i + by], slots[i]];
	return slot === t.current ? reorder(t, slots) : { ...t, slots };
}
/** Le combattant quitte le combat avec son emplacement. S'il ne reste personne, la piste est finie. */
export function leave(t: Track, slot: string): Track | null {
	const s = t.slots.find((x) => x.id === slot)!;
	if (t.slots.length === 1) return null;
	const moved = slot === t.current ? next(t) : t;
	return { ...moved, slots: moved.slots.filter((x) => x.id !== slot), fighters: moved.fighters.filter((f) => f.id !== s.by) };
}
export const show = (t: Track, fighter: string, shown: boolean): Track => ({ ...t, fighters: t.fighters.map((f) => (f.id === fighter ? { ...f, shown } : f)) });
/** Montre ces états aux joueurs ; `null` cache celui du combattant. Les autres ne changent pas. */
export const tell = (t: Track, states: Map<string, string | null>): Track => ({
	...t,
	fighters: t.fighters.map((f) => {
		const state = states.get(f.id);
		return state === undefined ? f : { ...f, state: state ?? undefined };
	})
});
