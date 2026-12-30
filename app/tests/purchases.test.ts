import assert from 'node:assert/strict';
import { test } from 'node:test';
import { specialtiesOf } from '../src/lib/fiche/dice.ts';
import { linkedTalents, spherePowers } from '../src/lib/fiche/powers.ts';
import { buy, complete, explain, form, offers, OTHER, type Picked } from '../src/lib/fiche/purchases.ts';
import { prepareSheet, type Sheet } from '../src/lib/fiche/sheet.ts';
import { refundAnswers, removeAnswers, undetailed, xpLeft } from '../src/lib/fiche/xp.ts';

const row = (nom: string, detail: string) => ({ category: 'Dépense', nom, detail, description: '' });
const lists = {
	xp: [row('Talent', '10 XP'), row('Privilège', '5 XP'), row('Spécialité', '3 XP'), row('Sphère', '10 XP'), row('Débloquer Pouvoir Inné', '10 XP'), row('Débloquer Épicentre', '10 XP'), row('Transformation Draconique', '10 XP')],
	talents: [{ vocation: 'Sage', nom: 'Aura', niveau: 'Héroïque' }, { vocation: 'Sage', nom: 'Bibliothèque', niveau: 'Héroïque' }],
	spheres: [{ nom: 'Art', pouvoirInne: 'i', epicentre: 'e' }, { nom: 'Denizen : Antre', pouvoirInne: 'i' }],
	dons: [{ sphere: 'Denizen : Antre', nom: 'Terrier' }]
} as never;
const pick = (nature: string, cost: number, more: Partial<Picked> = {}): Picked => ({ nature, first: '', second: '', text: '', pourquoi: '', cost, ...more });
const sheet = (more = {}) => prepareSheet({ xpTotale: 100, ...more } as never);
/** Choisit la réponse `at` de la dernière dépense. */
const undoLast = (d: Sheet, at = 0) => refundAnswers(d, d.xpDepenses.at(-1)!)[at].act();
const labels = (d: Sheet) => refundAnswers(d, d.xpDepenses.at(-1)!).map((a) => a.label);

test('seules les dépenses utiles au personnage', () => {
	const names = (more: object) => offers(sheet(more), lists).map((p) => p.nature).slice(3);
	assert.deepEqual(names({}), []);
	assert.deepEqual(names({ titanide: true }), ['Débloquer Pouvoir Inné']);
	assert.deepEqual(names({ ichorDivin: true, heritierDraconique: true }), ['Débloquer Épicentre', 'Transformation Draconique']);
	assert.deepEqual(names({ spheres: [{ name: 'Denizen : Antre' }] }), ['Sphère']);
});

test('Spécialités : plusieurs par Compétence, chacune remboursable et proposée aux dés', () => {
	const d = sheet({ comp: { culture: { spec: 'Runes' } } });
	buy(d, pick('Spécialité', 3, { first: 'culture', text: ' Sagas ', pourquoi: 'Séance 12' }));
	assert.deepEqual([d.comp.culture.spec, d.comp.culture.specs, d.xpDepenses[0].pourquoi, xpLeft(d)], ['Runes', ['Sagas'], 'Séance 12', 97]);
	assert.deepEqual(specialtiesOf(d, []).map((s) => s.name), ['Runes', 'Sagas']);
	undoLast(d);
	assert.deepEqual([d.comp.culture.spec, d.comp.culture.specs, xpLeft(d)], ['Runes', [], 100]);
	buy(d, pick('Spécialité', 3, { first: 'culture', text: 'Sagas' }));
	d.comp.culture.specs = ['Mythes'];
	assert.deepEqual(labels(d), ['Rendre l’XP seulement']);
});

test('Talent : en plus de ceux des niveaux, pas deux fois', () => {
	const d = sheet({ vocations: [{ name: 'Sage', level: 1, talents: ['Aura'] }] });
	const second = () => form(d, lists, 'Talent', 'Sage').second!.options.map((o) => !!o.disabled);
	assert.deepEqual(second(), [true, false]);
	assert.equal(complete(form(d, lists, 'Talent', 'Sage'), pick('Talent', 10, { first: 'Sage' })), false);
	buy(d, pick('Talent', 10, { first: 'Sage', second: 'Bibliothèque' }));
	assert.deepEqual([linkedTalents(d, lists).map((t) => t.nom), second()], [['Aura', 'Bibliothèque'], [true, true]]);
	undoLast(d);
	assert.deepEqual([d.talentsAchetes, xpLeft(d)], [[], 100]);
});

