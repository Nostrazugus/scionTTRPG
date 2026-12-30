import type { Clash } from '../merge.ts';
import { PRIVILEGES } from './privileges.ts';
import { ATTR_NAMES, CHEMINS, COMPETENCES, type PrivilegeKind } from './sheet.ts';

/** Les champs de la fiche en toutes lettres, pour montrer deux versions à départager. */
const TOP: Record<string, string> = {
	joueur: 'Joueur', personnage: 'Nom du personnage', portrait: 'Portrait', origine: 'Origine', rangTier: 'Rang', approche: 'Approche favorite',
	ichorDivin: 'Ichor Divin', titanide: 'Titanide', conscienceMythos: 'Conscience du Mythos', heritierDraconique: 'Héritier Draconique',
	divinitePantheon: 'Panthéon divin', diviniteNom: 'Divinité', titanPantheon: 'Panthéon du Titan', titanNom: 'Titan', seigneurMythos: 'Seigneur du Mythos', envolee: 'Envolée', ancetreDraconique: 'Ancêtre draconique',
	legendTotal: 'Légende', legendSpent: 'Légende dépensée', mythosTotal: 'Conscience', mythosSpent: 'Conscience dépensée', heritageTotal: 'Héritage', heritageSpent: 'Héritage dépensé',
	momentum: 'Momentum', desCollateraux: 'Dés Collatéraux', desDivins: 'Dés Divins', xpTotale: 'XP totale', xpDepensee: 'XP dépensée',
	vertuAxisDivin: 'Vertus du Panthéon Divin', vertuAxisTitan: 'Vertus du Panthéon du Titan', vertuAxisMythos: 'Vertus du Mythos', rememorationAxis: 'Remémoration',
	initiative: 'Initiative', mouvement: 'Mouvement', defense: 'Défense',
	acteCourt1: 'Acte court 1', acteCourt2: 'Acte court 2', acteCourt3: 'Acte court 3', acteMythos: 'Acte Mythos', acteLong: 'Acte long', acteGroupe: 'Acte de groupe',
	acteCouvee: 'Acte de Couvée', acteMemoriel: 'Acte Mémoriel', acteDraconique: 'Acte Draconique',
	titres: 'Titre Légendaire', attr: '', comp: '', chemins: '', vocations: 'Vocation', conditions: 'Condition', echelles: 'Échelle',
	xpDepenses: 'Dépense d’XP', xpGains: 'Gain d’XP', jetsFavoris: 'Jet favori', pouvoirsSeance: 'Pouvoirs du Mode séance',
	formes: 'Forme', armes: 'Arme', armures: 'Armure', contacts: 'Contact', actesPasses: 'Acte passé', notesBlocs: 'Note',
	talentsSurnatAjoutes: 'Talent surnaturel', talentsAchetes: 'Talent acheté', spheresDeuxPouvoirs: 'Sphères aux deux pouvoirs', talentSkillChoices: 'Compétence du Talent', talentsEchelle: 'Talent d’Échelle', cascades: 'Cascade',
	spheres: 'Sphère', sphereDons: 'Dons de la Sphère', sphereActivePower: 'Pouvoir actif de la Sphère', dominionSpheres: 'Dominion de la Sphère', miraclesPersonnels: 'Miracle',
	magieSignatureSorts: 'Sort de signature', magiesDraconiques: 'Magie Draconique', transformationsDraconiques: 'Transformation Draconique',
	domainesChoisis: 'Domaine', techniquesChoisies: 'Technique', rituels: 'Rituel'
};
const PART: Record<string, string> = {
	nom: 'nom', name: 'nom', effet: 'effet', resolution: 'résolution', check: 'cochée', condCheck: 'Condition cochée', condNom: 'Condition', condDesc: 'effet de la Condition', condResolution: 'résolution de la Condition',
	v: 'points', spec: 'spécialité', specs: 'autres spécialités', pourquoi: 'pourquoi', level: 'niveau', niveau: 'niveau', talents: 'Talents', priorite: 'priorité', comp1: 'Compétence 1', comp2: 'Compétence 2', comp3: 'Compétence 3',
	equipe: 'équipée', portee: 'portée', etiquettes: 'étiquettes', titre: 'titre', texte: 'texte', type: 'type', cout: 'coût', statut: 'issue', legende: 'Légende', rencontre: 'rencontre',
	lienType: 'lien', lienNiveau: 'niveau du lien', lienDestin: 'Lien du Destin', lienDestinNiveau: 'niveau du Lien du Destin', lienDestinNom: 'nom du Lien du Destin',
	checked: 'case', count: 'cases', casesBonus: 'cases en plus', penalite: 'pénalité', theme: 'thème', date: 'date', detail: 'détail', montant: 'montant', etapes: 'étapes', spheres: 'Sphères', sorts: 'sorts'
};
/** Étapes du chemin qui n'apprennent rien au joueur. */
const SILENT = new Set(['segments', 'marks', 'segmentDefinition', 'vocation']);

