import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Kind } from '../src/lib/registre/registre.ts';
import { edges, parts, type Link } from '../src/lib/registre/toile.ts';

const lieux = [{ id: 'pays', dans: '' }, { id: 'foret', dans: 'pays' }, { id: 'ferme', dans: 'foret' }, { id: 'perdu', dans: 'supprime' }];
const kinds = new Map<string, Kind>(lieux.map((l) => [l.id, 'lieux']));

test('toile : un lieu est relié à celui dont il fait partie, sans flèche', () => {
	const lines = edges(kinds, parts(lieux, []));
	assert.deepEqual(lines.map((l) => [l.from, l.to, l.heads]), [['foret', 'pays', 0], ['ferme', 'foret', 0]]);
});

test('toile : un lien écrit à la main entre deux lieux remplace le rattachement, dans les deux sens', () => {
	const mine: Link = { from: 'pays', to: 'foret', note: 'Passage caché', fate: false, destin: 0, secret: true };
	const lines = edges(kinds, [mine, ...parts(lieux, [mine])]);
	assert.equal(lines.length, 2);
	assert.deepEqual(lines[0], { ...mine, key: 'foret|pays', heads: 0, paired: false });
});
