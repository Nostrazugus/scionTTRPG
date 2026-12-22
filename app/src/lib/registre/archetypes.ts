/** Archétypes d'Antagonistes (le Sheet Data Scion n'a pas d'onglet pour eux). `rang` : leur ordre de puissance, pour les prérequis des Qualités et Éclats. */
export interface Archetype {
	ref: string;
	livre: string;
	nom: string;
	prim: number;
	sec: number;
	des: number;
	sante: number;
	def: number;
	init: number;
	rang: number;
	extras: string;
}
export const ARCHETYPES: Archetype[] = [
	{ ref: 'Scion Origin - p.145', livre: 'Origin', nom: 'Sbire', prim: 5, sec: 4, des: 2, sante: 1, def: 1, init: 3, rang: 1, extras: '' },
	{ ref: 'Scion Origin - p.145', livre: 'Origin', nom: 'Professionnel', prim: 7, sec: 5, des: 3, sante: 2, def: 2, init: 5, rang: 2, extras: 'Un Cran au-dessus : Amélioration +1 (au choix du MJ).' },
	{ ref: 'Scion Origin - p.145', livre: 'Origin', nom: 'Vilain', prim: 9, sec: 7, des: 5, sante: 4, def: 3, init: 7, rang: 3, extras: "Joker : tant que le Vilain meurt hors champ ou dans des circonstances douteuses, il peut révéler plus tard avoir miraculeusement survécu. Coûte 1 Tension. Recharge : un arc." },
	{ ref: 'Scion Origin - p.145', livre: 'Origin', nom: 'Monstre', prim: 11, sec: 9, des: 5, sante: 6, def: 4, init: 9, rang: 4, extras: "Certains Monstres utilisent les règles de Segments ou de Taille ; au Palier Mortel, peu devraient avoir plus de 2 Segments ou une Taille supérieure à 1 (2 si les PJ sont armés jusqu'aux dents)." },
	{ ref: 'Scion Hero - p.286', livre: 'Hero', nom: 'Adversaire', prim: 7, sec: 5, des: 3, sante: 1, def: 1, init: 4, rang: 2, extras: 'Amélioration +1 (au choix du MJ).' },
	{ ref: 'Scion Hero - p.286', livre: 'Hero', nom: 'Rival', prim: 9, sec: 7, des: 5, sante: 3, def: 3, init: 6, rang: 3, extras: "Amélioration +2 aux Cascades autres qu'Infliger des Dommages." },
	{ ref: 'Scion Hero - p.286-287', livre: 'Hero', nom: 'Némésis', prim: 11, sec: 9, des: 6, sante: 5, def: 4, init: 9, rang: 4, extras: 'Arsenal Mystique (si approprié).' },
	{ ref: 'Scion Hero - p.287', livre: 'Hero', nom: 'Rejeton Titanesque', prim: 13, sec: 11, des: 7, sante: 10, def: 4, init: 10, rang: 5, extras: 'Présence Apocalyptique ; la plupart des Rejetons Titanesques utilisent les règles de Segments ou de Taille.' },
	{ ref: 'Titanomachy - p.101', livre: 'Titanomachy', nom: 'Rejeton', prim: 6, sec: 4, des: 2, sante: 1, def: 0, init: 1, rang: 1, extras: "Tous les Rejetons ont la Qualité Tactiques de Groupe. Ils partagent les Qualités du Rejeton Titanesque qui les a engendrés, mais n'ont pas d'Éclats." },
	{ ref: 'Titanomachy - p.101', livre: 'Titanomachy', nom: 'Serviteur Titanesque', prim: 11, sec: 9, des: 6, sante: 5, def: 2, init: 7, rang: 4, extras: "Amélioration +1 (au choix du MJ). Les Serviteurs Titanesques gagnent comme Qualité un Talent d'une des Vocations de leur Titan." },
	{ ref: 'Scion Demigod - p.209', livre: 'Demigod', nom: 'Parangon', prim: 8, sec: 6, des: 5, sante: 1, def: 3, init: 4, rang: 3, extras: 'Les Parangons sont de Palier 1 : ils lancent contre un seuil de 8 et non de 7.' },
	{ ref: 'Scion Demigod - p.209', livre: 'Demigod', nom: 'Mythique', prim: 8, sec: 6, des: 5, sante: 4, def: 4, init: 5, rang: 5, extras: 'Les antagonistes Mythiques ont généralement diverses Qualités et divers Éclats qui reproduisent certains Dons.' },
	{ ref: 'Scion Demigod - p.209-210', livre: 'Demigod', nom: 'Transcendant', prim: 9, sec: 7, des: 5, sante: 5, def: 5, init: 6, rang: 5, extras: 'Comme les antagonistes Mythiques ; ils sont aussi généralement accompagnés de Privilèges.' },
	{ ref: 'Scion Demigod - p.210', livre: 'Demigod', nom: 'Avatar', prim: 10, sec: 8, des: 6, sante: 6, def: 5, init: 5, rang: 6, extras: 'Comme les antagonistes Transcendants, plus ce que le MJ juge approprié pour un Dieu manifesté.' },
	{ ref: 'Scion God - p.235', livre: 'God', nom: 'Primordial', prim: 15, sec: 12, des: 7, sante: 8, def: 7, init: 7, rang: 7, extras: "Pour toute comparaison de Paliers, compte toujours un Palier au-dessus de ses adversaires (sauf face à d'autres Primordiaux, dont il peut égaler le Palier). Un pouvoir qui abaisse son Palier ne peut pas le faire descendre sous « un Palier au-dessus de l'adversaire de plus haut Palier »." },
	{ ref: 'Scion God - p.235-236', livre: 'God', nom: 'Essence Divine', prim: 14, sec: 12, des: 8, sante: 10, def: 8, init: 8, rang: 7, extras: "Dans son Royaume natal, compte toujours un Palier au-dessus de ses adversaires, sauf face à un Primordial ; même plancher que le Primordial. Hors de son Royaume, cette règle ne s'applique pas (si un pouvoir désigne un autre Royaume comme le sien, elle s'applique dès le début du tour suivant)." }
];
