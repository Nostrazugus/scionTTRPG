import assert from 'node:assert/strict';
import { test } from 'node:test';
import { merge } from '../src/lib/merge.ts';

const paths = (r: { clashes: { path: string[] }[] }) => r.clashes.map((c) => c.path.join('/'));

test('ce qui a changé d’un seul côté est réuni', () => {
	const base = { nom: 'Brann', xp: 3, attr: { force: [1, 1, 0], ruse: [1, 0, 0] } };
	const r = merge(base, { ...base, nom: 'Brann le Roux', attr: { ...base.attr, force: [1, 1, 2] } }, { ...base, xp: 5, attr: { ...base.attr, ruse: [1, 2, 0] } });
	assert.deepEqual(r.data, { nom: 'Brann le Roux', xp: 5, attr: { force: [1, 1, 2], ruse: [1, 2, 0] } });
	assert.deepEqual(r.clashes, []);
});
test('le même champ changé des deux côtés est à choisir', () => {
	const args = [{ nom: 'a', xp: 1 }, { nom: 'b', xp: 2 }, { nom: 'c', xp: 2 }] as const;
	const r = merge<{ nom: string; xp: number }>(...args);
	assert.deepEqual(r, { data: { nom: 'b', xp: 2 }, clashes: [{ key: '/nom', path: ['nom'], mine: 'b', theirs: 'c' }] });
	assert.equal(merge<{ nom: string; xp: number }>(...args, () => 'theirs').data.nom, 'c');
	assert.deepEqual(paths(merge({ f: [1, 0, 0] }, { f: [1, 1, 0] }, { f: [1, 0, 1] })), ['f']);
});
test('des lignes ajoutées des deux côtés restent toutes', () => {
	const [a, b, c] = [{ name: 'Côtes fêlées' }, { name: 'Aveuglé' }, { name: 'Béni' }];
	assert.deepEqual(merge([a], [a, b], [a, c]).data, [a, b, c]);
	assert.deepEqual(merge([a], [a, b], [a, b]).data, [a, b]);
	assert.deepEqual(merge<object[]>([], [b], [c]).data, [c, b]);
});
test('une ligne retirée ici part, sauf si elle a changé ailleurs', () => {
	const base = [{ id: '1', nom: 'a' }, { id: '2', nom: 'b' }, { id: '3', nom: 'c' }];
	const r = merge(base, [base[2]], [base[0], { id: '2', nom: 'B' }, base[2]]);
	assert.deepEqual(r.data, [{ id: '2', nom: 'B' }, base[2]]);
	assert.deepEqual(merge(base, [base[0], { id: '2', nom: 'B' }, base[2]], [base[2]]).data.map((x) => x.nom).sort(), ['B', 'c']);
	assert.deepEqual(r.clashes, []);
});
test('la même ligne modifiée dans deux champs, puis dans le même', () => {
	const base = [{ nom: 'Hache', portee: 'Proche' }, { nom: 'Arc', portee: 'Longue' }];
	assert.deepEqual(merge(base, [{ nom: 'Hache rouge', portee: 'Proche' }, base[1]], [{ nom: 'Hache', portee: 'Moyenne' }, base[1]]).data[0], { nom: 'Hache rouge', portee: 'Moyenne' });
	const r = merge(base, [{ nom: 'Hache', portee: 'Courte' }, base[1], { nom: 'Pic', portee: '' }], [{ nom: 'Hache', portee: 'Moyenne' }, base[1]]);
	assert.deepEqual(paths(r), ['Hache/portee']);
	assert.deepEqual(r.data, [{ nom: 'Hache', portee: 'Courte' }, base[1], { nom: 'Pic', portee: '' }]);
});
test('réunir une seconde fois ne change rien', () => {
	const base = { l: [{ id: '1', n: 1 }], a: 1, b: 1 };
	const theirs = { l: [{ id: '1', n: 2 }, { id: '2', n: 0 }], a: 2, b: 1 };
	const once = merge(base, { l: [{ id: '1', n: 1 }, { id: '3', n: 0 }], a: 3, b: 4 }, theirs);
	assert.deepEqual(merge(base, once.data, theirs), once);
});
