import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChemins, cheminGaps, competenceTaken, freeSkillDots, samePriority, deedState, nameGuideCascade, nextDeed, openTalentSlots, removeEchelle, setApproche, setRang, tickHealth } from '../src/lib/fiche/rules.ts';
import { COMPETENCES, prepareSheet, readExport, sameContent, fitSegments } from '../src/lib/fiche/sheet.ts';
import { of } from '../src/lib/fiche/types.ts';

test('ouvrir une fiche ne perd aucun champ, même inconnu ou pas encore repris', () => {
	const raw = {
		personnage: 'Brann', champInconnu: { a: [1] }, reliques: [{ nom: 'Mjöllnir', x: 1 }], notes: 'ancien format',
		comp: { culture: { v: [1, 2, 0, 0, 0], check: true, spec: 'Runes', cheminLocked: [false, false, false, false, false], extra: 1 }, vieille: 3 },
		vocations: [{ level: 2, name: 'Sage', talents: ['A', 'B', '', '', ''], extra: 'x' }],
		conditions: [{ name: 'Blessé', effet: '', resolution: '', check: true, mj: true }]
	};
	const d = prepareSheet(raw) as Record<string, any>;
	for (const k of ['champInconnu', 'conditions'] as const) assert.deepEqual(d[k], raw[k]);
	assert.deepEqual({ nom: d.reliques[0].nom, x: d.reliques[0].x }, raw.reliques[0]);
	assert.deepEqual(d.comp.culture, raw.comp.culture);
	assert.equal(d.comp.vieille, 3);
	assert.deepEqual(d.vocations[0], raw.vocations[0]);
	assert.equal(d.vocations.length, 3);
	// Une fiche déjà préparée ne bouge plus : l'ouvrir n'est pas la modifier.
	assert.deepEqual(prepareSheet(d as never), d);
});

test('fiche vide ou ancienne : nom repris, anciens niveaux chiffrés convertis', () => {
	const d = prepareSheet({ attr: { force: 3 } } as never, 'Astrid');
	assert.equal(d.personnage, 'Astrid');
	assert.deepEqual(d.attr.force, [1, 1, 1, 0, 0]);
	assert.deepEqual(d.attr.ruse, [0, 0, 0, 0, 0]);
	assert.equal(prepareSheet(null, '(Sans nom)').personnage, '');
	assert.equal(Object.keys(d.comp).length, COMPETENCES.length);
});

test('Chemins : points verrouillés, cumulés et plafonnés, points du joueur décalés', () => {
	const d = prepareSheet(null);
	d.comp.culture.v = [1, 2, 3, 0, 0];
	d.chemins.origine = { ...d.chemins.origine, priorite: '3', comp1: 'Culture' };
	d.chemins.role = { ...d.chemins.role, priorite: '1', comp1: 'Culture' };
	applyChemins(d);
	assert.deepEqual(d.comp.culture.cheminLocked, [true, true, true, true, false]);
	assert.deepEqual(d.comp.culture.v, [0, 0, 0, 0, 1]);
	assert.equal(d.comp.culture.check, true);
	assert.ok(competenceTaken(d, 'pantheon', 'comp1', 'Culture'));
	assert.ok(competenceTaken(d, 'role', 'comp2', 'Culture'));
	assert.ok(!competenceTaken(d, 'role', 'comp1', 'Culture'));
	assert.deepEqual(d.comp.culture.reste, [2, 3], 'ce qui dépasse cinq attend de côté');
	d.chemins.role.comp1 = '';
	applyChemins(d);
	assert.deepEqual(d.comp.culture.v, [0, 1, 2, 3, 0], 'et revient');
	assert.ok(!('reste' in d.comp.culture));
});

test('Chemins : un interrupteur éteint retire ses points et ses choix, rallumé il les rend', () => {
	const d = prepareSheet({ ichorDivin: true });
	d.comp.culture.v = [1, 1, 1, 0, 0];
	d.chemins.pantheon = { ...d.chemins.pantheon, priorite: '1', comp1: 'Culture' };
	d.chemins.role = { ...d.chemins.role, comp1: 'Culture' };
	applyChemins(d);
	assert.deepEqual(d.comp.culture.v, [0, 0, 0, 1, 1]);
	assert.ok(competenceTaken(d, 'origine', 'comp1', 'Culture'));
	d.ichorDivin = false;
	applyChemins(d);
	assert.deepEqual([d.comp.culture.v, d.comp.culture.cheminLocked.some(Boolean)], [[1, 1, 1, 0, 0], false]);
	assert.ok(!competenceTaken(d, 'origine', 'comp1', 'Culture'));
	assert.equal(d.chemins.pantheon.comp1, 'Culture');
	d.ichorDivin = true;
	applyChemins(d);
	assert.deepEqual(d.comp.culture.v, [0, 0, 0, 1, 1]);
});

