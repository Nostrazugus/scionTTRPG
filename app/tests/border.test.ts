import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Borders, circle, giveTo, middle, outline, pack, readBorder, shownBorder, unpack, writeBorder, type Border, type Pt } from '../src/lib/ui/border.ts';
import { follow, network } from '../src/lib/ui/follow.ts';

const square = (lat: number, lng: number, size: number, n = 1): Border => {
	const pts: Pt[] = [[lat, lng], [lat, lng + size], [lat + size, lng + size], [lat + size, lng]];
	return { pts, sides: pts.map(() => ({ k: '', path: [] })), trait: 'plein', n, cede: [] };
};
const lngs = (shape: Pt[][]) => [Math.min(...shape.flat().map((p) => p[1])), Math.max(...shape.flat().map((p) => p[1]))].map((x) => Number(x.toFixed(3)));
const map = (zones: Record<string, Border>, ups: [string, string][] = []) => new Borders(Object.entries(zones).map(([id, b]) => ({ id, text: writeBorder(b) })), new Map(ups));

test('une frontière se range en un texte et se relit telle quelle', () => {
	const far: Pt[] = [[-33.85678, 151.21529], [51.5, -0.12], [89.99999, -179.99999], [20, 280]];
	assert.deepEqual(unpack(pack(far)), far);
	const b: Border = { ...square(43.5, 3.8, 0.1), trait: 'flou', cede: ['x'] };
	b.sides[1] = { k: 'water', path: [[43.5, 3.9], [43.55, 3.95], [43.6, 3.9]] };
	assert.deepEqual(readBorder(writeBorder(b)), b);
	const round: Border = { ...b, pts: [], sides: [], round: { c: [43.5, 3.8], r: 0.5 } };
	assert.deepEqual(readBorder(writeBorder(round)), round);
	assert.equal(outline(round).length, 72);
	for (const bad of [null, '', '{', '[]', '{"p":"??"}', '{"c":"??","r":-1}', 'null', '{"p":"~~~~~~~~~~~~~~~~~~~~~~"}']) assert.equal(readBorder(bad), null, String(bad));
});

test('ce que reçoit le Journal ne dit ni ce que suit un côté, ni un voisin inconnu', () => {
	const b = square(43.5, 3.8, 0.1);
	b.sides[1] = { k: 'water', path: [[43.55, 3.95]] };
	b.sides[1].path.push([43.58, 3.95]);
	b.cede = ['connu', 'secret'];
	const text = shownBorder(b, (id) => id === 'connu');
	assert.equal(/water|secret/.test(text), false);
	const back = readBorder(text)!;
	assert.deepEqual([back.cede, outline(back)], [['connu'], outline(b)]);
});

test('voisins : le premier dessiné garde la partie commune, et le MJ peut la donner', () => {
	const [a, b] = [square(43, 3, 0.2, 1), square(43, 3.1, 0.2, 2)];
	let all = map({ a, b });
	assert.deepEqual([lngs(all.shape('a')), lngs(all.shape('b'))], [[3, 3.2], [3.2, 3.3]]);
	assert.deepEqual(all.touching('b'), [{ id: 'a', whole: false }]);
	const given = giveTo({ id: 'b', b }, { id: 'a', b: a }, 'b');
	assert.deepEqual([given.id, given.b.cede], ['a', ['b']]);
	all = map({ a: given.b, b });
	assert.deepEqual([lngs(all.shape('a')), lngs(all.shape('b'))], [[3, 3.1], [3.1, 3.3]]);
	assert.deepEqual(giveTo({ id: 'a', b: given.b }, { id: 'b', b }, 'a').b.cede, []);
	// Le voisin bouge : la ligne suit.
	assert.deepEqual(lngs(all.with('b', writeBorder(square(43, 3.15, 0.2, 2))).shape('a')), [3, 3.15]);
});

test('un parent et ses enfants ne se découpent pas ; tout entier chez un voisin, un lieu se montre encore', () => {
	const zones = { ville: square(43, 3, 0.4, 1), quartier: square(43.1, 3.1, 0.1, 2), rue: square(43.12, 3.12, 0.02, 3) };
	const all = map(zones, [['rue', 'quartier'], ['quartier', 'ville']]);
	assert.deepEqual([lngs(all.shape('quartier')), all.touching('ville'), ['ville', 'quartier', 'rue'].map(all.depth)], [[3.1, 3.2], [], [0, 1, 2]]);
	const apart = map(zones);
	assert.deepEqual([lngs(apart.shape('quartier')), apart.touching('quartier').find((x) => x.id === 'ville')], [[3.1, 3.2], { id: 'ville', whole: true }]);
	// Deux lieux qui se contiennent l'un l'autre ne bloquent rien.
	assert.equal(map(zones, [['ville', 'rue'], ['rue', 'ville']]).depth('ville'), 1);
	// Une place sur l'image du MJ ne touche jamais la carte du monde.
	assert.deepEqual(map({ a: square(0, 3, 0.2), b: square(0, 203, 0.2, 2) }).touching('a'), []);
});

test('milieu et zone ronde', () => {
	assert.deepEqual(middle(square(0, 210, 10)).map((x) => Math.round(x)), [5, 215]);
	const [east, , west] = circle({ c: [0, 210], r: 5 }, 4);
	assert.deepEqual([east, west].map((p) => p.map((x) => Math.round(x) + 0)), [[0, 215], [0, 205]]);
});

test('suivre une ligne : elle passe d’une tuile à l’autre, sans prendre leurs bords pour une côte', () => {
	const net = network([{ x: 0, y: 0, lines: [[[1000, 2000], [3000, 1000], [4200, 2000]], [[4096, 0], [4096, 4096]]] }, { x: 1, y: 0, lines: [[[-100, 1870], [104, 2000], [2000, 3000]]] }], 10);
	const path = follow(net, [0.25, 0.5], [1.48, 0.74], 0.05)!;
	assert.equal(path.length >= 4, true);
	assert.deepEqual([path[0], path.at(-1)], [[1000 / 4096, 2000 / 4096], [1 + 2000 / 4096, 3000 / 4096]]);
	assert.equal(follow(net, [0.25, 0.9], [1.48, 0.74], 0.05), undefined);
	assert.equal(net.nodes.some(([x, y]) => x === 1 && y === 0), false);
});
