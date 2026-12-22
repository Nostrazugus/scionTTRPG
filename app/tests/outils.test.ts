import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { ScionData } from '../src/lib/data/scion-data.ts';
import { ARCHETYPES } from '../src/lib/registre/archetypes.ts';
import { addPick, adjustments, applied, build, meets, newDraft, noEclats, prereq, removePick, roll, rowOf, setArchetype, talentPool } from '../src/lib/registre/generateur.ts';
import { backup, copyEntity, draw, entries, imagesOf, keepImages, place, prepareRegistre, readBackup, removeEntity, textOf, type Kind } from '../src/lib/registre/registre.ts';
import { encounterFor } from '../src/lib/registre/rencontres.ts';
import { edges, layout, NODE, segment, type Link } from '../src/lib/registre/toile.ts';

const lists = JSON.parse(readFileSync(new URL('../static/data/scion-data.json', import.meta.url), 'utf8')) as ScionData['lists'];
const arch = (nom: string) => ARCHETYPES.find((a) => a.nom === nom)!;
/** Hasard rejouable. */
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

test('générateur : tout archétype respecte livres, prérequis et doublons', () => {
	for (const a of ARCHETYPES)
		for (let seed = 1; seed < 40; seed++) {
			const g = newDraft();
			g.nq = g.ne = '3';
			setArchetype(lists, g, a.nom, dice(seed));
			const names = g.q.map((p) => p.nom);
			assert.equal(new Set(names).size, names.length, a.nom);
			for (const p of g.q) if (!p.auto) assert.notEqual(meets(prereq('q', rowOf(lists, 'q', p.nom)), a), false, `${a.nom} ${p.nom}`);
			for (const p of g.e) assert.notEqual(meets(prereq('e', rowOf(lists, 'e', p.nom)), a), false, `${a.nom} ${p.nom}`);
			if (noEclats(a)) assert.equal(g.e.length, 0);
			if (names.includes('Régénération')) assert.ok(names.includes('Vulnérabilité'));
			assert.ok(Number(build(lists, g).antSante) >= 1);
		}
});
test('générateur : ce qui est gardé survit, le reste est relancé', () => {
	const g = newDraft();
	setArchetype(lists, g, 'Némésis', dice(3));
	addPick(lists, g, 'q', 'Régénération');
	assert.equal(g.q.find((p) => p.nom === 'Vulnérabilité')?.auto, 'dep');
	g.q.find((p) => p.nom === 'Vulnérabilité')!.prec = 'feu';
	roll(lists, g, ['q'], dice(9));
	assert.equal(g.q.find((p) => p.nom === 'Régénération')?.lock, true);
	assert.equal(g.q.find((p) => p.nom === 'Vulnérabilité')?.prec, 'feu');
	assert.ok(build(lists, g).antQual?.includes('Vulnérabilité (feu)'));
	removePick(lists, g, 'q', g.q.findIndex((p) => p.nom === 'Régénération'));
	assert.ok(!g.q.some((p) => p.auto === 'dep'));
});
test('générateur : Qualités d’office, Talent du Titan et patron', () => {
	const g = newDraft();
	setArchetype(lists, g, 'Rejeton', dice(5));
	assert.deepEqual([g.q[0].nom, g.q[0].auto, g.q[0].lock, g.ne], ['Tactiques de Groupe', 'arch', true, '0']);
	g.patron = 'titan:Jörd';
	setArchetype(lists, g, 'Serviteur Titanesque', dice(5));
	assert.ok(!g.q.some((p) => p.auto === 'arch'));
	const t = talentPool(lists, g).find((x) => x.nom === g.talent)!;
	assert.ok(['Gardien', 'Amant', 'Primordial'].includes(t.vocation));
	const p = build(lists, g);
	assert.equal(p.nom, 'Serviteur Titanesque de Jörd');
	assert.ok(p.antQual!.includes(g.talent) && p.pantheon === 'Æsir');
});
test('prérequis : noms emboîtés et « ou supérieur »', () => {
	assert.equal(meets('Archétype Rejeton Titanesque ou Serviteur Titanesque', arch('Rejeton')), false);
	assert.equal(meets('Archétype Rejeton Titanesque ou Serviteur Titanesque', arch('Rejeton Titanesque')), true);
	assert.equal(meets('Archétype Rival ou supérieur', arch('Némésis')), true);
	assert.equal(meets('Archétype Rival ou supérieur', arch('Sbire')), false);
	assert.equal(meets('Qualité Vulnérabilité', arch('Sbire')), null);
});
test('ajustements : cochés d’office sauf les conditionnels', () => {
	const g = newDraft();
	for (const q of lists.qualites) g.q.push({ nom: String(q.nom), prec: '', lock: false, auto: '' });
	const all = adjustments(lists, g);
	assert.ok(all.length > 2);
	assert.ok(all.every((x) => applied(g, x) === !x.sometimes));
	const [first] = all;
	const before = build(lists, g);
	g.adj[first.key] = !applied(g, first);
	assert.notDeepEqual([build(lists, g).antDef, build(lists, g).antSante], [before.antDef, before.antSante]);
});
test('repères de rencontre selon la Légende', () => assert.deepEqual([0, 2, 3, 12].map((n) => encounterFor(n).min), [-99, 1, 3, 5]));

