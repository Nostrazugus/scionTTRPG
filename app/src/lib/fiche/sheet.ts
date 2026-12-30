import type { FicheData } from './types.ts';

/**
 * Forme de la fiche pour les sections déjà reprises (Identité, Légende, Chemins & Vocations,
 * Attributs & Compétences, Conditions). Mêmes noms de champs que fiche.html : les deux sites
 * lisent la même fiche tant qu'ils cohabitent.
 */

/** Un point : 0 vide, 1 or (création), 2 violet (gagné en jeu), 3 vert (acheté avec de l'XP). */
export type Dot = 0 | 1 | 2 | 3;
export interface Skill {
	v: Dot[];
	check: boolean;
	spec: string;
	/** Spécialités en plus de la première. */
	specs?: string[];
	/** Points donnés par un Chemin : non modifiables. */
	cheminLocked: boolean[];
	/** Points du joueur poussés au-delà du cinquième par un Chemin : ils reviennent quand la place se libère. */
	reste?: Dot[];
}
export interface Vocation {
	level: number;
	name: string;
	talents: string[];
}
export interface Chemin {
	nom: string;
	priorite: string;
	comp1: string;
	comp2: string;
	comp3: string;
	condNom: string;
	condDesc: string;
	condResolution: string;
	condCheck: boolean;
}
export interface Condition {
	name: string;
	effet: string;
	resolution: string;
	check: boolean;
	/** Condition de Blessure ; `sante` : la case de santé qui l'a créée, vide si elle est ajoutée à la main. */
	blessure?: { id: string; sante: string };
	/** Envoyée par le MJ : non modifiable, et le joueur la retire une fois résolue. `vue` : l'onglet Conditions a été ouvert depuis. */
	mj?: { id: string; vue: boolean };
}
/** Une case de santé (onglet Combat). */
export interface HealthMark {
	checked: boolean;
	description: string;
	/** Blessure liée : `blessure.id` de la Condition. */
	blessure?: string;
}
/** Cases d'un type de santé : combien par Segment, et leur pénalité. */
export interface SegmentRow {
	count: number;
	casesBonus: number;
	penalite: number;
}
export interface Segment {
	nom: string;
	marks: Record<string, HealthMark[]>;
}
/** Une Forme a sa propre Barre de Vie, faite de Segments identiques. */
export interface Forme {
	nom: string;
	segmentDefinition: Record<string, SegmentRow>;
	segments: Segment[];
}
export interface Gear {
	equipe: boolean;
	nom: string;
	/** Armes seulement. */
	portee?: string;
	etiquettes: string[];
}
export interface Contact {
	nom: string;
	rencontre: string;
	lienType: string;
	lienNiveau: number;
	lienDestin: string;
	lienDestinNiveau: number;
}
export interface PastDeed {
	nom: string;
	statut: string;
	legende: number | '';
}
export interface Note {
	titre: string;
	texte: string;
}
export interface CombatLore {
	initiative: number | '';
	mouvement: number | '';
	defense: number | '';
	formes: Forme[];
	armes: Gear[];
	armures: Gear[];
	contacts: Contact[];
	actesPasses: PastDeed[];
	notesBlocs: Note[];
}
/** Types de cases de santé, dans l'ordre ; « Sain » est l'Armure Dure. */
export const SANTE = ['Sain', 'Contusion', 'Meurtri', 'Mutilé', 'Hors-Jeu'];

export interface Echelle {
	id: string;
	type: string;
	niveau: number | '';
}
/** Une Secte porte sa propre Condition ; le reste de ses champs appartient à l'onglet Sectes. */
export interface Secte {
	nom?: string;
	condNom?: string;
	condDesc?: string;
	condResolution?: string;
	condCheck?: boolean;
	[key: string]: unknown;
}

