import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCodex, slug } from '../src/lib/codex/catalog.ts';
import { ownedEntries } from '../src/lib/codex/owned.ts';
import { sphereItems } from '../src/lib/fiche/powers.ts';
import { prepareSheet } from '../src/lib/fiche/sheet.ts';

const { meta, ...lists } = JSON.parse(readFileSync(new URL('../static/data/scion-data.json', import.meta.url), 'utf8'));
const codex = buildCodex({ meta, lists });
const of = (tab: string) => [...codex.entries.values()].filter((e) => e.tab === tab);
/** « Ciel · Héros » : le groupe de l'entrée (Sphère, Vocation, Voie) vient en premier. */
const sphereOf = (e: { sub: string }) => e.sub.split(' · ')[0];

test('une fiche vide ne possède rien', () => {
	assert.equal(ownedEntries(codex, {}).size, 0);
	assert.equal(ownedEntries(codex, { spheres: null, vocations: 'x', sphereDons: null } as never).size, 0);
});

test('Sphères, Dons, Talents, Techniques et Reliques de la fiche', () => {
	const don = of('dons')[0];
	const talent = of('talents')[0];
	const technique = of('techniques')[0];
	const [s1, s2] = of('spheres');
	const owned = ownedEntries(codex, {
		spheres: [{ name: s1.name }, { name: sphereOf(don) }],
		sphereDons: { [sphereOf(don)]: [{ nom: don.name }] },
		reliques: [{ spheres: [s2.name] }],
		vocations: [{ level: 1, name: '', talents: [{ nom: talent.name }] }],
		techniquesChoisies: [{ domaine: '', nom: technique.name }]
	} as never);
	for (const e of [s1, s2, don, talent, technique]) assert.ok(owned.has(e.id), e.id);
});

test('la Sphère de Panthéon suit le Panthéon, seulement pour un porteur d’ichor', () => {
	const pantheon = of('pantheons').find((p) => p.sections.some((s) => s.label === 'Sphère de Panthéon' && s.links?.some((l) => l.to)))!;
	assert.ok(pantheon);
	const to = pantheon.sections.find((s) => s.label === 'Sphère de Panthéon')!.links!.find((l) => l.to)!.to!;
	assert.ok(ownedEntries(codex, { ichorDivin: true, divinitePantheon: pantheon.name } as never).has(to));
	assert.equal(ownedEntries(codex, { divinitePantheon: pantheon.name } as never).size, 0);
});

test('le Panthéon et l’être dont le personnage descend sont à lui', () => {
	for (const [tab, on, group, name] of [['divinites', 'ichorDivin', 'divinitePantheon', 'diviniteNom'], ['titans', 'titanide', 'titanPantheon', 'titanNom']]) {
		const pantheons = of('pantheons');
		const e = of(tab).find((x) => pantheons.some((p) => p.name === sphereOf(x)))!;
		const owned = ownedEntries(codex, { [on]: true, [group]: sphereOf(e), [name]: e.name } as never);
		assert.ok(owned.has(e.id), e.id);
		assert.ok(owned.has(pantheons.find((p) => p.name === sphereOf(e))!.id), sphereOf(e));
		assert.equal(ownedEntries(codex, { [group]: sphereOf(e), [name]: e.name } as never).size, 0, 'lignée éteinte');
	}
});

test('deux entrées du même nom sont départagées par leur Sphère ou leur Magie', () => {
	const seen = new Map<string, ReturnType<typeof of>>();
	for (const e of [...of('dons'), ...of('sorts'), ...of('talents')]) {
		const k = `${e.tab}/${slug(e.name)}`;
		seen.set(k, [...(seen.get(k) ?? []), e]);
	}
	for (const twins of seen.values()) {
		if (twins.length < 2 || twins[0].tab !== 'dons' || twins[0].sub === twins[1].sub) continue;
		const sphere = twins[0].sub.split(' · ')[0];
		assert.ok(ownedEntries(codex, { spheres: [{ name: sphere }], sphereDons: { [sphere]: [{ nom: twins[0].name }] } } as never).has(twins[0].id));
	}
});

