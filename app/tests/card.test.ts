import assert from 'node:assert/strict';
import { test } from 'node:test';
import { vocationLine } from '../src/lib/fiche/types.ts';

test('résumé des Vocations sur la carte', () => {
	assert.equal(vocationLine({ vocations: [{ name: 'Guerrier', level: 3 }, { name: '', level: 0 }, { name: 'Sage', level: 0 }] }), 'Guerrier 3 · Sage');
	assert.equal(vocationLine({}), '');
});
