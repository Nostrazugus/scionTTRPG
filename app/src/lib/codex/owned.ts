import type { FicheData } from '#lib/fiche/types.ts';
import { openTalentSlots } from '../fiche/rules.ts';
import { slug, type Codex, type Entry } from './catalog.ts';

type Named = string | { nom?: string; name?: string } | null | undefined;
const nameOf = (v: Named): string => (typeof v === 'string' ? v : (v?.nom ?? v?.name ?? '')).trim();
type Vocation = { name?: string; level?: number; talents?: Named[] };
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

	// Un Talent dont l'emplacement est fermé reste écrit dans la fiche, mais n'est plus acquis.
	const addTalents = (v: Vocation | undefined) => {
		const talents = (Array.isArray(v?.talents) ? v.talents : []).map(nameOf);
		const name = v?.name ?? '';
		const immortal = (t: string) => !!index.get(`talents/${slug(t ?? '')}`)?.some((e) => [name, 'Immortel'].every((x) => e.sub.split(' · ').includes(x)));
		for (const i of openTalentSlots({ level: Number(v?.level) || 0, name, talents }, immortal)) add('talents', talents[i], name);
	};
	for (const v of rows<Vocation>(d.vocations)) {
		add('vocations', v.name);
		addTalents(v);
	}
	for (const g of rows<{ vocation?: Vocation }>(d.guides)) addTalents(g.vocation);
	for (const t of rows<{ vocation?: string; nom?: string }>(d.talentsAchetes)) add('talents', t, t.vocation);
	for (const t of rows<Named>(d.talentsEchelle)) add('talents', t);
	for (const t of rows<{ voie?: string; nom?: string }>(d.talentsSurnatAjoutes)) add('surnat', t, t.voie);

	/** Une ascendance : le Panthéon avec sa Sphère, et l'être dont le personnage descend. */
	const addLineage = (pantheon: string | undefined, tab: 'divinites' | 'titans', name: string | undefined) => {
		add('pantheons', pantheon);
		addLinked('pantheons', pantheon, 'Sphère de Panthéon');
		add(tab, name, pantheon);
	};
	if (d.ichorDivin) addLineage(d.divinitePantheon, 'divinites', d.diviniteNom);
	if (d.titanide) addLineage(d.titanPantheon, 'titans', d.titanNom);
	if (d.conscienceMythos) addLineage('Mythos', 'divinites', d.seigneurMythos);
	for (const s of rows<Named>(d.spheres)) add('spheres', s);
	for (const key of ['reliques', 'guides', 'sanctuaires']) for (const p of rows<{ spheres?: Named[] }>(d[key])) for (const s of rows<Named>(p.spheres)) add('spheres', s);
	const royaumes = rows<{ sphere?: string; donSphere?: string; donNom?: string; talentType?: string; talentGroupe?: string; talentNom?: string }>(d.royaumes);
	for (const r of royaumes) add('spheres', r.sphere);

	// Les Dons d'une Sphère quittée restent écrits dans la fiche, qui ne les montre plus. L'ancienne liste `dons` n'y paraît nulle part.
	const spheres = new Set([...out].map((id) => codex.entries.get(id)).filter((e) => e?.tab === 'spheres').map((e) => slug(e!.name)));
	for (const [sphere, dons] of Object.entries((d.sphereDons as Record<string, Named[]> | undefined) ?? {}))
		if (spheres.has(slug(sphere))) for (const x of rows<Named>(dons)) add('dons', x, sphere);
	// Un Royaume apporte un Don et un Talent, même hors des Sphères et des Vocations du personnage.
	for (const r of royaumes) {
		if (r.donSphere) add('dons', r.donNom, r.donSphere);
		if (r.talentType && r.talentGroupe) add(r.talentType === 'voie' ? 'surnat' : 'talents', r.talentNom, r.talentGroupe);
	}

	for (const x of rows<Named>(d.domainesChoisis)) add('domaines', x);
	for (const x of rows<{ domaine?: string; nom?: string }>(d.techniquesChoisies)) add('techniques', x, x.domaine);

	if (d.heritierDraconique) {
		add('envolees', d.envolee as Named);
		addLinked('envolees', d.envolee, 'Magie de Signature');
		add('dragons', d.ancetreDraconique as Named, String(d.envolee ?? ''));
		for (const x of rows<Named>(d.magieSignatureSorts)) add('sorts', x);
		for (const m of rows<{ nom?: string; sorts?: Named[] }>(d.magiesDraconiques)) {
			add('drakemagic', m);
			for (const x of rows<Named>(m.sorts)) add('sorts', x, m.nom);
		}
		for (const x of rows<Named>(d.transformationsDraconiques)) add('transformations', x);
	}
	return out;
}
