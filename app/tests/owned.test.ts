import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildCodex, slug } from '../src/lib/codex/catalog.ts';
import { ownedEntries } from '../src/lib/codex/owned.ts';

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
	const don = of('dons').find((e) => e.name === 'Commander la Terre Solide')!;
	const sphere = sphereOf(don);
	const sphereDons = { [sphere]: [{ nom: don.name }] };
	assert.equal(ownedEntries(codex, { spheres: [], sphereDons } as never).size, 0, 'Sphère quittée');
	assert.equal(ownedEntries(codex, { dons: [{ sphere, nom: don.name }] } as never).size, 0, 'ancienne liste');
	assert.ok(ownedEntries(codex, { spheres: [{ name: sphere }], sphereDons } as never).has(don.id), 'Sphère reprise');
});

test('les Dons de chaque Sphère de Panthéon sont cochés, comme sur la fiche', () => {
	const names = new Set(lists.pantheons.map((p: { nom: string }) => p.nom));
	for (const s of lists.spheres.filter((x: { pantheon?: string }) => names.has(x.pantheon))) {
		const don = of('dons').find((e) => sphereOf(e) === s.nom);
		if (!don) continue;
		const lineage = s.pantheon === 'Mythos' ? { conscienceMythos: true } : { ichorDivin: true, divinitePantheon: s.pantheon };
		assert.ok(ownedEntries(codex, { ...lineage, sphereDons: { [s.nom]: [{ nom: don.name }] } } as never).has(don.id), s.nom);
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
