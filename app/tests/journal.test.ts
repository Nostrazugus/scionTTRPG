import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { buildCodex } from '../src/lib/codex/catalog.ts';
import type { ScionData } from '../src/lib/data/scion-data.ts';
import { chapters, filterArticles, lastSession, sessionDate, timeline } from '../src/lib/journal/journal.ts';
import { bare, blocks, dropCap, linkMention, makeMentions } from '../src/lib/journal/text.ts';
import { placeMentions } from '../src/lib/journal/places.ts';
import type { Article, Reveal } from '../src/lib/supabase/journal.ts';

let n = 0;
const article = (v: Partial<Article>): Article =>
	({ id: `a${++n}`, title: '', body: '', kind: 'recit', session_number: null, session_date: null, signed_as: null, signed_character: null, visibility: 'tous', images: [], author_id: 'lea', created_at: `2026-12-${String(n).padStart(2, '0')}T20:00:00Z`, comments: [], reactions: [], ...v }) as Article;

test('texte : mise en forme lue, anciens articles inchangés', () => {
	const b = blocks('## Titre\nUn **gras** et *italique*.\nSuite\n\n> Halte !\n> — Baldr\n• un\n• deux\n\n✦ ✦ ✦\n- Un dialogue');
	assert.deepEqual(b.map((x) => x.kind), ['h', 'p', 'quote', 'list', 'sep', 'p']);
	assert.deepEqual(b[1], { kind: 'p', spans: [{ text: 'Un ' }, { text: 'gras', bold: true }, { text: ' et ' }, { text: 'italique', italic: true }, { text: '.\nSuite' }] });
	assert.equal(b[2].kind === 'quote' && b[2].who, 'Baldr');
	assert.deepEqual(blocks('2 * 3 = 6 <script>'), [{ kind: 'p', spans: [{ text: '2 * 3 = 6 <script>' }] }]);
	assert.match(bare('**Le** [Baldr](codex:divinites/baldr)\n\n• a\n• b'), /^Le Baldr\na b\s*$/);
});

test('lettrine : premier paragraphe assez long, commençant par une lettre', () => {
	assert.equal(dropCap(blocks('A'.repeat(200))), true);
	assert.equal(dropCap(blocks('Court.')), false);
	assert.equal(dropCap(blocks('« ' + 'a'.repeat(300))), false);
	assert.equal(dropCap(blocks('## T\n' + 'a'.repeat(300))), false);
});

test('nouvel article : la dernière séance racontée est proposée', () => {
	assert.deepEqual(lastSession([]), { session_number: null, session_date: null });
	const list = [article({ session_number: 4, session_date: '2026-12-10' }), article({ session_number: 3, session_date: '2026-12-03' }), article({})];
	assert.deepEqual(lastSession(list), { session_number: 4, session_date: '2026-12-10' });
});

test('séances : date la plus fréquente, frise, filtres et livre', () => {
	n = 0;
	const list = [
		article({ session_number: 1, session_date: '2026-11-01', body: 'Le Bifröst brûle' }),
		article({ session_number: 2, session_date: '2026-12-02', author_id: 'tom', signed_as: 'Brann' }),
		article({ session_number: 2, session_date: '2026-12-03', kind: 'note' }),
		article({ session_number: 2, session_date: '2026-12-03', visibility: 'mj' }),
		article({ visibility: 'cache' }),
		article({ kind: 'lettre' })
	];
	const ids = (a: Article[]) => a.map((x) => x.id);
	assert.equal(sessionDate(list, 2), '2026-12-03');
	assert.deepEqual(timeline(list).map((s) => s.number), [null, 2, 1]);
	assert.deepEqual(timeline(list.slice(0, 4)).map((s) => ids(s.articles)), [['a4', 'a3', 'a2'], ['a1']]);
	const none = { text: '', session: '', kind: '', who: '' };
	assert.deepEqual(ids(filterArticles(list, { ...none, text: 'BIFROST le' })), ['a1']);
	assert.deepEqual(ids(filterArticles(list, { ...none, who: 'p:Brann' })), ['a2']);
	assert.deepEqual(ids(filterArticles(list, { ...none, session: 'sans', kind: 'lettre' })), ['a6']);
	assert.deepEqual(chapters(list, { session: '', notes: false }).map((s) => [s.number, ids(s.articles)]), [[1, ['a1']], [2, ['a2']], [null, ['a6']]]);
	assert.deepEqual(chapters(list, { session: '2', notes: true }).map((s) => ids(s.articles)), [['a2', 'a3']]);
});

test('Codex : proposé une fois, jamais imposé', () => {
	const { meta, ...lists } = JSON.parse(readFileSync(new URL('../static/data/scion-data.json', import.meta.url), 'utf8'));
	const find = makeMentions(buildCodex({ meta, lists } as ScionData));
	const body = 'Baldr sourit. Baldr part. Le feu couve.';
	const [m, ...rest] = find(body, []);
	assert.equal(m.text, 'Baldr');
	assert.equal(rest.length, 0);
	const linked = linkMention(body, m, m.entries[0]);
	assert.match(linked, /^\[Baldr\]\(codex:[\w-]+\/[\w-]+\) sourit\. Baldr part/);
	assert.deepEqual(find(linked, []), []);
	assert.deepEqual(find(body, ['Baldr']), []);
	assert.deepEqual(find('Baldrique', []), []);
});

test('lieux : nommés en entier ou par leur nom propre', () => {
	const place = (id: string, title: string) => ({ id, title }) as Reveal;
	const places = [place('a', 'Tour de la Babote'), place('b', 'Phare de Palavas'), place('c', 'Marché de Palavas'), place('d', 'Caverne')];
	const found = (body: string, skip: string[] = []) => placeMentions(body, places, skip).map((m) => `${m.place.id}:${m.text}`);
	assert.deepEqual(found('Rendez-vous à la Babote.'), ['a:Babote']);
	assert.deepEqual(found('La Tour de la Babote brûle'), ['a:Tour de la Babote']);
	assert.deepEqual(found('Vers Palavas'), [], 'deux lieux portent ce nom');
	assert.deepEqual(found('le Phare de Palavas'), ['b:Phare de Palavas']);
	assert.deepEqual(found('Babotement dans la caverne'), []);
	assert.deepEqual(found('Babote', ['a']), []);
});
