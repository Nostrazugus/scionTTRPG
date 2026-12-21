/**
 * Accès au prototype (/v2/) : seulement les comptes de test listés ici.
 * Les adresses seront ajoutées à l'étape 1. Liste vide = personne n'entre.
 * Ce filtre ne protège que l'affichage : les données restent protégées par Supabase.
 */
export const PROTOTYPE_TESTERS: readonly string[] = [];

export function canUsePrototype(email: string | undefined | null): boolean {
	if (!email) return false;
	return PROTOTYPE_TESTERS.includes(email.trim().toLowerCase());
}
