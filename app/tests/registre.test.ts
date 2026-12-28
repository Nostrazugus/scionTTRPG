import assert from 'node:assert/strict';
import { test } from 'node:test';
import { above, applyArchetype, BLANK, bySession, citations, combatText, copyEntity, fromCodex, hit, isComing, momentumMax, nested, nextName, onTable, poolSize, prepareRegistre, removeEntity, search, settleZone, textOf, upcoming, within, xpFor, xpGroup, zonesOf, type Pnj, type Seance } from '../src/lib/registre/registre.ts';
import { ARCHETYPES } from '../src/lib/registre/archetypes.ts';
import { conditions } from '../src/lib/registre/pj.ts';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';

const old = () => ({
	version: 3,
	meta: { titre: 'Olympe', pitch: '', prochaine: 'samedi', bareme: 'Hero', collat: true },
	pools: { momentum: 4, tension: 7, collat: 2 },
	pjNotes: { c1: { tags: 'fils, dette', liens: [{ id: 'pnj-1', note: 'Rival' }], notes: 'x' } },
	pnj: [{ id: 'pnj-1', nom: 'Hrungr', antSante: 5, antDeg: '2', antQual: 'Dur comme Fer', zz: 'gardé', liens: [{ id: 'lieux-1' }, { note: 'sans cible' }] }, null],
	lieux: [{ id: 'lieux-1', nom: 'Caverne', type: 'Monde mythique' }],
	quetes: [{ id: 'quetes-1', titre: 'Gleipnir', objectifs: [{ texte: 'a', fait: 1 }, 'cassé'] }],
	seances: [{ id: 'seances-1', numero: 12, date: '2026-12-12', xp: { solo: { c1: { p: true, ct: true, autre: '2' }, c2: { p: false, ct: true } }, groupe: { tousCT: true, jalons: '2' } } }]
});