test('Approche, Rang et Talents Immortels', () => {
	const d = prepareSheet(null);
	setApproche(d, 'finesse');
	setApproche(d, 'puissance');
	assert.deepEqual([d.attr.ruse[1], d.attr.force[1], d.approche], [0, 1, 'puissance']);
	setApproche(d, 'puissance');
	assert.deepEqual([d.attr.force[0], d.approche], [0, '']);
	Object.assign(d, { legendTotal: 9, legendSpent: 6 });
	setRang(d, 'heros');
	assert.deepEqual([d.legendTotal, d.legendSpent], [4, 4]);
	const immortal = (n: string) => n === 'I';
	const v = (level: number, ...talents: string[]) => ({ level, name: 'Sage', talents });
	assert.deepEqual(openTalentSlots(v(3, 'a', 'b', 'c'), immortal), [0, 1, 2]);
	assert.deepEqual(openTalentSlots(v(3, 'I', 'b', 'c'), immortal), [0, 1]);
	assert.deepEqual(openTalentSlots(v(4, 'a', '', 'I', ''), immortal), [0, 1, 2]);
});

test('supprimer une Échelle défait son lien avec un Royaume', () => {
	const d = prepareSheet({ echelles: [{ id: 'e1', type: 'Taille', niveau: 2 }], royaumes: [{ nom: 'R', echelleId: 'e1' }] });
	removeEchelle(d, 'e1');
	assert.deepEqual([d.echelles, d.royaumes.map((r) => [r.nom, r.echelleId])], [[], [['R', null]]]);
});

test('comparaison sans tenir compte de l’ordre, et lecture d’un export', () => {
	assert.ok(sameContent({ a: 1, b: [{ c: 2, d: 3 }] }, { b: [{ d: 3, c: 2 }], a: 1 }));
	assert.ok(!sameContent({ a: 1 }, { a: 1, b: 0 }));
	assert.equal(readExport('{"personnage":"Brann"}').personnage, 'Brann');
	for (const bad of ['zut', '[]', '{"x":1}']) assert.throws(() => readExport(bad), /pas une fiche/);
});

test('Actes : vide, réussi, échoué, vide ; les anciennes valeurs restent lisibles', () => {
	assert.deepEqual([undefined, 1, 3].map(nextDeed), [1, 3, 0]);
	assert.deepEqual([true, false, 2].map(deedState), [1, 0, 2]);
	assert.equal(nextDeed(2), 3);
});

test('Case de santé : crée une Blessure liée, sans doublon, et ne retire rien seule', () => {
	const d = prepareSheet(null);
	const mark = { checked: false, description: '' };
	assert.equal(tickHealth(d, mark, 'Contusion'), undefined);
	assert.equal(d.conditions.length, 1);
	assert.equal(d.conditions[0].blessure?.sante, 'Contusion');
	d.conditions[0].name = 'Côtes fêlées';
	assert.equal(tickHealth(d, mark, 'Contusion')?.name, 'Côtes fêlées');
	assert.equal(d.conditions.length, 1);
	tickHealth(d, mark, 'Contusion');
	assert.equal(d.conditions.length, 1);
	tickHealth(d, { checked: false, description: '' }, 'Sain');
	assert.equal(d.conditions.length, 1);
	assert.deepEqual(prepareSheet(d), d);
});

