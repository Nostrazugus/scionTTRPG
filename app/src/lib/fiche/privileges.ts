import type { ScionData } from '#lib/data/scion-data.ts';
import type { Fact } from './Bloc.svelte';
import { str } from './powers.ts';
import type { PrivilegeKind, Privileges } from './sheet.ts';

/** Les huit onglets de Privilèges : leurs champs et leur résumé replié. */

export const LIENS_DESTIN = ['Adorateur', 'Amant', 'Apprenti', 'Baume', 'Canari/Martyr', 'Compagnon de Fortune', 'Paramour', 'Portepoisse', 'Rival', 'Traître'];
export const SECTE_TYPES = ['Pacte', 'Guilde', 'Tradition Familiale', 'Historique', 'Société Mystérieuse', 'Reliquaire', 'Club Social', 'Temple'];

/** Un champ simple. `suggest` : liste d'idées, le texte reste libre. */
export interface Field {
	key: string;
	label: string;
	type?: 'text' | 'area' | 'select' | 'number';
	options?: string[];
	suggest?: string[];
	placeholder?: string;
}
type Any = Record<string, unknown>;
export interface PrivilegeDef<K extends PrivilegeKind = PrivilegeKind> {
	/** « Relique », et « Nouvelle Relique ». */
	one: string;
	fresh: string;
	this: string;
	title: string;
	/** Où se range le niveau du Lien du Destin ; une Mutation n'en a pas. */
	link?: { level: string; name: string };
	/** Rangées de champs simples, avant et après la partie propre à la sorte. */
	before: Field[][];
	after: Field[][];
	resume: (p: Privileges[K][number] & Any) => Fact[][];
}

const fact = (label: string, value: unknown): Fact[] => (str(value) ? [{ label, value: str(value) }] : []);
const names = (label: string, list: unknown[]): Fact[] => fact(label, list.map((x) => (typeof x === 'string' ? x : str((x as Any)?.name))).filter(Boolean).join(', '));
const LINK = { level: 'lienDestin', name: 'lienDestinNom' };

