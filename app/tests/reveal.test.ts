import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BLANK } from '../src/lib/registre/registre.ts';
import { placeColor, shownParents, shownType } from '../src/lib/ui/places.ts';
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

test('révéler un lieu : son parent inconnu des PJ n’est pas nommé', () => {
	const l = { ...BLANK.lieux(), nom: 'Porte', type: 'Enfer', zone: 'Nîmes' };
	const line = (parent?: { nom: string; cache: boolean }) => revealable('lieux', l, parent).line.text;
	assert.deepEqual([line(), line({ nom: 'Hadès', cache: false }), line({ nom: 'Hadès', cache: true })], ['Enfer · Nîmes', 'Enfer · Hadès', 'Enfer']);
	assert.deepEqual([shownType('Enfer · Hadès'), shownType('constructor'), shownType(''), placeColor('')], ['Enfer', '', '', 'var(--acc)']);
});

test('parenté des lieux révélés : seulement entre lieux que les joueurs connaissent', () => {
	const r = (id: string, title: string, subtitle: string) => ({ id, title, subtitle });
	const v = r('v', 'Montpellier', 'Lieu du Monde');
	const bar = r('b', 'Bar', 'Lieu du Monde · montpellier ');
	assert.deepEqual([...shownParents([v, bar, r('c', 'Crypte', 'Enfer · Cave secrète'), r('d', 'Puits', '')])], [['b', 'v']]);
	assert.equal(shownParents([v, { ...v, id: 'w' }, bar]).size, 0);
	assert.equal(shownParents([r('x', 'Nîmes', 'Autre · Nîmes')]).size, 0);
});
