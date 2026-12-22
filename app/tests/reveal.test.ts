import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLANK } from '../src/lib/registre/registre.ts';
import { bodyOf, revealable, ticked } from '../src/lib/registre/reveal.ts';

test('révéler : seulement les textes prévus, cases retrouvées à la mise à jour', () => {
	const p = { ...BLANK.pnj(), nom: 'Hrungr', role: 'Jarl', description: 'Voisin de [[Skadi]].', motivations: 'Libérer Fenrir', pouvoirs: 'SECRET', notes: 'SECRET', secrets: 'SECRET' };
	const r = revealable('pnj', p);
	assert.equal(JSON.stringify(r).includes('SECRET'), false);
	assert.deepEqual(ticked(r), ['ligne', 'description']);
	assert.equal(bodyOf(r.parts), 'Voisin de Skadi.\n\n## Motivations\nLibérer Fenrir');
	assert.deepEqual(ticked(r, { subtitle: '', body: bodyOf(r.parts.slice(1)) }), ['motivations']);
	assert.deepEqual(ticked(r, { subtitle: 'Jarl', body: bodyOf(r.parts.slice(0, 1)) }), ['ligne', 'description']);
	assert.deepEqual(ticked(r, { subtitle: '', body: '' }), []);
	assert.deepEqual(revealable('quetes', { ...BLANK.quetes(), titre: 'Gleipnir', accroche: 'Un gel' }).parts.map((x) => [x.id, !!x.main]), [['accroche', false]]);
});
