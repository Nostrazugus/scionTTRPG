import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ARCHETYPES } from '../src/lib/registre/archetypes.ts';
import { applyArchetype, BLANK, combatText, copyEntity, prepareRegistre, resize, textOf, type Pnj } from '../src/lib/registre/registre.ts';
import { activeForme, addForme, defenseOf, detail, dropForme, dropSegment, formeOut, healVie, isHurt, makeSegments, markKey, penalty, segmentOut, stateOf, takeModel, ticked, toggle, toModel } from '../src/lib/registre/vie.ts';

const npc = (more: Partial<Pnj> = {}): Pnj => ({ ...BLANK.pnj(), nom: 'Hydre', antSante: '3', antDef: '4', ...more });

test('barre simple : ajouter une case, retirer d’abord une vide, en garder une', () => {
	const p = npc({ antDegs: [2] });
	resize(p, 1);
	assert.deepEqual([p.antSante, p.antDegs], ['4', [2]]);
	for (let i = 0; i < 3; i++) resize(p, -1);
	assert.deepEqual([p.antSante, p.antDegs], ['1', [1]]);
	resize(p, -1);
	resize(p, 1);
	assert.deepEqual([p.antSante, p.antDegs], ['2', [1]]);
	const empty = npc({ antSante: '' });
	resize(empty, 1);
	assert.equal(empty.antSante, '1');
});
test('passer à la barre détaillée garde cases et blessures ; revenir puis repasser la retrouve', () => {
	const p = npc({ antNombre: '2', antDegs: [1, 3] });
	detail(p);
	const f = activeForme(p.vie!);
	const s = f.segments[0].id;
	assert.deepEqual([f.segmentDefinition.Contusion.count, ticked(f, 0, s).length, ticked(f, 1, s).length], [3, 1, 3]);
	assert.deepEqual([formeOut(f, 0), formeOut(f, 1)], [false, true]);
	f.nom = 'Vraie';
	p.vie!.on = false;
	detail(p);
	assert.deepEqual([p.vie!.on, p.vie!.formes[0].nom, p.antSante], [true, 'Vraie', '3']);
});
test('hors combat sans compter l’Armure Dure ; il tombe quand tous ses Segments sont tombés', () => {
	const p = npc();
	makeSegments(p, 2, 1);
	const f = activeForme(p.vie!);
	f.segmentDefinition.Sain.count = 1;
	const [a, b] = f.segments.map((s) => s.id);
	toggle(f, markKey(0, a, 'Sain', 0));
	assert.equal(segmentOut(f, 0, a), false);
	toggle(f, markKey(0, a, 'Contusion', 0));
	assert.deepEqual([segmentOut(f, 0, a), formeOut(f, 0)], [true, false]);
	toggle(f, markKey(0, b, 'Contusion', 0));
	assert.equal(formeOut(f, 0), true);
	dropSegment(f, b);
	assert.equal(Object.keys(f.marks).length, 2);
	healVie(p.vie!);
	assert.equal(isHurt(p.vie!), false);
});
test('pénalité de la case la plus grave, par exemplaire', () => {
	const p = npc({ antNombre: '2' });
	detail(p);
	const f = activeForme(p.vie!);
	const s = f.segments[0].id;
	Object.assign(f.segmentDefinition, { Contusion: { count: 1, casesBonus: 0, penalite: 1 }, Meurtri: { count: 0, casesBonus: 1, penalite: 2 }, 'Hors-Jeu': { count: 1, casesBonus: 0, penalite: 0 } });
	for (const t of ['Contusion', 'Meurtri', 'Hors-Jeu']) toggle(f, markKey(0, s, t, 0));
	assert.deepEqual([penalty(f, 0), penalty(f, 1)], [2, 0]);
});
test('Formes : Défense propre ou celle du PNJ, blessures gardées, la dernière reste', () => {
	const p = npc();
	detail(p);
	const first = p.vie!.active;
	toggle(p.vie!.formes[0], markKey(0, p.vie!.formes[0].segments[0].id, 'Contusion', 0));
	assert.equal(defenseOf(p), '4');
	addForme(p.vie!);
	activeForme(p.vie!).def = '2';
	assert.equal(defenseOf(p), '2');
	dropForme(p.vie!, p.vie!.active);
	assert.deepEqual([p.vie!.active, isHurt(p.vie!)], [first, true]);
	dropForme(p.vie!, first);
	assert.equal(p.vie!.formes.length, 1);
	p.vie!.on = false;
	assert.equal(defenseOf(p), '4');
});
test('copie et modèle : la barre sans les blessures, l’original intact', () => {
	const p = npc({ antDegs: [2] });
	detail(p);
	const q = copyEntity(p, 'pnj', 'Hydre 2');
	assert.deepEqual([isHurt(q.vie!), isHurt(p.vie!)], [false, true]);
	const r = npc();
	const m = toModel('Hydre', p.vie!);
	takeModel(r, m);
	activeForme(r.vie!).segmentDefinition.Contusion.count = 9;
	assert.deepEqual([isHurt(r.vie!), m.formes[0].segmentDefinition.Contusion.count, r.vie!.formes[0].id === m.formes[0].id], [false, 3, false]);
});
test('relire le registre : barre et modèles gardés tels quels, barre abîmée réparée, anciens PNJ inchangés', () => {
	const p = npc({ antDegs: [1] });
	detail(p);
	const r = prepareRegistre({ pnj: [p, { id: 'vieux', antSante: 2 }, { id: 'x', vie: { on: true, formes: 'non' } }], meta: { v2: { barres: [toModel('M', p.vie!)] } } });
	assert.deepEqual(r.pnj[0].vie, p.vie);
	assert.equal('vie' in r.pnj[1], false);
	assert.equal(r.pnj[2].vie!.active, r.pnj[2].vie!.formes[0].id);
	assert.deepEqual(prepareRegistre(JSON.parse(JSON.stringify(r))), r);
	assert.ok(!textOf(r.pnj[0]).includes('forme-'));
});
test('texte, et archétype qui laisse la barre détaillée', () => {
	const p = npc({ antDegs: [] });
	makeSegments(p, 3, 6);
	applyArchetype(p, ARCHETYPES.find((a) => a.nom === 'Rejeton Titanesque')!);
	const f = activeForme(p.vie!);
	assert.deepEqual([f.segments.length, f.segmentDefinition.Contusion.count, p.antSante], [3, 6, '10']);
	f.segments[0].nom = 'Tête gauche';
	assert.match(combatText(p), /Vie ; 3 Segments \(Tête gauche, Segment 2, Segment 3\), chacun : Contusion 6/);
	assert.ok(!combatText(p).includes('Santé :'));
});