test('Privilège : neuf ou monté d’un niveau, repris dans n’importe quel ordre', () => {
	const d = sheet({ reliques: [{ nom: 'Mjöllnir', niveau: 2 }] });
	buy(d, pick('Privilège', 5, { first: 'reliques:0' }));
	assert.deepEqual([d.reliques[0].niveau, d.xpDepenses[0].detail], [3, 'Relique 1 · Mjöllnir, de 2 à 3']);
	undoLast(d);
	assert.equal(d.reliques[0].niveau, 2);
	buy(d, pick('Privilège', 5, { first: 'guides', text: 'Mimir' }));
	buy(d, pick('Privilège', 5, { first: 'guides:0' }));
	refundAnswers(d, d.xpDepenses[0])[0].act();
	assert.equal(d.guides[0].niveau, 1, 'le second achat garde le Guide');
	undoLast(d);
	assert.deepEqual([d.guides, xpLeft(d)], [[], 100]);
});

test('Privilège retouché depuis : on demande, même après un nouvel enregistrement', () => {
	const make = () => {
		const d = sheet();
		buy(d, pick('Privilège', 5, { first: 'reliques', text: 'Anneau' }));
		return prepareSheet(JSON.parse(JSON.stringify(d)));
	};
	assert.deepEqual(labels(make()), ['Supprimer']);
	const d = make();
	d.reliques[0].defauts = 'Maudit';
	assert.deepEqual(labels(d), ['Rendre l’XP seulement', 'Tout retirer']);
	undoLast(d);
	assert.deepEqual([d.reliques.length, xpLeft(d)], [1, 100]);
	const e = make();
	const drop = () => void e.reliques.splice(0, 1);
	const answers = removeAnswers(e, (x) => x.kind === 'privilege' && x.id === e.reliques[0].id, drop)!;
	assert.equal(answers[1].label, 'Supprimer et rendre 5 XP');
	answers[1].act();
	assert.deepEqual([e.reliques, e.xpDepenses, xpLeft(e)], [[], [], 100]);
});

test('Don de Denizen, second pouvoir de Sphère, Transformation définitive', () => {
	const d = sheet({ titanide: true, heritierDraconique: true, spheres: [{ name: 'Art' }, { name: 'Denizen : Antre' }], transformationsDraconiques: [{ nom: 'Ailes' }] });
	const powers = () => spherePowers(d, lists, 'Art').actives.map((p) => p.id);
	assert.deepEqual([powers(), form(d, lists, 'Débloquer Pouvoir Inné', '').first!.options.map((o) => o.value)], [['inne'], ['Art']]);
	buy(d, pick('Débloquer Pouvoir Inné', 10, { first: 'Art' }));
	assert.deepEqual([powers(), form(d, lists, 'Débloquer Pouvoir Inné', '').first!.options], [['inne', 'epicentre'], []]);
	undoLast(d);
	assert.deepEqual(powers(), ['inne']);
	buy(d, pick('Sphère', 10, { first: 'Denizen : Antre', second: 'Terrier' }));
	assert.deepEqual([d.xpDepenses[0].nature, d.sphereDons['Denizen : Antre'].length], ['Don de Denizen', 1]);
	undoLast(d);
	buy(d, pick('Transformation Draconique', 10, { first: 'Ailes' }));
	assert.equal(d.transformationsDraconiques[0].transformationDefinitiveCheck, true);
	undoLast(d);
	assert.deepEqual([d.transformationsDraconiques[0].transformationDefinitiveCheck, d.sphereDons['Denizen : Antre'], xpLeft(d)], [false, [], 100]);
});

test('Autre, et XP déjà dépensée à détailler', () => {
	const d = sheet({ xpDepensee: 20 });
	buy(d, pick(OTHER, 7, { text: 'Faveur' }));
	assert.deepEqual([xpLeft(d), undetailed(d)], [73, 20]);
	explain(d, pick('Talent', 10, { text: 'Aura' }));
	assert.deepEqual([xpLeft(d), undetailed(d), d.talentsAchetes], [73, 10, []]);
	assert.deepEqual(labels(d), ['Retirer ce détail']);
	undoLast(d);
	assert.deepEqual([xpLeft(d), undetailed(d)], [73, 20]);
});
