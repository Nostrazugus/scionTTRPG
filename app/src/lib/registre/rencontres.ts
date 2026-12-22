/** Repères de rencontre (Titanomachy p. 97-99), par tranche de Légende des PJ. */
export interface Rencontre {
	min: number;
	max: number;
	titre: string;
	ref: string;
	lignes: string[];
}
export const RENCONTRE_GENERAL = "La plupart des Antagonistes ne devraient avoir que quelques Qualités ou Éclats, peut-être un de chaque. Les Sbires n'en ont pas. Choisir l'archétype d'après la Légende des PJ, et les Qualités et Éclats d'après leurs capacités (Talents, Sphères, Privilèges). — Titanomachy p. 97-98";
export const RENCONTRES: Rencontre[] = [
	{ min: -99, max: 0, titre: 'Pré-Visitation (Légende 0)', ref: 'Titanomachy p. 97-98', lignes: [
		"Plutôt les archétypes de Scion Origin. Adversaire, Rival et Némésis (Hero) correspondent à peu près à Professionnel, Vilain et Monstre : mêmes réserves, moins de Défense et de Santé, mais une Amélioration de plus sur une ou plusieurs actions.",
		"Sbires / Adversaires : tombent en un coup. Seuls : 2 Sbires ou 1 Adversaire par PJ. Avec un autre Antagoniste : 1 Sbire ou Adversaire pour 2 PJ.",
		"Professionnel : 1 Professionnel avec plusieurs Sbires, ou 2 à 3 Professionnels. Avec des Adversaires, en réduire le nombre.",
		"Vilain / Rival : généralement seul ; quelques Sbires en renfort, au plus 1 pour 3 PJ.",
		"Monstre / Némésis : redoutable avant la Visitation ; seul uniquement."] },
	{ min: 1, max: 2, titre: 'Légende 1-2', ref: 'Titanomachy p. 98', lignes: [
		"Surtout des archétypes de Scion Hero. Professionnels et Vilains restent possibles en opposants mineurs : on peut en mettre un de plus que leur équivalent Hero.",
		"Tous les Antagonistes ont quelques Qualités et Éclats ; même un Adversaire peut avoir une ou deux Qualités. Un groupe sur un même thème peut partager Qualités ou Éclats.",
		"Adversaires : seuls, 1 par PJ ; avec un Antagoniste plus fort, 1 pour 2 PJ.",
		"Rival : seul ou par 2-3 ; un Rival seul est souvent accompagné d'Adversaires.",
		"Némésis : généralement seul, éventuellement avec 1 Rival ou quelques Adversaires pour corser le combat.",
		"Rejeton Titanesque : très redoutable à ce niveau. À réserver à un boss de fin d'arc, combattu seul, sans Échelle ; retirer des Qualités et Éclats pour l'adoucir."] },
	{ min: 3, max: 4, titre: 'Légende 3-4', ref: 'Titanomachy p. 98-99', lignes: [
		"Les PJ ont plus de Sphères, de Privilèges et de Talents et dépensent plus de Légende : ils encaissent des combats plus vastes et plus fréquents.",
		"Adversaires : seuls, 2 par PJ ; avec un Antagoniste plus fort, 1 par PJ.",
		"Rival : rarement seul, toujours avec des Adversaires ou d'autres Rivaux.",
		"Némésis : peut combattre seul ; lui donner plus de Qualités ou d'Éclats face à un groupe bien équipé. Souvent appuyé par des Adversaires ou des Rivaux.",
		"Rejeton Titanesque : toujours redoutable, mais les PJ s'en sortent mieux. Peut avoir un archétype inférieur ou quelques Adversaires avec lui. Lui donner de l'Échelle, sans dépasser 2 dans un même domaine."] },
	{ min: 5, max: 99, titre: 'Légende 5 et plus', ref: 'Titanomachy p. 99', lignes: [
		"Les Paliers montent des deux côtés : les conseils des tranches 1-2 et 3-4 valent pour les archétypes Demi-dieu (Légende 5-6 et 6-7) et Dieu (Légende 8-9 et 10-11).",
		"Les très grandes menaces (Goliaths, Titans) se réservent aux combats contre un seul Antagoniste plutôt qu'à un ensemble."] }
];
export const encounterFor = (legende: number) => RENCONTRES.find((r) => legende >= r.min && legende <= r.max) ?? RENCONTRES[0];