test('état montré aux joueurs : quatre mots, sans l’Armure Dure, sur la Forme active', () => {
	const words = [0, 1, 2, 3, 4].map((n) => stateOf(npc({ antSante: '4', antDegs: [n] })));
	assert.deepEqual(words, ['Indemne', 'Blessé', 'Mal en point', 'Mal en point', 'Hors combat']);
	assert.equal(stateOf(npc({ antSante: '' })), '');
	const p = npc({ antSante: '3' });
	detail(p);
	const f = activeForme(p.vie!);
	f.segmentDefinition.Sain.count = 5;
	toggle(f, markKey(0, f.segments[0].id, 'Sain', 0));
	assert.equal(stateOf(p), 'Indemne');
	toggle(f, markKey(0, f.segments[0].id, 'Contusion', 0));
	assert.equal(stateOf(p), 'Blessé');
	addForme(p.vie!);
	assert.equal(stateOf(p), 'Indemne');
});

test('état d’un groupe : toutes ses cases réunies, et combien sont debout', () => {
	const group = (antDegs: number[]) => stateOf(npc({ antSante: '2', antNombre: '3', antDegs }));
	assert.deepEqual([group([]), group([2]), group([2, 1]), group([2, 2, 2])], ['Indemne · 3 debout', 'Blessé · 2 debout', 'Mal en point · 2 debout', 'Hors combat']);
});