export const PRIVILEGES: { [K in PrivilegeKind]: PrivilegeDef<K> } = {
	reliques: {
		one: 'Relique', fresh: 'Nouvelle Relique', this: 'cette Relique', title: 'Reliques',
		link: { level: 'lienDestinNiveau', name: 'lienDestinNom' },
		before: [
			[
				{ key: 'typeObjet', label: 'Type d’objet', placeholder: 'Marteau, anneau, voiture…' },
				{ key: 'variete', label: 'Variété', type: 'select', options: ['Archétypale', 'Classique', 'Générale', 'Modernisée', 'Nouvelle'] },
				{ key: 'qualificateur', label: 'Qualificateur', type: 'select', options: ['Basique', 'Légendaire', 'Mythique'] }
			],
			[{ key: 'acquisition', label: 'Acquisition', placeholder: 'Comment tu l’as obtenue' }, { key: 'theme', label: 'Thème', placeholder: 'Thème de la Relique' }]
		],
		after: [[{ key: 'ameliorations', label: 'Améliorations', type: 'area' }, { key: 'talents', label: 'Talents', type: 'area' }, { key: 'defauts', label: 'Défauts', type: 'area' }]],
		resume: (r) => [
			[...fact('Type', r.typeObjet), ...fact('', [r.variete, r.qualificateur].filter(Boolean).join(', '))],
			[...names('Sphères', r.spheres), ...fact('Thème', r.theme)],
			fact('Améliorations', r.ameliorations), fact('Talents', r.talents), fact('Défauts', r.defauts)
		],
	},
	creatures: {
		one: 'Créature', fresh: 'Nouvelle Créature', this: 'cette Créature', title: 'Créatures', link: LINK,
		before: [
			[{ key: 'type', label: 'Type', placeholder: 'Loup, manticore…' }, { key: 'statut', label: 'Statut', type: 'select', options: ['Classique', 'Légendaire', 'Mythique'] }],
			[{ key: 'motivations', label: 'Motivations', type: 'area' }]
		],
		after: [[{ key: 'qualites', label: 'Qualités', type: 'area' }, { key: 'capacites', label: 'Capacités', type: 'area' }, { key: 'extra', label: 'Notes', type: 'area' }]],
		resume: (r) => [
			[...fact('Type', r.type), ...fact('Statut', r.statut)],
			[...(r.santeMax ? fact('Santé', `${r.santeActuelle} sur ${r.santeMax}`) : []), ...fact('Défense', r.defense || ''), ...fact('Initiative', r.initiative || '')],
			ATTACKS.flatMap((a) => (r[a.value] ? fact(a.label, [r[a.value], r[a.text]].filter(Boolean).join(', ')) : [])),
			fact('Qualités', r.qualites), fact('Capacités', r.capacites)
		],
	},
	disciples: {
		one: 'Disciple', fresh: 'Nouveau Disciple', this: 'ce Disciple', title: 'Disciples', link: LINK,
		before: [
			[{ key: 'type', label: 'Type', placeholder: 'Garde du corps, équipage…' }, { key: 'archetype', label: 'Archétype', suggest: ['Lourd', 'Entourage', 'Consultant'], placeholder: 'Lourd, Entourage, Consultant…' }],
			[{ key: 'etiquettes', label: 'Étiquettes, séparées par des virgules', placeholder: 'Robuste, Défensif…' }]
		],
		after: [],
		resume: (r) => [[...fact('Type', r.type), ...fact('Archétype', r.archetype)], fact('Étiquettes', r.etiquettes)],
	},
	guides: {
		one: 'Guide', fresh: 'Nouveau Guide', this: 'ce Guide', title: 'Guides', link: LINK,
		before: [],
		after: [[{ key: 'benefices', label: 'Bénéfices', type: 'area', placeholder: 'Ce que ce Guide t’apporte' }]],
		resume: (r) => [
			r.competences.slice(0, r.niveau >= 2 ? 2 : 1).flatMap((c) => (c.competence || c.cascadeNom ? [{ label: c.competence, value: c.cascadeNom }] : [])),
			[...(r.vocation.name ? fact('Vocation', `${r.vocation.name} ${r.vocation.level || ''}`.trim()) : []), ...names('Sphères', r.spheres)],
			names('Titres', r.titresLegendaires), fact('Bénéfices', r.benefices)
		],
	},
	sectes: {
		one: 'Secte', fresh: 'Nouvelle Secte', this: 'cette Secte', title: 'Sectes', link: LINK,
		before: [[{ key: 'fondation', label: 'Fondation', type: 'select', options: ['Communauté', 'Compagnie', 'Conspiration'] }, { key: 'lieu', label: 'Lieu', placeholder: 'Lieu de rassemblement' }]],
		after: [[{ key: 'avantages', label: 'Avantages', type: 'area' }]],
		resume: (r) => [
			[...fact('Fondation', r.fondation), ...fact('Lumière', r.lumiere || ''), ...fact('Ombre', r.ombre || ''), ...fact('Lieu', r.lieu)],
			[...names('Compétences', r.competences), ...names('Type', r.types)],
			[...fact('Avantages', r.avantages), ...fact('Condition', r.condNom)]
		],
	},
	sanctuaires: {
		one: 'Sanctuaire', fresh: 'Nouveau Sanctuaire', this: 'ce Sanctuaire', title: 'Sanctuaires', link: LINK,
		before: [[{ key: 'lieu', label: 'Lieu', placeholder: 'Où il se trouve' }, { key: 'acces', label: 'Accès', placeholder: 'Qui peut y entrer, et comment' }]],
		after: [
			[{ key: 'gardiens', label: 'Gardiens', type: 'area', placeholder: 'Créatures ou Disciples qui le protègent' }, { key: 'avantages', label: 'Avantages', type: 'area' }, { key: 'defauts', label: 'Défauts', type: 'area' }]
		],
		resume: (r) => [[...fact('Lieu', r.lieu), ...fact('Accès', r.acces)], names('Sphères', r.spheres), fact('Gardiens', r.gardiens), fact('Avantages', r.avantages), fact('Défauts', r.defauts)],
	},
	mutations: {
		one: 'Mutation', fresh: 'Nouvelle Mutation', this: 'cette Mutation', title: 'Mutations',
		before: [[{ key: 'theme', label: 'Thème', placeholder: 'Thème de la Mutation' }]],
		after: [],
		resume: (r) => [[...fact('Vocation liée', r.vocation), ...fact('Thème', r.theme)], names('Avantages', r.avantages.slice(0, r.niveau))],
	},
	royaumes: {
		one: 'Royaume', fresh: 'Nouveau Royaume', this: 'ce Royaume', title: 'Royaumes', link: LINK,
		before: [],
		after: [[{ key: 'amelioration', label: 'Amélioration', type: 'area' }, { key: 'effetsSpeciaux', label: 'Effets spéciaux', type: 'area' }]],
		resume: (r) => [
			[...fact('Sphère', r.sphere), ...fact('Don', r.donNom), ...fact('Talent', r.talentNom)],
			[...fact('Amélioration', r.amelioration), ...fact('Effets spéciaux', r.effetsSpeciaux)]
		],
	}
};

/** Les trois réserves d'une Créature. */
export const ATTACKS = [
	{ label: 'Primaire', value: 'primaireValeur', text: 'primaireTexte' },
	{ label: 'Secondaire', value: 'secondaireValeur', text: 'secondaireTexte' },
	{ label: 'Tertiaire', value: 'tertiaireValeur', text: 'tertiaireTexte' }
];

/** Étiquettes écrites par le joueur et connues du Codex, avec leur effet. */
export function knownTags(text: unknown, lists: ScionData['lists']): { nom: string; description: string }[] {
	const plain = (s: string) => s.trim().toLocaleLowerCase('fr').normalize('NFD').replace(/\p{M}/gu, '');
	const written = new Set(str(text).split(',').map(plain));
	return (lists.disciplesTag ?? []).filter((t) => written.has(plain(str(t.nom)))).map((t) => ({ nom: str(t.nom), description: str(t.description) }));
}