export interface Named {
	nom: string;
	[key: string]: unknown;
}
export interface Cascade extends Named {
	id: string;
	type: string;
	cout: string;
	effet: string;
}
export type SpherePower = 'inne' | 'epicentre' | 'conscient';
/** Pouvoirs et Sorcellerie : des listes que le joueur allonge à la main. */
export interface Powers {
	talentsSurnatAjoutes: { voie: string; nom: string }[];
	/** Talents de Vocation payés en XP, en plus de ceux des niveaux. */
	talentsAchetes: { vocation: string; nom: string }[];
	/** Compétence choisie pour un Talent « Compétence talentueuse », par nom de Talent. */
	talentSkillChoices: Record<string, string>;
	talentsEchelle: Named[];
	cascades: Cascade[];
	spheres: { name: string; theme: string; source: string }[];
	/** Dons choisis, par Sphère. */
	sphereDons: Record<string, Named[]>;
	sphereActivePower: Record<string, SpherePower>;
	/** Sphères dont le Pouvoir Inné et l'Épicentre sont actifs ensemble. */
	spheresDeuxPouvoirs: string[];
	dominionSpheres: Record<string, { active: boolean; cascadeRefs: (string | null)[] }>;
	miraclesPersonnels: { nom: string; type: string; effet: string }[];
	magieSignatureSorts: Named[];
	magiesDraconiques: { nom: string; sorts: Named[] }[];
	transformationsDraconiques: { nom: string; competenceTalentueuse: string; transformationDefinitiveCheck: boolean }[];
	domainesChoisis: { name: string }[];
	techniquesChoisies: { domaine: string; nom: string }[];
	rituels: { nom: string; etapes: string[] }[];
}

/** Ce que tous les Privilèges ont en commun ; chaque sorte a ses propres champs (voir privileges.ts). */
export interface Privilege extends Named {
	niveau: number;
	lienDestin?: number;
	lienDestinNom?: string;
}
export interface SphereTheme {
	name: string;
	theme: string;
}
export interface GuideSkill {
	competence: string;
	cascadeNom: string;
	/** Cascade créée dans l'onglet Cascades. */
	cascadeRef: string | null;
}
export interface Privileges {
	reliques: (Privilege & { spheres: string[] })[];
	creatures: Privilege[];
	disciples: Privilege[];
	guides: (Privilege & { competences: GuideSkill[]; vocation: Vocation; spheres: SphereTheme[]; titresLegendaires: string[] })[];
	sectes: (Privilege & Secte & { nom: string; competences: string[]; types: string[]; lumiere: number; ombre: number })[];
	sanctuaires: (Privilege & { spheres: SphereTheme[] })[];
	mutations: (Privilege & { vocation: string; avantages: string[] })[];
	royaumes: (Privilege & { sphere: string; donSphere: string; donNom: string; talentType: string; talentGroupe: string; talentNom: string; echelleId: string | null })[];
}
export type PrivilegeKind = keyof Privileges;

/** Valeurs de départ, comme dans fiche.html. */
const DEFAULTS = {
	joueur: '', personnage: '', portrait: '', origine: '', rangTier: '' as NonNullable<FicheData['rangTier']>,
	ichorDivin: false, titanide: false, conscienceMythos: false, heritierDraconique: false,
	divinitePantheon: '', diviniteNom: '', titanPantheon: '', titanNom: '', seigneurMythos: '', envolee: '', ancetreDraconique: '',
	legendTotal: 0, legendSpent: 0, mythosTotal: 0, mythosSpent: 0, heritageTotal: 0, heritageSpent: 0,
	momentum: 0, desCollateraux: 0, desDivins: 0,
	xpTotale: 0, xpDepensee: 0,
	vertuAxisDivin: 0, vertuAxisTitan: 0, vertuAxisMythos: 0, rememorationAxis: 0,
	approche: ''
};
/** Ce qu'un achat a posé sur la fiche, hors points et Approche : de quoi le retrouver pour le reprendre. */
export type Effect =
	| { kind: 'spec'; key: string; nom: string }
	| { kind: 'talent'; vocation: string; nom: string }
	/** `neuf` : l'achat a créé le Privilège ; sinon, il l'a monté d'un niveau. */
	| { kind: 'privilege'; sorte: PrivilegeKind; id: string; nom: string; neuf?: boolean }
	| { kind: 'transformation'; nom: string }
	| { kind: 'don'; sphere: string; nom: string }
	| { kind: 'pouvoirs'; sphere: string };
