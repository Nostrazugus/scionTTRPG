import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChemins } from '../src/lib/fiche/rules.ts';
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

test('retirer un achat d’Approche rend celle d’avant', () => {
	const d = prepareSheet({ xpTotale: 60 });
	changeApproche(d, 'finesse', 15);
	changeApproche(d, 'puissance', 15);
	refund(d, d.xpDepenses[1]);
	assert.deepEqual([d.approche, d.attr.force[0], d.xpDepensee], ['finesse', 0, 15]);
	changeApproche(d, 'puissance', 15);
	refund(d, d.xpDepenses[0]);
	assert.equal(d.approche, 'puissance', 'un achat plus récent reste');
	refund(d, d.xpDepenses[0]);
	assert.deepEqual([d.approche, d.attr.force[0], d.xpDepensee], ['', 0, 0]);
	// Ligne d'avant ce suivi : seul l'XP revient.
	const old = prepareSheet({ approche: 'finesse', xpDepensee: 15, xpDepenses: [{ id: 'a', nature: 'Approche Favorite', detail: 'Finesse', cout: 15 }] });
	refund(old, old.xpDepenses[0]);
	assert.deepEqual([old.approche, old.xpDepensee], ['finesse', 0]);
});

test('un point acheté puis mis de côté par un Chemin se rembourse', () => {
	const d = prepareSheet({ comp: { culture: { v: [1, 1, 0, 0, 0] } } });
	raise(d, { kind: 'comp', key: 'culture' }, 5);
	d.chemins.role = { ...d.chemins.role, priorite: '1', comp1: 'Culture' };
	applyChemins(d);
	refund(d, d.xpDepenses[0]);
	assert.deepEqual([d.comp.culture.v, d.comp.culture.reste], [[0, 0, 0, 1, 1], []]);
});

test('la date d’une ligne est celle de l’appareil, même après minuit', () => {
	const d = prepareSheet({});
	const late = new Date(2026, 11, 27, 0, 30);
	gain(d, 'Séance', 1, false, late);
	spend(d, { nature: 'Talent', detail: '', cout: 1 }, new Date(2026, 11, 27, 23, 30));
	assert.deepEqual([d.xpGains[0].date, d.xpDepenses[0].date], ['2026-12-27', '2026-12-27']);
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
