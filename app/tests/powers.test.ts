import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDominion, allPowers, dominionChoices, dominionOf, linkedTalents, powerKey, removeDominion, spherePowers, sphereItems, themes } from '../src/lib/fiche/powers.ts';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';

const lists = {
	spheres: [
		{ nom: 'Wyrd', pantheon: 'Æsir', theme: 'Destin', pouvoirInne: 'w' },
		{ nom: 'Calcul', pantheon: 'Mythos', pouvoirInne: '', pouvoirConscient: 'c' },
		{ nom: 'Art', pantheon: '', pouvoirInne: 'i', epicentre: 'e', pouvoirConscient: 'c' }
	],
	dominion: [{ sphere: 'Art', cascades: [{ nom: 'Trace', cout: '2 succès', description: 'x' }] }]
};
const sheet = () =>
	prepareSheet({
		ichorDivin: true, divinitePantheon: 'Æsir',
		reliques: [{ nom: 'Lyre', theme: 'Muse', spheres: ['Art'] }], guides: [{ spheres: [{ name: 'Art', theme: 'Peinture' }] }],
		spheres: [{ name: 'Art', theme: 'Danse', source: 'MJ' }], cascades: [{ id: 'k', nom: 'La mienne' }]
	});

test('Sphères : Panthéon verrouillé, Privilèges réunis, ajouts à la main', () => {
	const items = sphereItems(sheet(), lists);
	assert.deepEqual(items.map((i) => [i.name, i.kind, i.sources.length]), [['Wyrd', 'locked', 1], ['Art', 'privilege', 2], ['Art', 'manual', 0]]);
	assert.deepEqual(themes(sheet(), lists).map((t) => t.theme), ['Destin', 'Danse', 'Muse', 'Peinture']);
});

test('pouvoir actif : le Conscient demande la Conscience du Mythos', () => {
	const d = sheet();
	assert.deepEqual(spherePowers(d, lists, 'Art').powers.map((p) => p.id), ['inne', 'epicentre']);
	d.sphereActivePower.Art = 'conscient';
	assert.equal(spherePowers(d, lists, 'Art').active, 'inne');
	d.conscienceMythos = true;
	assert.equal(spherePowers(d, lists, 'Art').active, 'conscient');
	assert.deepEqual([spherePowers(d, lists, 'Wyrd').choice, spherePowers(d, lists, 'Calcul').active], [false, 'conscient']);
});

test('Dominion : ses Cascades arrivent et repartent avec lui, sans toucher aux autres', () => {
	const d = sheet();
	assert.deepEqual(dominionChoices(d, lists), ['Art']);
	addDominion(d, lists, 'Art');
	assert.deepEqual([dominionChoices(d, lists), d.cascades.map((c) => c.nom), dominionOf(d, d.cascades[1].id)], [[], ['La mienne', 'Trace'], 'Art']);
	removeDominion(d, 'Art');
	assert.deepEqual(d.cascades.map((c) => c.nom), ['La mienne']);
});

test('un pouvoir étoilé se retrouve par sa clé, avec son texte', () => {
	const d = prepareSheet({ talentsSurnatAjoutes: [{ voie: 'Ailé', nom: 'Pennes' }], spheres: [{ name: 'Ciel' }], sphereDons: { Ciel: [{ nom: 'Orage' }] } });
	const lists = { talentsSurnat: [{ nom: 'Pennes', voie: 'Ailé', description: 'Des plumes.' }], dons: [{ nom: 'Orage', sphere: 'Ciel', cout: '1 Légende', description: 'Il tonne.' }] };
	const found = allPowers(d, lists as never);
	assert.deepEqual(found.map((p) => [p.key, p.note, p.texts[0]]), [
		[powerKey('Talent', 'Ailé', 'Pennes'), 'Talent · Ailé', 'Des plumes.'],
		[powerKey('Don', 'Ciel', 'Orage'), 'Don · Ciel · 1 Légende', 'Il tonne.']
	]);
});

test('un Talent dont l’emplacement est fermé ne compte plus, sur la fiche comme chez un Guide', () => {
	const lists = { talents: [{ vocation: 'Sage', nom: 'Éternel', niveau: 'Immortel' }] };
	const names = (level: number, talents: string[]) => linkedTalents(prepareSheet({ vocations: [{ name: 'Sage', level, talents }], guides: [{ vocation: { name: 'Sage', level: 1, talents: ['g1', 'g2'] } }] }), lists).map((t) => t.nom);
	assert.deepEqual(names(1, ['a', 'b']), ['a', 'g1']);
	assert.deepEqual(names(3, ['Éternel', 'b', 'c']), ['Éternel', 'b', 'g1']);
});