/** Une amélioration payée en XP ; `trait` : l'Attribut ou la Compétence qui a gagné un point. */
export interface XpExpense {
	id: string;
	/** AAAA-MM-JJ. */
	date: string;
	nature: string;
	detail: string;
	cout: number;
	trait?: { kind: 'attr' | 'comp'; key: string };
	/** Changement d'Approche : l'ancienne et la nouvelle. */
	approche?: { de: string; vers: string };
	effet?: Effect;
	pourquoi?: string;
	/** Détaille de l'XP déjà comptée dans le total dépensé. */
	deja?: boolean;
}
/** De l'XP gagnée ; `label` : « Séance 12 ». */
export interface XpGain {
	id: string;
	/** AAAA-MM-JJ. */
	date: string;
	label: string;
	montant: number;
}
/** Un jet gardé avec ses réglages, à rouvrir ou à relancer d'un toucher. */
export interface Favorite {
	id: string;
	title: string;
	/** Compétence ou Attribut de chaque emplacement. */
	slots: ({ kind: 'comp' | 'attr'; key: string } | null)[];
	difficulty: number;
	enhancements: number;
	/** Seuils changés par un pouvoir ; vide, ceux du Rang et de la règle. */
	goal: number | null;
	again: number;
	/** Nom de la Spécialité ; vide, aucune. */
	specialty: string;
	/** Dés bonus, et leur origine. */
	bonus: number;
	bonusFrom: string;
}
export type Resource = 'momentum' | 'desCollateraux' | 'desDivins';
export type AxisKey = 'vertuAxisDivin' | 'vertuAxisTitan' | 'vertuAxisMythos' | 'rememorationAxis';

export type Sheet = FicheData &
	typeof DEFAULTS &
	Powers &
	Privileges &
	CombatLore & {
		titres: string[];
		attr: Record<string, Dot[]>;
		comp: Record<string, Skill>;
		vocations: Vocation[];
		chemins: Record<string, Chemin>;
		conditions: Condition[];
		echelles: Echelle[];
		xpDepenses: XpExpense[];
		xpGains: XpGain[];
		jetsFavoris: Favorite[];
		/** Pouvoirs montrés en Mode séance (voir powerKey). */
		pouvoirsSeance: string[];
	};

export const ORIGINES = ['Naissance', 'Création', 'Élu', 'Incarnation', 'Reflet', 'Mutant', 'Machine'];

export const APPROCHES = [
	{ key: 'puissance', name: 'Puissance', attrs: ['intellect', 'force', 'presence'] },
	{ key: 'finesse', name: 'Finesse', attrs: ['ruse', 'dexterite', 'manipulation'] },
	{ key: 'resistance', name: 'Résistance', attrs: ['resolution', 'endurance', 'calme'] }
];
export const ATTR_NAMES: Record<string, string> = {
	intellect: 'Intellect', ruse: 'Ruse', resolution: 'Résolution',
	force: 'Force', dexterite: 'Dextérité', endurance: 'Endurance',
	presence: 'Présence', manipulation: 'Manipulation', calme: 'Calme'
};
/** Clé rangée dans la fiche → nom affiché (c'est le nom que retiennent les Chemins). */
export const COMPETENCES: [key: string, name: string][] = [
	['academiques', 'Académisme'], ['armes-a-feu', 'Armes à feu'], ['athletisme', 'Athlétisme'], ['combat-rapproche', 'Combat Rapproché'],
	['commandement', 'Commandement'], ['culture', 'Culture'], ['empathie', 'Empathie'], ['integrite', 'Intégrité'],
	['medecine', 'Médecine'], ['occulte', 'Occulte'], ['persuasion', 'Persuasion'], ['pilotage', 'Pilotage'],
	['science', 'Science'], ['subterfuge', 'Subterfuge'], ['survie', 'Survie'], ['technologie', 'Technologie']
];
export const CHEMINS: { key: string; title: string; onlyIf?: 'ichorDivin' | 'titanide' | 'conscienceMythos' | 'heritierDraconique' }[] = [
	{ key: 'origine', title: "Chemin d'Origine" },
	{ key: 'role', title: 'Chemin de Rôle' },
	{ key: 'pantheon', title: 'Chemin de Panthéon Divin', onlyIf: 'ichorDivin' },
	{ key: 'titan', title: 'Chemin du Titan', onlyIf: 'titanide' },
	{ key: 'eveil', title: "Chemin d'Éveil", onlyIf: 'conscienceMythos' },
	{ key: 'draconique', title: 'Chemin Draconique', onlyIf: 'heritierDraconique' }
];
export const TITLE_SLOTS = 12;

