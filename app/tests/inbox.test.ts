import assert from 'node:assert/strict';
import { test } from 'node:test';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';

test('la Condition du MJ garde sa marque après enregistrement', () => {
	const c = { name: 'Maudit', effet: 'e', resolution: 'r', check: true, mj: { id: 'a', vue: false } };
	const d = prepareSheet({ conditions: [c] });
	assert.deepEqual(prepareSheet(JSON.parse(JSON.stringify(d))).conditions, [c]);
});
