/**
 * Sections de la fiche, reprises de fiche.html (NAV_SECTIONS), regroupées en familles
 * pour la rangée d'onglets principale. Les règles d'affichage sont les mêmes qu'aujourd'hui.
 */

export type RangTier = '' | 'mortel' | 'heros' | 'demi-dieu' | 'dieu' | 'alliance' | 'sorcier';

export interface FicheSummary {
	legendTotal: number;
	heritierDraconique: boolean;
	rangTier: RangTier;
}

export interface Section {
	id: string;
	label: string;
	visibleIf?: (f: FicheSummary) => boolean;
}

export interface Family {
	id: string;
	label: string;
	sections: Section[];
}

const RANG_ORDER: Record<RangTier, number> = { '': 0, mortel: 0, heros: 1, 'demi-dieu': 2, dieu: 3, alliance: 3, sorcier: 3 };

export const FAMILIES: Family[] = [
	{
		id: 'personnage',
		label: 'Personnage',
		sections: [
			{ id: 'legende', label: 'Légende' },
			{ id: 'chemins-vocations', label: 'Chemins & Vocations' },
			{ id: 'attributs-competences', label: 'Attributs & Compétences' },
			{ id: 'conditions', label: 'Conditions' }
		]
	},
	{
		id: 'pouvoirs',
		label: 'Pouvoirs',
		sections: [
			{ id: 'talents', label: 'Talents' },
			{ id: 'cascades', label: 'Cascades' },
			{ id: 'sphere-dons', label: 'Sphères & Dons' },
			{ id: 'dominion', label: 'Dominions', visibleIf: (f) => f.legendTotal >= 5 },
			{ id: 'miracles', label: 'Miracles' },
			{ id: 'magie-draconique', label: 'Magies Draconiques', visibleIf: (f) => f.heritierDraconique },
			{ id: 'transformations-draconiques', label: 'Transformations Draconiques', visibleIf: (f) => f.heritierDraconique }
		]
	},
	{
		id: 'sorcellerie',
		label: 'Sorcellerie',
		sections: [
			{ id: 'domaines', label: 'Domaines' },
			{ id: 'techniques', label: 'Techniques' },
			{ id: 'rituels', label: 'Rituels' }
		]
	},
	{
		id: 'privileges',
		label: 'Privilèges',
		sections: [
			{ id: 'reliques', label: 'Reliques' },
			{ id: 'creatures', label: 'Créatures' },
			{ id: 'disciples', label: 'Disciples' },
			{ id: 'guides', label: 'Guides' },
			{ id: 'sectes', label: 'Sectes' },
			{ id: 'sanctuaires', label: 'Sanctuaires', visibleIf: (f) => f.rangTier !== '' && f.rangTier !== 'mortel' },
			{ id: 'mutations', label: 'Mutations' },
			{ id: 'royaumes', label: 'Royaumes', visibleIf: (f) => RANG_ORDER[f.rangTier] >= RANG_ORDER['demi-dieu'] }
		]
	},
	{
		id: 'combat-lore',
		label: 'Combat & Lore',
		sections: [
			{ id: 'combat', label: 'Combat' },
			{ id: 'lore', label: 'Lore' }
		]
	}
];

/** Familles et sections visibles pour ce personnage (une famille vide disparaît). */
export function visibleFamilies(f: FicheSummary): Family[] {
	return FAMILIES.map((fam) => ({
		...fam,
		sections: fam.sections.filter((s) => !s.visibleIf || s.visibleIf(f))
	})).filter((fam) => fam.sections.length > 0);
}