const LINK = { lienDestin: 0, lienDestinNom: '' };
const SECRET = { condNom: '', condDesc: '', condResolution: '', condCheck: false };
/** Un Privilège neuf, avec les champs de fiche.html. */
export const NEW_PRIVILEGE: { [K in PrivilegeKind]: () => Privileges[K][number] } = {
	reliques: () => ({ niveau: 0, nom: '', typeObjet: '', variete: '', qualificateur: '', acquisition: '', spheres: [], theme: '', ameliorations: '', talents: '', defauts: '', lienDestinNiveau: 0, lienDestinNom: '' }),
	creatures: () => ({
		niveau: 0, nom: '', statut: '', type: '', motivations: '', santeActuelle: 0, santeMax: 0, initiative: 0, defense: 0,
		primaireValeur: 0, primaireTexte: '', secondaireValeur: 0, secondaireTexte: '', tertiaireValeur: 0, tertiaireTexte: '',
		qualites: '', capacites: '', extra: '', ...LINK
	}),
	disciples: () => ({ niveau: 0, nom: '', type: '', archetype: '', etiquettes: '', ...LINK }),
	guides: () => ({
		niveau: 0, nom: '', competences: [0, 1].map(() => ({ competence: '', cascadeNom: '', cascadeRef: null })),
		vocation: { level: 0, name: '', talents: ['', '', '', '', ''] }, spheres: [], benefices: '', titresLegendaires: [], ...LINK
	}),
	sectes: () => ({ niveau: 0, nom: '', fondation: '', competences: ['', '', ''], lumiere: 0, ombre: 0, lieu: '', types: [''], avantages: '', ...LINK, ...SECRET }),
	sanctuaires: () => ({ niveau: 0, nom: '', lieu: '', acces: '', spheres: [], gardiens: '', avantages: '', defauts: '', ...LINK }),
	mutations: () => ({ niveau: 0, nom: '', theme: '', vocation: '', avantages: ['', '', '', '', ''] }),
	royaumes: () => ({ niveau: 0, nom: '', sphere: '', donSphere: '', donNom: '', amelioration: '', talentType: '', talentGroupe: '', talentNom: '', echelleId: null, effetsSpeciaux: '', ...LINK })
};

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Une ancienne valeur chiffrée (0 à 5) devient autant de points or. */
function toDots(v: unknown): Dot[] {
	if (Array.isArray(v)) return Array.from({ length: Math.max(5, v.length) }, (_, i) => (v[i] ?? 0) as Dot);
	const n = typeof v === 'number' ? v : 0;
	return Array.from({ length: 5 }, (_, i) => (i < n ? 1 : 0));
}

/** Chaque ligne garde tous ses champs ; seuls ceux qui manquent sont ajoutés. */
const complete = <T extends object>(list: unknown, defaults: (i: number) => T): T[] =>
	(Array.isArray(list) ? list : []).filter(isObject).map((x, i) => ({ ...defaults(i), ...x }) as T);

/**
 * Prépare une fiche à l'affichage : ajoute ce qui manque, sans jamais retirer un champ,
 * même inconnu ou appartenant à une section pas encore reprise.
 */