test('ancien registre : repris sans rien perdre, et stable une fois enregistré', () => {
	const r = prepareRegistre(old());
	assert.equal(r.pnj.length, 1);
	assert.deepEqual([r.pnj[0].antSante, r.pnj[0].antDegs, r.pnj[0].antQual], ['5', [2], ['Dur comme Fer']]);
	assert.equal((r.pnj[0] as unknown as { zz: string }).zz, 'gardé');
	assert.deepEqual(r.pnj[0].liens, [{ id: 'lieux-1', note: '', secret: false }]);
	assert.equal(r.lieux[0].type, 'Terra Incognita');
	assert.deepEqual(r.quetes[0].objectifs, [{ texte: 'a', fait: true }]);
	assert.equal(r.seances[0].numero, '12');
	assert.deepEqual(r.pjNotes.c1.tags, ['fils', 'dette']);
	assert.deepEqual([r.pools.momentum, r.pools.tension, r.meta.bareme], [4, 7, 'Hero']);
	assert.deepEqual(prepareRegistre(JSON.parse(JSON.stringify(r))), r);
});
test('registre vide ou abîmé', () => {
	assert.deepEqual(prepareRegistre(null).pnj, []);
	assert.deepEqual(prepareRegistre({ meta: 3, pnj: 'non', pools: null }).meta.v2.scenes, []);
});
test('XP de séance au barème Hero, rien pour un absent', () => {
	const s = prepareRegistre(old()).seances[0];
	assert.equal(xpGroup(s), 4);
	assert.equal(xpFor(s, 'c1'), 1 + 1 + 2 + 4);
	assert.equal(xpFor(s, 'c2'), 0);
	assert.equal(xpFor(s, 'inconnu'), 0);
	assert.deepEqual([0, 1, 3].map(momentumMax), [2, 2, 6]);
});
test('supprimer un élément retire tout ce qui y menait', () => {
	const r = prepareRegistre(old());
	r.meta.v2.scenes.push({ ...BLANK.scenes(), id: 'sc', qui: ['pnj-1', 'c1'], lieu: 'lieux-1' });
	r.seances[0].scenes = ['sc'];
	removeEntity(r, 'pnj', 'pnj-1');
	assert.deepEqual([r.pnj, r.pjNotes.c1.liens, r.meta.v2.scenes[0].qui], [[], [], ['c1']]);
	removeEntity(r, 'lieux', 'lieux-1');
	removeEntity(r, 'scenes', 'sc');
	assert.deepEqual([r.lieux, r.meta.v2.scenes, r.seances[0].scenes], [[], [], []]);
});
test('copies : identité neuve, santé intacte, premier numéro libre', () => {
	const p: Pnj = { ...BLANK.pnj(), nom: 'Garde', antDegs: [1], secrets: 'x' };
	const q = copyEntity(p, 'pnj', nextName('Garde', ['Garde', 'Garde 2']));
	assert.deepEqual([q.nom, q.antDegs, q.secrets, q.id === p.id], ['Garde 3', [], 'x', false]);
	assert.equal(nextName('Garde 3', ['Garde 3']), 'Garde 2');
});
test('santé : un clic coche jusqu’à la case, un second la décoche, chaque exemplaire à part', () => {
	const p: Pnj = { ...BLANK.pnj(), antSante: '3', antNombre: '2' };
	hit(p, 1, 1);
	assert.deepEqual(p.antDegs, [0, 2]);
	hit(p, 1, 1);
	assert.deepEqual(p.antDegs, [0, 1]);
});
test('archétype et bloc en texte', () => {
	const p: Pnj = { ...BLANK.pnj(), nom: 'Hrungr' };
	const nemesis = ARCHETYPES.find((a) => a.nom === 'Némésis')!;
	applyArchetype(p, nemesis);
	applyArchetype(p, nemesis);
	assert.equal(p.antNotes.split('Arsenal').length, 2);
	assert.match(combatText(p), /^Hrungr — Némésis\nRéserve primaire \(11\)\nRéserve secondaire \(9\)\nRéserve de désespoir : 6\nSanté : 5 · Défense : 4 · Initiative : 9\n/);
});
test('PNJ depuis le Codex', () => {
	const p = fromCodex('dragon', { nom: 'Bašmu', titre: 'Le Venimeux', envolee: 'Draq', vocations: ['Juge'], magies: ['Peur'], ref: 'p. 38' });
	assert.deepEqual([p.type, p.pantheon, p.codexRef, p.pouvoirs], ['Dragon', 'Envolée Draq', 'dragon:Bašmu', 'Vocations : Juge.\nMagies : Peur.\n(p. 38)']);
});
test('recherche : sans accents, tous les mots, titres d’abord', () => {
	const item = (title: string, text: string) => ({ title, text: textOf({ id: 'cache-moi', text }) });
	const items = [item('Tour', 'le géant du pic'), item('Géant du givre', ''), item('Loup', 'pic')];
	assert.deepEqual(search(items, 'geant').map((i) => i.title), ['Géant du givre', 'Tour']);
	assert.deepEqual(search(items, 'pic GÉANT').map((i) => i.title), ['Tour']);
	assert.deepEqual([search(items, '  '), search(items, 'cache-moi')], [[], []]);
});
test('noms cités et séance à venir', () => {
	assert.deepEqual(citations('Voir [[Skadi]].'), [{ text: 'Voir ', cited: false }, { text: 'Skadi', cited: true }, { text: '.', cited: false }]);
	const s = (date: string, resume = ''): Seance => ({ ...BLANK.seances(), date, resume });
	assert.deepEqual([s('2026-12-26'), s('2026-12-22'), s('2026-12-22', 'fini'), s('2026-12-12'), s(''), s('', 'fini')].map((x) => isComing(x, '2026-12-22')), [true, true, false, false, true, false]);
});
test('fiche lue par le MJ : les Conditions actives, et elles seules', () => {
	const d = prepareSheet({ conditions: [{ name: 'Hématome', check: true }, { name: 'Guérie', check: false }, { name: '', check: true }] }, 'Paul');
	assert.deepEqual(conditions(d).map((c) => c.name), ['Hématome']);
});
test('lieux dans un lieu : rangés dessous, sans se perdre en tournant en rond', () => {
	const l = (id: string, dans = '') => ({ id, dans });
	const all = [l('casino', 'palavas'), l('palavas'), l('phare', 'casino'), l('seul', 'disparu')];
	assert.deepEqual(nested(all, (x) => x.dans).map((r) => [r.item.id, r.depth]), [['palavas', 0], ['casino', 1], ['phare', 2], ['seul', 0]]);
	assert.deepEqual(within(all, 'palavas'), ['palavas', 'casino', 'phare']);
	const loop = [l('a', 'b'), l('b', 'a')];
	assert.deepEqual(nested(loop, (x) => x.dans).map((r) => r.item.id), ['a', 'b']);
	assert.deepEqual(within(loop, 'a'), ['a', 'b']);
});
test('supprimer un lieu garde ceux qu’il contient ; supprimer la quête de la Table la détache', () => {
	const r = prepareRegistre({ lieux: [{ id: 'a' }, { id: 'b', dans: 'a' }, { id: 'c', dans: 'b' }], quetes: [{ id: 'q' }], meta: { v2: { groupe: { quete: 'q', date: 'x' } } } });
	removeEntity(r, 'lieux', 'b');
	assert.deepEqual(r.lieux.map((x) => [x.id, x.dans]), [['a', ''], ['c', 'a']]);
	removeEntity(r, 'quetes', 'q');
	assert.equal(r.meta.v2.groupe, null);
});
test('quête montrée sur la Table : titre, résumé et jalons, sans crochets', () => {
	assert.deepEqual(onTable({ titre: 'Gleipnir', resume: 'Trouver [[Skadi]].', objectifs: [{ texte: 'Le col', fait: true }, { texte: ' ', fait: false }] }), { body: 'Gleipnir\n\nTrouver Skadi.', steps: [{ body: 'Le col', validated: true }] });
});

