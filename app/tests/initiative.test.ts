import assert from 'node:assert/strict';
import { test } from 'node:test';
import { add, leave, move, next, setScore, start, swaps, take, taker, tell, type Track } from '../src/lib/initiative/initiative.ts';

const pj = (id: string, score: number) => ({ id, name: id, side: 'pj' as const, shown: true, score });
const pnj = (id: string, score: number) => ({ id, name: id, side: 'pnj' as const, shown: false, score });
const order = (t: Track) => t.slots.map((s) => taker(t, s).id).join();
const now = (t: Track) => taker(t, t.slots.find((s) => s.id === t.current)!).id;
const fight = () => start([pnj('loup', 2), pj('ana', 2), pj('bo', 4), pnj('ogre', 3)]);

test('du plus haut au plus bas, les joueurs d’abord à égalité', () => assert.equal(order(fight()), 'bo,ogre,ana,loup'));

test('chacun garde sa place au round suivant, échanges compris', () => {
	let t = fight();
	t = take(t, t.slots[0].id, 'ana');
	for (let i = 0; i < 4; i++) t = next(t);
	assert.deepEqual([t.round, t.current, order(t)], [2, t.slots[0].id, 'ana,ogre,bo,loup']);
});

test('on n’échange qu’avec son camp, tant que personne n’a agi', () => {
	const t = fight();
	assert.deepEqual(swaps(t, t.slots[2]).map((f) => f.id), ['bo']);
	assert.deepEqual(swaps(next(t), t.slots[2]), []);
});

test('ajouter, changer un résultat ou déplacer ne change pas qui joue', () => {
	const t = next(fight());
	assert.equal(order(add(t, pj('cy', 3))), 'bo,cy,ogre,ana,loup');
	assert.equal(now(add(t, pj('cy', 9))), 'ogre');
	assert.equal(order(setScore(t, t.slots[1].id, 0)), 'bo,ana,loup,ogre');
	assert.equal(order(move(t, t.slots[3].id, -1)), 'bo,ogre,loup,ana');
});

test('faire reculer celui qui joue : le tour passe au premier qui n’a pas encore joué', () => {
	const t = next(fight());
	const down = move(t, t.current, 1);
	assert.deepEqual([order(down), now(down), now(next(down))], ['bo,ana,ogre,loup', 'ana', 'ogre']);
	const last = setScore(t, t.current, 0);
	assert.deepEqual([order(last), now(last)], ['bo,ana,loup,ogre', 'ana']);
	assert.equal(now(move(t, t.current, -1)), 'ogre');
	assert.equal(now(setScore(t, t.current, 3)), 'ogre');
});

test('quitter le combat : le tour passe au suivant, et le dernier sorti finit la piste', () => {
	let t: Track | null = next(fight());
	t = leave(t, t.slots[1].id)!;
	assert.deepEqual([order(t), t.current], ['bo,ana,loup', t.slots[1].id]);
	while (t && t.slots.length > 1) t = leave(t, t.current);
	assert.equal(leave(t!, t!.slots[0].id), null);
});

test('montrer ou cacher un état ne touche ni les autres, ni l’ordre', () => {
	const t = fight();
	const told = tell(t, new Map([['loup', 'Blessé']]));
	assert.deepEqual(told.fighters.map((f) => f.state), ['Blessé', undefined, undefined, undefined]);
	assert.equal(order(told), order(t));
	assert.deepEqual(JSON.parse(JSON.stringify(tell(told, new Map([['loup', null]])))), JSON.parse(JSON.stringify(t)));
});
