/** Niveaux d'une blessure, du plus léger au plus grave. Les mêmes que dans le script SQL. */
export const WOUNDS = ['Contusion', 'Meurtri', 'Mutilé', 'Hors-Jeu'] as const;
export type Wound = (typeof WOUNDS)[number];
