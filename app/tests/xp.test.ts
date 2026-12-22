import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checks } from '../src/lib/fiche/checks.ts';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';
import { canRaise, changeApproche, costOf, gain, raise, refund, removeGain, spend, undetailed, undetailedGains, xpLeft } from '../src/lib/fiche/xp.ts';

const lists = {
	xp: [{ category: 'Dépense', nom: 'Attribut', detail: '10 XP' }, { category: 'Gain', nom: 'Attribut', detail: '1 XP' }],
	talents: [{ vocation: 'Gardien', nom: 'Rempart', niveau: 'Héroïque' }],
	spheres: [], divinites: [{ nom: 'Thor', vocations: ['Guerrier', 'Gardien'] }]
};

test('acheter un point : coût, point « XP », ligne au tableau ; la retirer rembourse', () => {
	const d = prepareSheet({ xpTotale: 30, xpDepensee: 5, attr: { force: [1, 1, 0, 0, 0] } });
	assert.equal(costOf(lists, 'Attribut'), 10);
	raise(d, { kind: 'attr', key: 'force' }, 10);
	assert.deepEqual(d.attr.force, [1, 1, 3, 0, 0]);
	assert.deepEqual([d.xpDepensee, xpLeft(d), undetailed(d)], [15, 15, 5]);
	assert.equal(d.xpDepenses[0].detail, 'Force, de 2 à 3');
	refund(d, d.xpDepenses[0]);
	assert.deepEqual([d.attr.force, d.xpDepensee, d.xpDepenses], [[1, 1, 0, 0, 0], 5, []]);
});

test('une Compétence : les points de Chemin comptent, et rien au-delà de cinq', () => {
	const d = prepareSheet({ comp: { occulte: { v: [0, 0, 0, 1, 0], cheminLocked: [true, true, true] } } });
	const occulte = { kind: 'comp', key: 'occulte' } as const;
	assert.match(raise(d, occulte, 5), /passe à 5/);
	assert.equal(canRaise(d, occulte), false);
	assert.equal(raise(d, occulte, 5), '');
	assert.equal(d.xpDepenses.length, 1);
});

test('Approche et dépenses libres', () => {
	const d = prepareSheet({ xpTotale: 30 });
	changeApproche(d, 'finesse', 15);
	spend(d, { nature: 'Talent', detail: 'Rempart', cout: 10 });
	assert.deepEqual([d.approche, xpLeft(d), d.xpDepenses.map((x) => x.detail)], ['finesse', 5, ['Finesse', 'Rempart']]);
});

test('alertes : XP, Légende, Dons, Talents manquants, Vocation du parent', () => {
	const calm = prepareSheet({ rangTier: 'heros', legendTotal: 2, ichorDivin: true, diviniteNom: 'Thor', vocations: [{ name: 'Gardien', level: 1, talents: ['Rempart'] }] });
	assert.deepEqual(checks(calm, lists), []);
	const d = prepareSheet({
		rangTier: 'heros', legendTotal: 5, xpTotale: 10, xpDepensee: 15, ichorDivin: true, diviniteNom: 'Thor', spheres: [{ name: 'Art' }],
		sphereDons: { Art: Array.from({ length: 6 }, (_, i) => ({ nom: `Don ${i}` })) }, vocations: [{ name: 'Sage', level: 2, talents: ['x'] }]
	});
	assert.deepEqual(checks(d, lists).map((c) => c.key), ['xp-15-10', 'legende-5-4', 'dons-6-5', 'talents-Sage-1', 'parent-Sage']);
	assert.equal(checks(d, {}).length, 2);
});

test('gains : ajouter, « déjà comptée », retirer', () => {
	const d = prepareSheet({ xpTotale: 10 });
	assert.equal(undetailedGains(d), 10);
	gain(d, 'Séance 1', 3);
	assert.equal(d.xpTotale, 13);
	gain(d, 'Séance 0', 4, true);
	assert.equal(d.xpTotale, 13);
	assert.equal(undetailedGains(d), 6);
	removeGain(d, d.xpGains[0]);
	assert.equal(d.xpTotale, 10);
	assert.equal(d.xpGains.length, 1);
});