function describe(path: string[]): string {
	const [top, ...rest] = path;
	if (top === 'attr') return ATTR_NAMES[rest[0]] ?? rest[0];
	const deed = top.match(/^(.*)(Done|Desc|Choix)$/);
	if (deed) {
		const step = deed[1].match(/^apotheoseEtape(\d)$/);
		return `${step ? `Apothéose, étape ${step[1]}` : (TOP[deed[1]] ?? deed[1])} : ${{ Done: 'issue', Desc: 'description', Choix: 'nom' }[deed[2]]}`;
	}
	let head = TOP[top] ?? (top in PRIVILEGES ? PRIVILEGES[top as PrivilegeKind].one : 'Autre champ');
	if (top === 'comp') head = COMPETENCES.find(([k]) => k === rest[0])?.[1] ?? rest[0];
	else if (top === 'chemins') head = CHEMINS.find((c) => c.key === rest[0])?.title ?? rest[0];
	else if (rest.length) head = `${head} ${/^\d+$/.test(rest[0]) ? rest[0] : `« ${rest[0]} »`}`;
	const fields = top in PRIVILEGES ? [...PRIVILEGES[top as PrivilegeKind].before, ...PRIVILEGES[top as PrivilegeKind].after].flat() : [];
	const tail = rest.slice(1).filter((k) => !SILENT.has(k)).map((k) => fields.find((f) => f.key === k)?.label.toLowerCase() ?? PART[k] ?? k);
	return tail.length ? `${head} : ${tail.join(', ')}` : head;
}

const RANKS: Record<string, string> = { mortel: 'Mortel', heros: 'Héros', 'demi-dieu': 'Demi-Dieu', dieu: 'Dieu', alliance: 'Alliance', sorcier: 'Sorcier' };
const DEED = ['à faire', 'réussi', 'réussi', 'échoué'];
function show(value: unknown, path: string[]): string {
	const last = path[path.length - 1];
	if (last === 'portrait') return value ? 'une image' : 'aucune image';
	if (last === 'rangTier') return RANKS[String(value)] ?? 'aucun';
	if (last.endsWith('Done')) return DEED[value === true ? 1 : Number(value) || 0];
	if (value === undefined || value === null || value === '') return 'vide';
	if (typeof value === 'boolean') return value ? 'oui' : 'non';
	if (Array.isArray(value)) {
		const n = value.filter(Boolean).length;
		return value.some((x) => typeof x === 'number') ? `${n} point${n > 1 ? 's' : ''}` : value.length ? value.map((x) => (typeof x === 'string' ? x : show(x, path))).join(', ') : 'vide';
	}
	if (typeof value === 'object') return String((value as Record<string, unknown>).nom || (value as Record<string, unknown>).name || 'sans nom');
	return String(value);
}

/** Un choix à faire, tel qu'il est montré au joueur. */
export const explainClash = (c: Clash) => {
	const mine = show(c.mine, c.path);
	const theirs = show(c.theirs, c.path);
	// Même nombre de points, mais pas gagnés de la même façon.
	const alike = mine === theirs;
	return { what: describe(c.path), mine: alike ? `${mine} (ici)` : mine, theirs: alike ? `${theirs} (ailleurs)` : theirs };
};