export function prepareSheet(raw: FicheData | null | undefined, fallbackName?: string | null): Sheet {
	const d = structuredClone(raw ?? {}) as FicheData;
	const out = { ...DEFAULTS, ...d } as Sheet;
	for (const [k, v] of Object.entries(DEFAULTS)) if (out[k] === null || out[k] === undefined) (out as Record<string, unknown>)[k] = v;
	// Le nom choisi à la création devient celui de la fiche tant qu'elle n'en a pas.
	if (!out.personnage && fallbackName && fallbackName !== '(Sans nom)') out.personnage = fallbackName;

	const titres = Array.isArray(d.titres) ? (d.titres as unknown[]) : [];
	out.titres = Array.from({ length: Math.max(TITLE_SLOTS, titres.length) }, (_, i) => String(titres[i] ?? ''));

	const attr = isObject(d.attr) ? d.attr : {};
	out.attr = { ...attr } as Sheet['attr'];
	for (const key of Object.keys(ATTR_NAMES)) out.attr[key] = toDots(attr[key]);

	const comp = isObject(d.comp) ? d.comp : {};
	out.comp = { ...comp } as Sheet['comp'];
	for (const [key] of COMPETENCES) {
		const old = isObject(comp[key]) ? comp[key] : {};
		const locked = Array.isArray(old.cheminLocked) ? old.cheminLocked : [];
		out.comp[key] = { check: false, spec: '', ...old, v: toDots(old.v), cheminLocked: Array.from({ length: 5 }, (_, i) => !!locked[i]) } as Skill;
	}

	const vocations = Array.isArray(d.vocations) ? (d.vocations as unknown[]) : [];
	out.vocations = Array.from({ length: Math.max(3, vocations.length) }, (_, i) => {
		const old = isObject(vocations[i]) ? vocations[i] : {};
		const talents = Array.isArray(old.talents) ? old.talents : [];
		return { level: 0, name: '', ...old, talents: Array.from({ length: Math.max(5, talents.length) }, (_, t) => talents[t] ?? '') } as Vocation;
	});

	const chemins = isObject(d.chemins) ? d.chemins : {};
	out.chemins = { ...chemins } as Sheet['chemins'];
	for (const { key } of CHEMINS)
		out.chemins[key] = {
			nom: '', priorite: '', comp1: '', comp2: '', comp3: '', condNom: '', condDesc: '', condResolution: '', condCheck: false,
			...(isObject(chemins[key]) ? chemins[key] : {})
		};

	out.conditions = complete<Condition>(d.conditions, () => ({ name: '', effet: '', resolution: '', check: false }));
	const maps = ['talentSkillChoices', 'sphereDons', 'sphereActivePower', 'dominionSpheres'] as const;
	for (const key of maps) if (!isObject(out[key])) (out as Record<string, unknown>)[key] = {};
	const named = () => ({ nom: '' });
	out.talentsSurnatAjoutes = complete(d.talentsSurnatAjoutes, () => ({ voie: '', nom: '' }));
	out.talentsAchetes = complete(d.talentsAchetes, () => ({ vocation: '', nom: '' }));
	out.spheresDeuxPouvoirs = (Array.isArray(d.spheresDeuxPouvoirs) ? d.spheresDeuxPouvoirs : []).filter((x) => typeof x === 'string');
	out.talentsEchelle = complete(d.talentsEchelle, named);
	out.cascades = complete<Cascade>(d.cascades, () => ({ id: newId('casc'), nom: '', type: '', cout: '', effet: '' }));
	out.spheres = complete(d.spheres, () => ({ name: '', theme: '', source: '' }));
	out.miraclesPersonnels = complete(d.miraclesPersonnels, () => ({ nom: '', type: '', effet: '' }));
	out.magieSignatureSorts = complete(d.magieSignatureSorts, named);
	out.magiesDraconiques = complete<Powers['magiesDraconiques'][0]>(d.magiesDraconiques, () => ({ nom: '', sorts: [] })).map((m) => ({ ...m, sorts: complete(m.sorts, named) }));
	out.transformationsDraconiques = complete(d.transformationsDraconiques, () => ({ nom: '', competenceTalentueuse: '', transformationDefinitiveCheck: false }));
	out.domainesChoisis = complete(d.domainesChoisis, () => ({ name: '' }));
	out.techniquesChoisies = complete(d.techniquesChoisies, () => ({ domaine: '', nom: '' }));
	out.rituels = complete<Powers['rituels'][0]>(d.rituels, () => ({ nom: '', etapes: [] })).map((r) => ({ ...r, etapes: Array.isArray(r.etapes) ? r.etapes : [] }));
	preparePrivileges(out, d);
	prepareCombatLore(out, d);
	out.xpDepenses = complete<XpExpense>(d.xpDepenses, () => ({ id: newId('xp'), date: '', nature: '', detail: '', cout: 0 }));
	out.xpGains = complete<XpGain>(d.xpGains, () => ({ id: newId('xp'), date: '', label: '', montant: 0 }));
	const known = (t: unknown) => isObject(t) && (t.kind === 'attr' ? String(t.key) in ATTR_NAMES : t.kind === 'comp' && COMPETENCES.some(([k]) => k === t.key));
	out.jetsFavoris = complete<Favorite>(d.jetsFavoris, () => ({ id: newId('jet'), title: '', slots: [], difficulty: 1, enhancements: 0, goal: null, again: 10, specialty: '', bonus: 0, bonusFrom: '' }))
		.map((f) => ({ ...f, slots: [0, 1].map((i) => (Array.isArray(f.slots) && known(f.slots[i]) ? f.slots[i] : null)) }))
		// Anciens favoris : une simple case, pour la Spécialité de la Compétence choisie.
		.map((f) => ({ ...f, specialty: typeof f.specialty === 'string' ? f.specialty : (f.specialty && f.slots.map((t) => (t?.kind === 'comp' ? out.comp[t.key].spec?.trim() : '')).find(Boolean)) || '' }))
		.filter((f) => f.slots.some(Boolean));
	out.pouvoirsSeance = (Array.isArray(d.pouvoirsSeance) ? d.pouvoirsSeance : []).filter((x) => typeof x === 'string');
	out.echelles = complete<Echelle>(d.echelles, () => ({ id: newId('ech'), type: '', niveau: '' }));
	return out;
}

