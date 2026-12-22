import { test } from 'node:test';
import assert from 'node:assert/strict';
import { paragraphs } from '../src/lib/codex/paragraphs.ts';

const long = 'Une phrase assez longue pour être un vrai paragraphe à elle toute seule.';

test('un paragraphe par saut de ligne, à sa place dans le texte', () => {
	const text = `${long}\n\n${long}\n${long}`;
	const found = paragraphs(text);
	assert.equal(found.length, 3);
	for (const p of found) assert.equal(text.slice(p.start, p.start + p.text.length), p.text);
});

test('les puces restent avec leur phrase, le texte qui suit forme un nouveau paragraphe', () => {
	const found = paragraphs(`${long}\n\n• un\n\n• deux\n${long}`);
	assert.deepEqual(found.map((p) => p.text), [`${long}\n\n• un\n\n• deux`, long]);
});

test('les lignes de détail restent ensemble', () => {
	assert.equal(paragraphs('Insuffler une Idole\nCoût : Gratuit\nDurée : Indéfinie').length, 1);
	assert.deepEqual(paragraphs(''), []);
});
