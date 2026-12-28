import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TableCharacter } from '../src/lib/supabase/tables.ts';
import { merged, stale, type Mark } from '../src/lib/table/people.ts';

const char = (id: string, at: string, more: Partial<TableCharacter> = {}) => ({ id, owner_id: 'u', created_at: `2026-01-0${id}`, updated_at: at, status: 'actif', linkVisible: true, name: id, ...more }) as TableCharacter;
const mark = (id: string, at: string, more: Partial<Mark> = {}): Mark => ({ id, owner_id: 'u', updated_at: at, status: 'actif', visible: true, ...more });

test('la Table ne relit que les personnages nouveaux ou changés', () => {
	const known = [char('1', 'a'), char('2', 'a'), char('3', 'a', { status: undefined }), char('4', 'a')];
	assert.deepEqual(stale(known, [mark('1', 'a'), mark('2', 'b'), mark('3', 'a'), mark('4', 'a', { visible: false }), mark('5', 'a')]), ['2', '4', '5']);
	assert.deepEqual(stale(known, [mark('1', 'a', { status: 'mort' })]), ['1']);
	// Repris par le MJ, ou confié à un joueur.
	assert.deepEqual(stale(known, [mark('1', 'a', { owner_id: 'mj' })]), ['1']);
});
test('un personnage parti disparaît, les autres restent dans l’ordre', () => {
	const known = [char('2', 'a'), char('3', 'a'), char('4', 'a')];
	const now = merged(known, [mark('1', 'a'), mark('2', 'b'), mark('4', 'a')], [char('2', 'b', { name: 'renommé' }), char('1', 'a')]);
	assert.deepEqual(now.map((c) => [c.id, c.name]), [['1', '1'], ['2', 'renommé'], ['4', '4']]);
});