test('la séance proposée : la prochaine datée, sinon celle qui suit la dernière jouée', () => {
	const s = (numero: string, date: string, resume = '') => ({ ...BLANK.seances(), id: numero, numero, date, resume });
	const pick = (...list: Seance[]) => upcoming(list.sort(bySession), '2026-12-22')?.id;
	assert.equal(pick(s('1', '2026-12-01', 'fini'), s('2', '2026-12-30'), s('3', '2027-01-06')), '2');
	assert.equal(pick(s('1', '', 'fini'), s('2', ''), s('3', '')), '2');
	assert.equal(pick(s('1', ''), s('2', '')), '2', 'rien de noté : la plus récente');
	assert.equal(pick(s('1', ''), s('2', '2026-12-01', 'fini')), '2');
	assert.equal(pick(), undefined);
});

test('supprimer une séance garde ses notes rapides, et celles déjà perdues reviennent', () => {
	const note = (id: string, seance: string) => ({ id, at: '', texte: id, seance });
	const r = prepareRegistre({ seances: [{ id: 'a' }, { id: 'b' }], meta: { v2: { rapides: [note('1', 'a'), note('2', 'b'), note('3', 'partie')] } } } as never);
	assert.deepEqual(r.meta.v2.rapides.map((n) => n.seance), ['a', 'b', '']);
	removeEntity(r, 'seances', 'a');
	assert.deepEqual(r.meta.v2.rapides.map((n) => n.seance), ['', 'b', '']);
});

test('réserves d’un PNJ : le nombre de dés est lu au début du texte', () => {
	assert.deepEqual(['9', '7 dés', '', '—'].map(poolSize), [9, 7, 0, 0]);
});

test('zones à ranger : un lieu parent, sans toucher à ceux qui en ont déjà un', () => {
	const r = prepareRegistre({
		lieux: [
			{ id: 'v', nom: 'Montpellier', zone: 'montpellier' }, { id: 'a', nom: 'Bar', zone: 'Montpellier' }, { id: 'b', nom: 'Cave', zone: 'Montpellier ', dans: 'a' },
			{ id: 'c', nom: 'Autel', zone: 'Nord', cache: true }, { id: 'd', nom: 'Puits', zone: 'nord', dans: 'c', cache: true }, { id: 'e', nom: 'Seuil', zone: 'Lyon', dans: 'c' }, { id: 'f', nom: 'France' }
		]
	});
	assert.deepEqual(zonesOf(r.lieux).map((z) => [z.name, z.places.length, z.into?.id]), [['Lyon', 1, undefined], ['montpellier', 3, 'v'], ['Nord', 2, undefined]]);
	for (const z of zonesOf(r.lieux)) settleZone(r, z.name);
	const by = (id: string) => r.lieux.find((l) => l.id === id)!;
	assert.deepEqual([by('v').dans, by('a').dans, by('b').dans, by('b').tags], ['', 'v', 'a', []]);
	const north = r.lieux.find((l) => l.nom === 'Nord')!;
	assert.deepEqual([by('c').dans, by('d').dans, by('d').tags, north.cache], [north.id, 'c', [], true]);
	assert.deepEqual([by('e').dans, by('e').tags, r.lieux.some((l) => l.nom === 'Lyon')], ['c', ['Lyon'], false]);
	assert.deepEqual([zonesOf(r.lieux), r.lieux.length], [[], 8]);
	assert.deepEqual(above(r.lieux, 'b').map((l) => l.id), ['v', 'a']);
	by('v').dans = 'b';
	assert.deepEqual(above(r.lieux, 'b').map((l) => l.id), ['v', 'a']);
});