test('un Don que la fiche ne montre pas n’est pas coché', () => {
	const don = of('dons')[0];
	const sphere = sphereOf(don);
	const sphereDons = { [sphere]: [{ nom: don.name }] };
	assert.equal(ownedEntries(codex, { spheres: [], sphereDons } as never).size, 0, 'Sphère quittée');
	assert.equal(ownedEntries(codex, { dons: [{ sphere, nom: don.name }] } as never).size, 0, 'ancienne liste');
	assert.ok(ownedEntries(codex, { spheres: [{ name: sphere }], sphereDons } as never).has(don.id), 'Sphère reprise');
});

test('chaque Panthéon donne sa Sphère, la même sur la fiche et dans le Codex, avec ses Dons', (t) => {
	// Le Google Sheet est relu à chaque mise en ligne : un Panthéon ajouté sans sa Sphère est noté dans le journal du test, sans bloquer le site.
	// Laissés de côté par Hugues : Teros ; la Sphère du Conseil du Progrès manque dans le Google Sheet.
	const skipped = ['Teros (Atlantide)', 'Council of Progress (Conseil du Progrès)'];
	for (const { nom } of lists.pantheons.filter((p: { nom: string }) => !skipped.includes(p.nom))) {
		const lineage = nom === 'Mythos' ? { conscienceMythos: true } : { ichorDivin: true, divinitePantheon: nom };
		const [item] = sphereItems(prepareSheet(lineage), lists);
		if (!item) {
			t.diagnostic(`${nom} : aucune Sphère dans l’onglet « Sphères »`);
			continue;
		}
		const don = of('dons').find((e) => sphereOf(e) === item.name);
		const owned = ownedEntries(codex, { ...lineage, sphereDons: { [item.name]: [{ nom: don?.name }] } } as never);
		assert.ok([...owned].some((id) => id.startsWith('spheres/') && codex.entries.get(id)!.name === item.name), `${nom} : Sphère non cochée`);
		assert.ok(!don || owned.has(don.id), `${nom} : Don non coché`);
	}
});

test('une Sphère partagée par deux Panthéons revient à chacun et renvoie aux deux', () => {
	const shared = { pantheons: [{ nom: 'Loa', sphere: 'Cheval' }, { nom: 'Òrìshà', sphere: 'Gún' }], spheres: [{ nom: 'Cheval/Gún', pantheon: 'Loa / Òrìshà' }] };
	const small = buildCodex({ meta, lists: shared } as never);
	const sphere = small.entries.get('spheres/cheval-gun')!;
	assert.deepEqual(sphere.subParts.map((x) => x.to), ['pantheons/loa', 'pantheons/orisha']);
	for (const { nom } of shared.pantheons) {
		const lineage = { ichorDivin: true, divinitePantheon: nom };
		assert.deepEqual([...ownedEntries(small, lineage as never)], [`pantheons/${slug(nom)}`, sphere.id], nom);
		assert.deepEqual(sphereItems(prepareSheet(lineage), shared).map((i) => i.name), ['Cheval/Gún'], nom);
	}
});

test('un Royaume apporte son Don et son Talent, un Guide les Talents de sa Vocation', () => {
	const don = of('dons')[0];
	const [t1, t2] = of('talents');
	const surnat = of('surnat')[0];
	const realm = (talentType: string, t: typeof t1) => ({ royaumes: [{ donSphere: sphereOf(don), donNom: don.name, talentType, talentGroupe: sphereOf(t), talentNom: t.name }] });
	assert.deepEqual([...ownedEntries(codex, realm('vocation', t1) as never)], [don.id, t1.id]);
	assert.deepEqual([...ownedEntries(codex, realm('voie', surnat) as never)], [don.id, surnat.id]);
	const guides = [{ vocation: { level: 1, name: sphereOf(t1), talents: [t1.name, t2.name] } }];
	assert.deepEqual([...ownedEntries(codex, { guides } as never)], [t1.id]);
});