test('Privilèges : anciennes formes converties, champs inconnus gardés, ouverture sans effet la seconde fois', () => {
	const d = prepareSheet({
		guides: [{ nom: 'Mímir', spheres: ['Magie'], titreLegendaire: 'La tête coupée', autre: 1 }],
		sanctuaires: [{ nom: 'Le phare', spheres: [{ name: 'Feu', theme: 'Veiller' }] }],
		sectes: [{ nom: 'Les Forgerons', condNom: 'Dette', competences: ['Science'] }],
		mutations: [{ nom: 'Écailles', avantages: ['Dur'] }]
	} as never) as Record<string, any>;
	assert.deepEqual(d.guides[0].spheres, [{ name: 'Magie', theme: '' }]);
	assert.deepEqual(d.guides[0].titresLegendaires, ['La tête coupée']);
	assert.equal(d.guides[0].autre, 1);
	assert.equal(d.guides[0].competences.length, 2);
	assert.deepEqual(d.sanctuaires[0].spheres, [{ name: 'Feu', theme: 'Veiller' }]);
	assert.deepEqual(d.sectes[0].competences, ['Science', '', '']);
	assert.deepEqual(d.mutations[0].avantages, ['Dur', '', '', '', '']);
	assert.deepEqual(prepareSheet(d as never), d);
});

test('Cascade d’un Guide : créée une fois, puis renommée', () => {
	const d = prepareSheet({ guides: [{ nom: 'Mímir' }] } as never);
	const slot = d.guides[0].competences[0];
	nameGuideCascade(d, slot, 'C');
	nameGuideCascade(d, slot, 'Conseil');
	assert.deepEqual(d.cascades.map((c) => [c.id, c.nom]), [[slot.cascadeRef, 'Conseil']]);
});

test('Combat & Lore : anciennes formes converties, ouverture sans effet la seconde fois', () => {
	const d = prepareSheet({
		initiative: '5',
		segmentDefinition: { Meurtri: { count: 1, casesBonus: 1, penalite: 2 } },
		segments: [{ nom: 'Corps', marks: { Meurtri: [true] } }],
		actesPasses: ['Vaincre Fenrir'],
		notes: 'ancien texte'
	} as never);
	assert.equal(d.initiative, 5);
	assert.equal(d.formes[0].nom, 'Forme de base');
	assert.deepEqual(d.formes[0].segments[0].marks.Meurtri.map((m) => m.checked), [true, false]);
	assert.deepEqual(d.actesPasses, [{ nom: 'Vaincre Fenrir', statut: '', legende: '' }]);
	assert.deepEqual(d.notesBlocs, [{ titre: 'Notes', texte: 'ancien texte' }]);
	assert.ok(!('notes' in d) && !('segments' in d));
	assert.deepEqual(prepareSheet(d as never), d);
});

test('Barre de Vie : réduire les cases ne perd pas les Blessures déjà notées', () => {
	const d = prepareSheet({ formes: [{ nom: 'F', segmentDefinition: { Meurtri: { count: 2 } }, segments: [{ nom: 'S' }] }] } as never);
	const [f] = d.formes;
	f.segments[0].marks.Meurtri[1].checked = true;
	f.segmentDefinition.Meurtri.count = 1;
	fitSegments(f);
	f.segmentDefinition.Meurtri.count = 3;
	fitSegments(f);
	assert.deepEqual(f.segments[0].marks.Meurtri.map((m) => m.checked), [false, true, false]);
});

test('nom d’un personnage après « de »', () => {
	assert.deepEqual(['Brann', 'Aliénor', 'Éole', 'Hilda', 'Œdipe'].map(of), ['de Brann', 'd’Aliénor', 'd’Éole', 'de Hilda', 'd’Œdipe']);
});

test('Chemins : une fiche d’avant le cumul signale l’écart sans être modifiée', () => {
	const d = prepareSheet(null);
	d.chemins.origine = { ...d.chemins.origine, priorite: '2', comp1: 'Culture' };
	d.chemins.role = { ...d.chemins.role, priorite: '1', comp1: 'Culture' };
	d.comp.culture.cheminLocked = [true, true, true, false, false];
	d.comp.culture.v = [0, 0, 0, 1, 0];
	const [gap] = cheminGaps(d);
	assert.deepEqual([gap.name, gap.before, gap.after], ['Culture', { red: 3, total: 4, aside: 0 }, { red: 5, total: 5, aside: 1 }]);
	assert.deepEqual(d.comp.culture.v, [0, 0, 0, 1, 0]);
	assert.equal(freeSkillDots(d), 1);
	applyChemins(d);
	assert.deepEqual(cheminGaps(d), []);
	assert.equal(freeSkillDots(d), 1, 'le point mis de côté compte toujours');
	assert.deepEqual(samePriority(d), []);
	d.chemins.role.priorite = '2';
	assert.deepEqual(samePriority(d), [{ priorite: '2', chemins: ['Origine', 'Rôle'] }]);
});
