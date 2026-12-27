import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCodex } from '../src/lib/codex/catalog.ts';
import { fromHash, makeLinker } from '../src/lib/codex/links.ts';
import { correct, DEFAULT_OPTIONS, formatQuery, highlight, makeMatcher, makeVocabulary, parseQuery, type SearchOptions } from '../src/lib/codex/search.ts';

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
	// La Sphère d'un Don est dans son sous-titre : le renvoi s'y trouve.
	assert.ok(don.subParts.some((x) => x.to === 'spheres/beaute'));
});

test('aucune information en double dans une entrée', () => {
	for (const e of codex.entries.values()) {
		const linked = [...e.subParts, ...e.sections.flatMap((x) => x.links ?? [])].flatMap((l) => l.to ?? []);
		for (const c of e.citedBy) for (const x of c.entries) assert.ok(!linked.includes(x.id), `${e.id} montre deux fois ${x.id}`);
		for (const x of e.sections) if (x.text) assert.ok(!e.subParts.some((p) => p.label === x.text), `${e.id} répète son sous-titre`);
	}
});

test('par catégorie puis alphabétique, sauf Échelle et Mécanique des Dés', () => {
	const names = (tab: string) => codex.tabs.get(tab)!.entries.map((e) => e.name);
	const alpha = (l: string[]) => [...l].sort((a, b) => a.localeCompare(b, 'fr', { numeric: true }));
	assert.deepEqual(names('pantheons'), alpha(names('pantheons')));
	assert.equal(names('echelle')[0], 'Standard');
	assert.equal(names('mecades')[0], 'Résumé en 5 étapes');
	for (const t of codex.tabs.values()) {
		const groups = t.entries.map((e) => e.group).filter((g, i, all) => g !== all[i - 1]);
		assert.equal(new Set(groups).size, groups.length, `${t.id} : une catégorie est coupée en deux`);
	}
});

test('les 5 Rangs de Créature forment une seule entrée', () => {
	const ranks = codex.entries.get('creatures/creatures')!;
	assert.deepEqual(ranks.sections[0].items?.map((i) => i.title), ['1 point', '2 points', '3 points', '4 points', '5 points']);
	assert.ok(codex.entries.has('creatures/les-rangs-sont-indicatifs'));
});

test('une recherche gardée se relit à l’identique', () => {
	for (const q of ['Eau', 'Eau ET Ténèbres', 'Eau OU Ténèbres SAUF Feu']) {
		const { terms, mode } = parseQuery(q);
		assert.equal(formatQuery({ terms, mode: mode ?? 'all' }), q);
	}
});

test('fautes de frappe', () => {
	const entries = [...codex.entries.values()];
	const vocab = makeVocabulary(entries.map((e) => e.name), entries.map((e) => e.text));
	assert.equal(correct('Tenbres', vocab), 'Ténèbres');
	assert.equal(correct('Beautée', vocab), 'Beauté');
	assert.equal(correct('Ténèbres', vocab), null);
	assert.equal(correct('xyzzyqq', vocab), null);
});

test('termes de règles et entrées cités dans un texte', () => {
	const link = makeLinker(codex);
	const self = codex.entries.get('spheres/beaute')!;
	const cited = (text: string) => link(text, self).map((m) => [text.slice(m.start, m.end), m.to ?? m.define!.tab?.id ?? m.define!.entries[0].id]);
	assert.deepEqual(cited('Dépensez du Momentum pour obtenir +1 Amélioration.'), [['Momentum', 'momentum'], ['Amélioration', 'mecades/ameliorations-et-complications']]);
	assert.deepEqual(cited('La Sphère du Feu, vos points en Sage.'), [['Feu', 'spheres/feu'], ['Sage', 'vocations/sage']]);
	// Mots courants, et l'entrée elle-même : pas de lien.
	assert.deepEqual(cited('Feu nourri. Sage décision. La Sphère de la Beauté.'), []);
	assert.deepEqual(cited('la réserve de Dommages Collatéraux').map((c) => c[1]), ['collateraux']);
	for (const e of codex.entries.values())
		for (const x of e.sections) {
			let pos = 0;
			for (const m of link(x.text ?? '', e)) {
				assert.ok(m.start >= pos && m.end > m.start, e.id);
				pos = m.end;
			}
		}
});

test('une adresse abîmée ne bloque pas le Codex', () => {
	assert.equal(fromHash('#dons/%C3%A9clair'), 'dons/éclair');
	assert.equal(fromHash('#dons/%E9'), 'dons/%E9');
});
