import type { FicheData } from '#lib/fiche/types.ts';
import { slug, type Codex, type Entry } from './catalog.ts';

type Named = string | { nom?: string; name?: string } | null | undefined;
const nameOf = (v: Named): string => (typeof v === 'string' ? v : (v?.nom ?? v?.name ?? '')).trim();
const rows = <T = Record<string, unknown>>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]).filter(Boolean) : []);

/**
 * Entrées du Codex que possède un personnage, d'après sa fiche (lecture seule).
 * La fiche garde des noms ; les Sphères de Panthéon et la Magie de Signature s'y déduisent, comme dans fiche.html.
 */
export function ownedEntries(codex: Codex, d: FicheData): Set<string> {
	const index = new Map<string, Entry[]>();
	for (const e of codex.entries.values()) {
		const key = `${e.tab}/${slug(e.name)}`;
		index.set(key, [...(index.get(key) ?? []), e]);
	}
	const out = new Set<string>();
	/** `within` départage deux entrées du même nom : la Vocation d'un Talent, la Sphère d'un Don… */
	const add = (tab: string, value: Named, within = '') => {
		const found = index.get(`${tab}/${slug(nameOf(value))}`);
		if (!found) return;
		const exact = within ? found.filter((e) => e.sub.split(' · ').includes(within)) : found;
		for (const e of exact.length ? exact : found) out.add(e.id);
	};
	/** Entrée vers laquelle une autre renvoie : la Sphère d'un Panthéon, la Magie d'une Envolée. */
	const addLinked = (tab: string, name: unknown, label: string) => {
		for (const e of index.get(`${tab}/${slug(String(name ?? ''))}`) ?? [])
			for (const l of e.sections.find((s) => s.label === label)?.links ?? []) if (l.to) out.add(l.to);
	};

	for (const v of rows<{ name?: string; level?: number; talents?: Named[] }>(d.vocations)) {
		add('vocations', v.name);
		// Un Talent au-delà du niveau reste écrit dans la fiche, mais n'est plus acquis.
		for (const t of rows<Named>(v.talents?.slice(0, v.level))) add('talents', t, v.name);
	}
	for (const t of rows<Named>(d.talentsEchelle)) add('talents', t);
	for (const t of rows<{ voie?: string; nom?: string }>(d.talentsSurnatAjoutes)) add('surnat', t, t.voie);

	if (d.ichorDivin) addLinked('pantheons', d.divinitePantheon, 'Sphère de Panthéon');
	if (d.titanide) addLinked('pantheons', d.titanPantheon, 'Sphère de Panthéon');
	if (d.conscienceMythos) addLinked('pantheons', 'Mythos', 'Sphère de Panthéon');
	for (const s of rows<Named>(d.spheres)) add('spheres', s);
	for (const key of ['reliques', 'guides', 'sanctuaires']) for (const p of rows<{ spheres?: Named[] }>(d[key])) for (const s of rows<Named>(p.spheres)) add('spheres', s);
	for (const r of rows<{ sphere?: string }>(d.royaumes)) add('spheres', r.sphere);

	for (const [sphere, dons] of Object.entries((d.sphereDons as Record<string, Named[]> | undefined) ?? {})) for (const x of rows<Named>(dons)) add('dons', x, sphere);
	for (const x of rows<{ sphere?: string; nom?: string }>(d.dons)) add('dons', x, x.sphere);

	for (const x of rows<Named>(d.domainesChoisis)) add('domaines', x);
	for (const x of rows<{ domaine?: string; nom?: string }>(d.techniquesChoisies)) add('techniques', x, x.domaine);

	if (d.heritierDraconique) {
		addLinked('envolees', d.envolee, 'Magie de Signature');
		for (const x of rows<Named>(d.magieSignatureSorts)) add('sorts', x);
		for (const m of rows<{ nom?: string; sorts?: Named[] }>(d.magiesDraconiques)) {
			add('drakemagic', m);
			for (const x of rows<Named>(m.sorts)) add('sorts', x, m.nom);
		}
		for (const x of rows<Named>(d.transformationsDraconiques)) add('transformations', x);
	}
	return out;
}