const kinds = new Map<string, Kind>([['a', 'pj'], ['b', 'pnj'], ['l', 'lieux']]);
const link = (from: string, to: string, note = '', destin = 0): Link => ({ from, to, note, fate: !!destin, destin, secret: false });
test('toile : un sens, réciproque, asymétrique, rattachement', () => {
	assert.deepEqual(edges(kinds, [link('b', 'a', 'Rival')]).map((e) => [e.from, e.to, e.heads]), [['b', 'a', 1]]);
	assert.equal(edges(kinds, [link('a', 'b', 'Amitié', 2), link('b', 'a', 'amitié', 2)])[0].heads, 2);
	const two = edges(kinds, [link('a', 'b', 'Rival', 2), link('b', 'a', 'Le méprise')]);
	assert.deepEqual(two.map((e) => [e.from, e.note, e.destin, e.heads, e.paired]), [['a', 'Rival', 2, 1, true], ['b', 'Le méprise', 0, 1, true]]);
	assert.deepEqual(edges(kinds, [link('a', 'l', 'Repaire'), link('l', 'a')]).map((e) => e.heads), [0]);
	// Le même lien dans le registre et sur la fiche ne compte qu'une fois.
	assert.deepEqual(edges(kinds, [link('a', 'b', 'Rival'), link('a', 'b', 'rival', 3)]).map((e) => [e.note, e.destin]), [['rival', 3]]);
	assert.deepEqual(edges(kinds, [link('a', 'zzz'), link('a', 'a')]), []);
});
test('toile : cadres séparés, places retenues, même dessin à chaque fois', () => {
	const ids = Array.from({ length: 40 }, (_, i) => `n${i}`);
	const pairs = ids.slice(1).map((id, i) => ({ from: id, to: ids[Math.floor(i / 3)] }));
	const at = layout(ids, pairs, { n3: { x: 10, y: 20 } });
	assert.deepEqual(at.n3, { x: 10, y: 20 });
	assert.deepEqual(layout(ids, pairs, { n3: { x: 10, y: 20 } }), at);
	for (const a of ids) for (const b of ids) if (a < b) assert.ok(Math.abs(at[a].x - at[b].x) >= NODE.w || Math.abs(at[a].y - at[b].y) >= NODE.h, `${a} ${b}`);
	assert.equal(segment({ x: 0, y: 0 }, { x: 60, y: 10 }), null);
	assert.deepEqual(segment({ x: 0, y: 0 }, { x: 400, y: 0 }), { x1: 89, y1: 0, x2: 311, y2: 0 });
});

test('tables, places et carte : enregistrées, nettoyées, stables', () => {
	const r = prepareRegistre({ meta: { v2: { tables: [{ id: 't', nom: 'Noms', entrees: 'a\n\n b ' }, 3], toile: { x: { x: 1, y: 2 }, y: { x: 'non' } }, carte: { lat: 43, lng: 3, zoom: 9 } } }, pnj: [{ id: 'x' }] });
	assert.deepEqual(entries(r.meta.v2.tables[0]), ['a', 'b']);
	assert.equal(draw(r.meta.v2.tables[0], 'a'), 'b');
	assert.equal(draw({ id: '', nom: '', entrees: 'seul' }, 'seul'), 'seul');
	assert.deepEqual(r.meta.v2.toile, { x: { x: 1, y: 2 } });
	assert.deepEqual(prepareRegistre(JSON.parse(JSON.stringify(r))), r);
	removeEntity(r, 'pnj', 'x');
	assert.deepEqual(r.meta.v2.toile, {});
	assert.deepEqual([place({ lat: '43,5', lng: '3' }), place({ lat: '', lng: '3' }), place({ lat: '99', lng: '3' })], [{ lat: 43.5, lng: 3 }, null, null]);
});
test('sauvegarde : aller-retour, très ancien format, fichier refusé', () => {
	const r = prepareRegistre({ pnj: [{ id: 'p', nom: 'Hrungr' }], meta: { titre: 'Olympe' } });
	const back = readBackup(backup(r, { code: 'o', name: 'Olympe' }), []);
	assert.deepEqual([back.data, back.from], [r, 'Olympe']);
	const old = readBackup(JSON.stringify({ pj: [{ id: 'pj-1', nom: 'Bránn', notes: 'x', motivations: 'y' }, { id: 'pj-2', nom: 'Parti' }], pnj: [{ id: 'p', liens: [{ id: 'pj-1' }] }], seances: [{ id: 's', xp: { solo: { 'pj-1': { p: true } } } }] }), [{ id: 'c1', name: 'Brann', player: 'Léa' }]);
	assert.deepEqual([old.data.pjNotes.c1.notes, old.data.pnj[0].liens[0].id, Object.keys(old.data.seances[0].xp.solo), old.lost], ['x\n\nMotivations : y', 'c1', ['c1'], ['Parti']]);
	assert.throws(() => readBackup('{', []), /abîmé/);
	assert.throws(() => readBackup('{"a":1}', []), /pas une sauvegarde/);
});
test('images : relues, copiées, triées, hors de la recherche', () => {
	const r = prepareRegistre({ pnj: [{ id: 'p', nom: 'Hrungr', images: ['registre/t/a.jpg', 3] }], lieux: [{ id: 'l', nom: 'Forge', images: ['registre/autre/b.jpg'] }, { id: 'm', nom: 'Sans' }] });
	assert.deepEqual(imagesOf(r), ['registre/t/a.jpg', 'registre/autre/b.jpg']);
	assert.equal('images' in r.lieux[1], false);
	assert.deepEqual(copyEntity(r.pnj[0], 'pnj', 'x').images, ['registre/t/a.jpg']);
	assert.equal(textOf(r.pnj[0]).includes('registre'), false);
	keepImages(r, (p) => p.startsWith('registre/t/'));
	assert.deepEqual(imagesOf(r), ['registre/t/a.jpg']);
});
