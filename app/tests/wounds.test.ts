import assert from 'node:assert/strict';
import { test } from 'node:test';
import { freeSegments, hasHurt, takeHurt } from '../src/lib/fiche/rules.ts';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';

const forme = (nom: string, meurtri: number) => ({ nom, segmentDefinition: { Meurtri: { count: meurtri, casesBonus: 0, penalite: 2 } }, segments: [{ nom: '', marks: {} }] });
const hurt = { id: 'envoi-1', sante: 'Meurtri' as const, name: '', from: 'Hrungr' };

test('blessure du MJ : une case cochée, une Blessure active, jamais deux fois', () => {
	const d = prepareSheet({ formes: [forme('Humaine', 2)] });
	const [free] = freeSegments(d, 'Meurtri');
	takeHurt(d, free.mark, hurt);
	takeHurt(d, freeSegments(d, 'Meurtri')[0].mark, hurt);
	assert.equal(d.formes[0].segments[0].marks.Meurtri.filter((m) => m.checked).length, 1);
	assert.deepEqual(d.conditions, [{ name: 'Meurtri', effet: 'De la part de Hrungr.', resolution: '', check: true, blessure: { id: 'envoi-1', sante: 'Meurtri' } }]);
	assert.ok(hasHurt(prepareSheet(JSON.parse(JSON.stringify(d))), 'envoi-1'));
});

test('blessure du MJ : seules les Barres de Vie avec une case libre sont proposées', () => {
	const d = prepareSheet({ formes: [forme('Humaine', 1), forme('Dragon', 1), forme('Brume', 0)] });
	assert.deepEqual(freeSegments(d, 'Meurtri').map((f) => f.label), ['Humaine', 'Dragon']);
	takeHurt(d, freeSegments(d, 'Meurtri')[0].mark, hurt);
	assert.deepEqual(freeSegments(d, 'Meurtri').map((f) => f.label), ['Dragon']);
	assert.deepEqual(freeSegments(d, 'Hors-Jeu'), []);
});