/** Au moins `n` cases dans la liste, sans rien retirer. */
const atLeast = <T,>(list: unknown, n: number, empty: (old: Record<string, unknown>) => T): T[] =>
	Array.from({ length: Math.max(n, Array.isArray(list) ? list.length : 0) }, (_, i) => {
		const old = Array.isArray(list) ? list[i] : undefined;
		return isObject(old) ? empty(old) : ((old as T) ?? empty({}));
	});
const themed = (list: unknown): SphereTheme[] => (Array.isArray(list) ? list : []).map((s) => (isObject(s) ? { name: '', theme: '', ...s } : { name: String(s ?? ''), theme: '' }));

function preparePrivileges(out: Sheet, d: FicheData) {
	for (const kind of Object.keys(NEW_PRIVILEGE) as PrivilegeKind[]) (out as Record<string, unknown>)[kind] = complete<Named>(d[kind], NEW_PRIVILEGE[kind]);
	for (const r of out.reliques) if (!Array.isArray(r.spheres)) r.spheres = [];
	for (const s of out.sanctuaires) s.spheres = themed(s.spheres);
	for (const m of out.mutations) m.avantages = atLeast(m.avantages, 5, () => '');
	for (const s of out.sectes) {
		s.competences = atLeast(s.competences, 3, () => '');
		s.types = atLeast(s.types, 1, () => '');
	}
	for (const g of out.guides) {
		g.spheres = themed(g.spheres);
		g.competences = atLeast<GuideSkill>(g.competences, 2, (old) => ({ competence: '', cascadeNom: '', cascadeRef: null, ...old }));
		g.vocation = { level: 0, name: '', ...(isObject(g.vocation) ? g.vocation : {}), talents: atLeast(isObject(g.vocation) ? g.vocation.talents : [], 5, () => '') };
		// Anciennes fiches : un seul Titre, dans un autre champ.
		if (!Array.isArray(g.titresLegendaires)) g.titresLegendaires = [];
		if (!g.titresLegendaires.length && typeof g.titreLegendaire === 'string' && g.titreLegendaire) g.titresLegendaires = [g.titreLegendaire];
	}
}

export const newContact = (): Contact => ({ nom: '', rencontre: '', lienType: '', lienNiveau: 0, lienDestin: '', lienDestinNiveau: 0 });
export const newForme = (nom = ''): Forme => ({ nom, segmentDefinition: Object.fromEntries(SANTE.map((t) => [t, { count: 0, casesBonus: 0, penalite: 0 }])), segments: [] });

