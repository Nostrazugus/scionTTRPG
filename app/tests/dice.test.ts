import assert from 'node:assert/strict';
import { test } from 'node:test';
import { outcome, rollDice, poolText, signed, specialtiesOf, threshold, thresholds, traitValue, momentumDelta } from '../src/lib/fiche/dice.ts';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';

const setup = (more = {}) => ({ pool: 4, threshold: 8, again: 10, divine: 0, difficulty: 2, enhancements: 0, complications: 0, momentum: 0, specialty: false, ...more });
const dice = (...v: number[]) => v.map((value) => ({ value, again: false, divine: false }));

test('seuil : 7+ pour Demi-dieu, Dieu et Alliance, 8+ pour les autres', () => {
	assert.deepEqual(['', 'mortel', 'heros', 'sorcier', 'demi-dieu', 'dieu', 'alliance'].map(threshold), [8, 8, 8, 8, 7, 7, 7]);
});

test('chaque 10 est relancé, tant qu’il en sort', () => {
	const next = [10, 10, 3, 5];
	assert.deepEqual(rollDice(2, 10, 0, () => next.shift()!).map((x) => [x.value, x.again]), [[10, false], [10, true], [3, true], [5, false]]);
	for (const x of rollDice(500)) assert.ok(x.value >= 1 && x.value <= 10);
});

test('seuils changés par un pouvoir : relance dès 9, ou jamais', () => {
	const roll = (again: number) => { const next = [9, 10, 3, 5]; return rollDice(2, again, 0, () => next.shift()!).map((x) => [x.value, x.again]); };
	assert.deepEqual(roll(9), [[9, false], [10, true], [3, true], [5, false]]);
	assert.deepEqual(roll(11), [[9, false], [10, false]]);
	assert.equal(outcome(dice(5, 6, 1), setup({ threshold: 6, difficulty: 1 })).hits, 1);
});

test('réussite : Améliorations ajoutées, Difficulté payée, les 1 ne coûtent rien', () => {
	assert.deepEqual(outcome(dice(8, 1, 1, 3), setup({ enhancements: 2 })), { hits: 1, ones: 2, total: 3, state: 'success', special: '', left: 1, gain: 0 });
	assert.equal(outcome(dice(7, 7), setup({ threshold: 7 })).state, 'success');
});

test('échec : les 1 ne comptent −1 que sans aucun succès', () => {
	assert.deepEqual(outcome(dice(9, 1), setup()), { hits: 1, ones: 1, total: 1, state: 'failure', special: '', left: 0, gain: 1 });
	assert.deepEqual(outcome(dice(1, 1, 4), setup({ enhancements: 3, specialty: true })), { hits: 0, ones: 2, total: -2, state: 'critical', special: '', left: 0, gain: 4 });
	assert.deepEqual(outcome(dice(2, 4), setup()), { hits: 0, ones: 0, total: 0, state: 'failure', special: '', left: 0, gain: 1 });
});

test('Dés Divins : Succès Catastrophique, Échec Mortel, ou rien', () => {
	const mix = (...v: [number, boolean][]) => v.map(([value, divine]) => ({ value, again: false, divine }));
	const s = setup({ divine: 1 });
	assert.equal(outcome(mix([8, true], [9, false]), s).special, 'catastrophique');
	assert.equal(outcome(mix([3, true], [9, false], [9, false]), s).special, '');
	assert.equal(outcome(mix([3, true], [9, false]), s).special, 'mortel');
	assert.equal(outcome(mix([8, true], [3, false]), s).special, '');
	// Relance d'un dé divin : il reste divin, mais c'est sa première face qui compte.
	const next = [10, 2, 4];
	const dice = rollDice(2, 10, 1, () => next.shift()!);
	assert.deepEqual(dice.map((x) => x.divine), [true, true, false]);
	assert.equal(outcome(dice, s).special, '');
});

test('valeur d’une Compétence : points du joueur et points des Chemins', () => {
	const d = prepareSheet({ comp: { culture: { v: [0, 0, 2, 0, 0], cheminLocked: [true, true, false, false, false] } }, attr: { force: [1, 3, 0, 0, 0] } } as never);
	assert.equal(traitValue(d, { kind: 'comp', key: 'culture' }), 3);
	assert.equal(traitValue(d, { kind: 'attr', key: 'force' }), 2);
});

test('textes des seuils', () => {
	assert.equal(thresholds(8, 10), 'succès sur 8+, relance sur 10');
	assert.equal(thresholds(10, 11), 'succès sur 10, sans relance');
	assert.equal(signed(-3), '−3');
});

test('le Momentum d’un jet : la Consolation moins ce qui a été dépensé, jamais pour un jet du MJ', () => {
	const setup = { pool: 2, threshold: 8, again: 10, divine: 0, difficulty: 1, enhancements: 0, complications: 0, momentum: 1, specialty: false };
	const dice = (...v: number[]) => v.map((value) => ({ value, again: false, divine: false }));
	assert.equal(momentumDelta({ label: 'Culture', dice: dice(1, 3), setup }), 2);
	assert.equal(momentumDelta({ label: 'Culture', dice: dice(9, 3), setup }), -1);
	assert.equal(momentumDelta({ label: '', dice: dice(1, 3), setup }), 0);
});

test('réserve : les dés bonus et leur origine sont dits, les anciens jets restent lisibles', () => {
	assert.equal(poolText('Athlétisme + Force', setup({ pool: 8, bonus: 2, bonusFrom: 'Relique', momentum: 1 })), 'Athlétisme + Force + 2 dés bonus (Relique) + 1 Momentum = 8');
	assert.equal(poolText('Culture', setup({ bonus: 1, bonusFrom: '' })), 'Culture + 1 dé bonus = 4');
	assert.equal(poolText('Culture', setup()), 'Culture = 4');
	assert.equal(poolText('', setup()), '4 dés');
});

test('Spécialités : toutes celles de la fiche, celle de la Compétence du jet d’abord', () => {
	const d = prepareSheet({ comp: { athletisme: { spec: 'Escalade' }, culture: { spec: ' Runes ' }, occulte: { spec: 'Runes' } } } as never);
	assert.deepEqual(specialtiesOf(d, []).map((s) => s.name), ['Escalade', 'Runes']);
	assert.deepEqual(specialtiesOf(d, [{ kind: 'comp', key: 'culture' }, null]).map((s) => [s.name, s.comps.length]), [['Runes', 2], ['Escalade', 1]]);
});

test('anciens favoris : la case Spécialité devient celle de leur Compétence', () => {
	const slots = [{ kind: 'comp', key: 'culture' }, { kind: 'attr', key: 'force' }];
	const d = prepareSheet({ comp: { culture: { spec: 'Runes' } }, jetsFavoris: [{ id: 'a', title: 'A', slots, specialty: true }, { id: 'b', slots, specialty: false }, { id: 'c', slots, specialty: 'Autre', bonus: 2 }] } as never);
	assert.deepEqual(d.jetsFavoris.map((f) => [f.specialty, f.bonus, f.bonusFrom]), [['Runes', 0, ''], ['', 0, ''], ['Autre', 2, '']]);
});
