import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Kind } from '../src/lib/registre/registre.ts';
import { edges, layout, NODE, parts, segment, type Link, type Point } from '../src/lib/registre/toile.ts';

const lieux = [{ id: 'pays', dans: '' }, { id: 'foret', dans: 'pays' }, { id: 'ferme', dans: 'foret' }, { id: 'perdu', dans: 'supprime' }];
const kinds = new Map<string, Kind>(lieux.map((l) => [l.id, 'lieux']));

test('toile : une flèche va du lieu qui contient à celui qui en fait partie', () => {
	const lines = edges(kinds, parts(lieux));
	assert.deepEqual(lines.map((l) => [l.from, l.to, l.heads]), [['pays', 'foret', 1], ['foret', 'ferme', 1]]);
});

test('toile : un lien écrit à la main garde son texte et son secret, la flèche reste du parent vers l’enfant', () => {
	const mine: Link = { from: 'foret', to: 'pays', note: 'Passage caché', fate: false, destin: 0, secret: true };
	const lines = edges(kinds, [...parts(lieux), mine]);
	assert.equal(lines.length, 2);
	assert.deepEqual([lines[0].from, lines[0].to, lines[0].note, lines[0].secret, lines[0].heads], ['pays', 'foret', 'Passage caché', true, 1]);
});

/** Croisements comptés à part, sur les traits dessinés. */
function crossings(at: Record<string, Point>, pairs: { from: string; to: string }[]): number {
	const turn = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
	const lines = pairs.map((p) => segment(at[p.from], at[p.to])!);
	return lines.reduce((n, l, i) => n + lines.slice(i + 1).filter((m) =>
		turn(l.x1, l.y1, l.x2, l.y2, m.x1, m.y1) !== turn(l.x1, l.y1, l.x2, l.y2, m.x2, m.y2) && turn(m.x1, m.y1, m.x2, m.y2, l.x1, l.y1) !== turn(m.x1, m.y1, m.x2, m.y2, l.x2, l.y2)).length, 0);
}
/** Des arbres : ils peuvent toujours se dessiner sans croisement. */
const trees = (count: number, size: number) => Array.from({ length: count }, (_, t) => Array.from({ length: size }, (_, i) => ({ id: `t${t}-${i}`, up: i ? `t${t}-${(i - 1) >> 1}` : '' }))).flat();

test('toile : plusieurs groupes de lieux se rangent sans croisement ni cadres superposés', () => {
	const nodes = trees(3, 9);
	const ids = nodes.map((n) => n.id);
	const pairs = nodes.filter((n) => n.up).map((n) => ({ from: n.up, to: n.id }));
	const at = layout(ids, pairs, {});
	assert.equal(crossings(at, pairs), 0);
	for (const [i, a] of ids.entries()) for (const b of ids.slice(i + 1)) assert.ok(Math.abs(at[a].x - at[b].x) >= NODE.w || Math.abs(at[a].y - at[b].y) >= NODE.h, `${a} sur ${b}`);
	assert.deepEqual(layout(ids, pairs, {}), at);
});

test('toile : un cadre déjà placé ne bouge pas quand les autres se démêlent', () => {
	const nodes = trees(2, 7);
	const pairs = nodes.filter((n) => n.up).map((n) => ({ from: n.up, to: n.id }));
	const at = layout(nodes.map((n) => n.id), pairs, { 't0-3': { x: 500, y: -200 } });
	assert.deepEqual(at['t0-3'], { x: 500, y: -200 });
});