/** Autant de cases que le demande la Forme. Celles en trop sont gardées, sans être montrées. */
export function fitSegments(forme: Forme) {
	for (const s of forme.segments)
		for (const t of SANTE) {
			const { count, casesBonus } = forme.segmentDefinition[t];
			while (s.marks[t].length < count + casesBonus) s.marks[t].push({ checked: false, description: '' });
		}
}

function prepareForme(raw: unknown): Forme {
	const old = isObject(raw) ? raw : {};
	const def = isObject(old.segmentDefinition) ? old.segmentDefinition : {};
	const forme = {
		...old,
		nom: typeof old.nom === 'string' ? old.nom : '',
		segmentDefinition: Object.fromEntries(SANTE.map((t) => [t, { count: 0, casesBonus: 0, penalite: 0, ...(isObject(def[t]) ? def[t] : {}) }])),
		segments: complete<Segment>(old.segments, () => ({ nom: '', marks: {} }))
	};
	for (const s of forme.segments) {
		const marks: Record<string, unknown> = isObject(s.marks) ? s.marks : {};
		// Très anciennes fiches : une case était un simple vrai ou faux.
		s.marks = Object.fromEntries(
			SANTE.map((t) => [t, (Array.isArray(marks[t]) ? marks[t] : []).map((m: unknown) => (isObject(m) ? { checked: false, description: '', ...m } : { checked: m === true, description: '' }))])
		);
	}
	fitSegments(forme);
	return forme;
}

function prepareCombatLore(out: Sheet, d: FicheData) {
	for (const k of ['initiative', 'mouvement', 'defense'] as const) out[k] = d[k] === '' || Number.isNaN(Number(d[k])) ? '' : Number(d[k] ?? 0);
	const raw = out as Record<string, unknown>;
	let formes = Array.isArray(d.formes) ? d.formes : [];
	// Anciennes fiches : une seule Barre de Vie, hors de toute Forme.
	if (!formes.length && (d.segmentDefinition || (Array.isArray(d.segments) && d.segments.length)))
		formes = [{ nom: 'Forme de base', segmentDefinition: d.segmentDefinition, segments: d.segments }];
	delete raw.segmentDefinition;
	delete raw.segments;
	out.formes = formes.map(prepareForme);
	out.armes = complete<Gear>(d.armes, () => ({ equipe: false, nom: '', portee: '', etiquettes: [] }));
	out.armures = complete<Gear>(d.armures, () => ({ equipe: false, nom: '', etiquettes: [] }));
	for (const g of [...out.armes, ...out.armures]) if (!Array.isArray(g.etiquettes)) g.etiquettes = [];
	out.contacts = complete<Contact>(d.contacts, newContact);
	const deeds = (Array.isArray(d.actesPasses) ? d.actesPasses : []).map((a: unknown) => (typeof a === 'string' ? { nom: a } : a));
	out.actesPasses = complete<PastDeed>(deeds, () => ({ nom: '', statut: '', legende: '' }));
	out.notesBlocs = complete<Note>(d.notesBlocs, () => ({ titre: '', texte: '' }));
	// Anciennes fiches : un seul texte libre.
	if (typeof d.notes === 'string') {
		if (d.notes.trim()) out.notesBlocs.unshift({ titre: 'Notes', texte: d.notes });
		delete raw.notes;
	}
}

let counter = 0;
export const newId = (prefix: string) => `${prefix}${Date.now().toString(36)}${(++counter).toString(36)}`;

/** Même contenu, quel que soit l'ordre des champs (la base ne le garde pas). */
export function sameContent(a: unknown, b: unknown): boolean {
	if (Object.is(a, b)) return true;
	if (Array.isArray(a) || Array.isArray(b))
		return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => sameContent(x, b[i]));
	if (!isObject(a) || !isObject(b)) return false;
	const keys = Object.keys(a);
	return keys.length === Object.keys(b).length && keys.every((k) => k in b && sameContent(a[k], b[k]));
}

/** Un fichier exporté par l'une ou l'autre version de la fiche. */
export function readExport(text: string): FicheData {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error("Ce fichier n'est pas une fiche exportée.");
	}
	if (!isObject(data) || !['personnage', 'attr', 'comp', 'rangTier'].some((k) => k in data)) throw new Error("Ce fichier n'est pas une fiche exportée.");
	return data as FicheData;
}
