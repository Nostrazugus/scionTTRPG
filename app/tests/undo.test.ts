import assert from 'node:assert/strict';
import { test } from 'node:test';
import { undo } from '../src/lib/undo.ts';

test('la ligne supprimée revient à sa place', () => {
	const before = { notes: [{ t: 'a' }, { t: 'b' }, { t: 'c' }], nom: 'x' };
	const after = { notes: [{ t: 'a' }, { t: 'c' }], nom: 'x' };
	assert.deepEqual(undo(before, after, after), before);
});
test('ce qui a été écrit depuis reste', () => {
	const before = { notes: [{ t: 'a' }, { t: 'b' }], xp: 10, nom: 'x' };
	const after = { notes: [{ t: 'a' }], xp: 7, nom: 'x' };
	const now = { notes: [{ t: 'a !' }, { t: 'neuve' }], xp: 9, nom: 'y' };
	assert.deepEqual(undo(before, after, now), { notes: [{ t: 'a !' }, { t: 'b' }, { t: 'neuve' }], xp: 12, nom: 'y' });
});
test('les liens vers un élément supprimé reviennent avec lui, sans doublon', () => {
	const before = { pnj: [{ id: '1', liens: [] }, { id: '2', liens: [{ id: '1' }] }] };
	const after = { pnj: [{ id: '2', liens: [] }] };
	assert.deepEqual(undo(before, after, { pnj: [{ id: '2', liens: [], nom: 'Skadi' }, { id: '3', liens: [] }] }), {
		pnj: [{ id: '1', liens: [] }, { id: '2', liens: [{ id: '1' }], nom: 'Skadi' }, { id: '3', liens: [] }]
	});
	assert.deepEqual(undo(before, after, before), before);
});
test('deux suppressions annulées dans le désordre', () => {
	const [a, b, c] = [['x', 'y', 'z'], ['y', 'z'], ['y']];
	const first = undo(a, b, c);
	assert.deepEqual(first, ['x', 'y']);
	assert.deepEqual([...(undo(b, c, first) as string[])].sort(), ['x', 'y', 'z']);
});
