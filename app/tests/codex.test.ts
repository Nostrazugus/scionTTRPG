import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCodex } from '../src/lib/codex/catalog.ts';
import { DEFAULT_OPTIONS, highlight, makeMatcher, parseQuery, type SearchOptions } from '../src/lib/codex/search.ts';

const { meta, ...lists } = JSON.parse(readFileSync(new URL('../static/data/scion-data.json', import.meta.url), 'utf8'));
const codex = buildCodex({ meta, lists });

const matches = (input: string, text: string, o: Partial<SearchOptions> = {}) => {
	const { terms, mode } = parseQuery(input);
	return makeMatcher({ terms, mode: mode ?? 'all' }, { ...DEFAULT_OPTIONS, ...o })(text);
};

test('ET, OU, SAUF', () => {
	assert.ok(matches('eau ET ténèbres', 'Eau et Ténèbres'));
	assert.ok(!matches('eau ET ténèbres', 'Eau'));
	assert.ok(matches('eau OU ténèbres', 'Eau'));
	assert.ok(!matches('eau SAUF ténèbres', 'Eau et Ténèbres'));
	assert.ok(matches('SAUF ténèbres', 'Eau'));
	assert.deepEqual(parseQuery('arc et flèche').terms, [{ text: 'arc et flèche', exclude: false }]);
	assert.deepEqual(parseQuery('Eau ET').terms, [{ text: 'Eau', exclude: false }]);
});

test('mot entier, majuscules, accents', () => {
	assert.ok(matches('Eau', 'Beauté'));
	assert.ok(!matches('Eau', 'Beauté, bateau', { wholeWord: true }));
	assert.ok(matches('eau', "l'Eau.", { wholeWord: true }));
	assert.ok(!matches('Eau', 'un peu d’eau', { matchCase: true }));
	assert.ok(matches('tenebres', 'Ténèbres'));
	assert.ok(!matches('tenebres', 'Ténèbres', { matchAccents: true }));
	assert.ok(matches("l'eau", 'l’eau'));
});

test('le surlignage garde le texte intact', () => {
	const parts = highlight('Ténèbres et ténèbres', { terms: [{ text: 'tene', exclude: false }], mode: 'all' }, DEFAULT_OPTIONS);
	assert.equal(parts.map((p) => p.text).join(''), 'Ténèbres et ténèbres');
	assert.deepEqual(parts.filter((p) => p.hit).map((p) => p.text), ['Ténè', 'ténè']);
});

test('chaque entrée a un nom et une adresse valable', () => {
	assert.equal(codex.tabs.size, 43);
	for (const e of codex.entries.values()) {
		assert.ok(e.name, e.id);
		assert.match(e.id, /^[a-z]+\/[a-z0-9-]+$/);
	}
	for (const t of codex.tabs.values()) assert.ok(t.entries.length, t.id);
});

test('renvois dans les deux sens', () => {
	const beaute = codex.entries.get('spheres/beaute')!;
	const cited = Object.fromEntries(beaute.citedBy.map((c) => [c.tab, c.entries.length]));
	assert.ok(cited.dons && cited.divinites && cited.dominion, JSON.stringify(cited));
	const don = beaute.citedBy.find((c) => c.tab === 'dons')!.entries[0];
	assert.ok(don.sections.some((x) => x.links?.some((l) => l.to === 'spheres/beaute')));
});
