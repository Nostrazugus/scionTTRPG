import type { RangTier } from './sections.ts';

/**
 * Contenu de la fiche tel qu'il est rangé dans Supabase (colonne characters.data),
 * identique à l'objet « state » de fiche.html. Seuls les champs déjà repris sont typés ;
 * le reste est conservé tel quel pour ne rien perdre.
 */
export interface FicheData {
	joueur?: string;
	personnage?: string;
	/** Chemin du portrait, dans les images privées. */
	portrait?: string;
	origine?: string;
	pantheon?: string;
	divinite?: string;
	divinitePantheon?: string;
	diviniteNom?: string;
	titanPantheon?: string;
	titanNom?: string;
	seigneurMythos?: string;
	ichorDivin?: boolean;
	titanide?: boolean;
	heritierDraconique?: boolean;
	conscienceMythos?: boolean;
	rangTier?: RangTier;
	legendTotal?: number;
	legendSpent?: number;
	/** Niveau de Conscience, si « Conscience du Mythos » est coché. */
	mythosTotal?: number;
	/** Niveau d'Héritage, pour un Héritier Draconique. */
	heritageTotal?: number;
	[key: string]: unknown;
}

export interface CharacterRow {
	id: string;
	table_id: string | null;
	owner_id: string;
	name: string | null;
	visible: boolean | null;
	data: FicheData | null;
	created_at: string;
	updated_at: string | null;
	/** actif, retrait, mort, pnj (ajouté par le lot 2). */
	status?: 'actif' | 'retrait' | 'mort' | 'pnj';
	/** Joueur parti dont le MJ a repris le personnage, et son pseudo s'il est connu. */
	former_owner?: string | null;
	former_player?: string | null;
}
/** Pseudo du joueur parti ; '' pour un personnage qui n'a pas changé de mains. */
export const formerPlayer = (row: CharacterRow) => (row.former_owner ? row.former_player || 'un joueur parti' : '');

export const RANG_LABELS: Record<RangTier, string> = {
	'': 'Rang non défini',
	mortel: 'Mortel',
	heros: 'Héros',
	'demi-dieu': 'Demi-Dieu',
	dieu: 'Dieu',
	alliance: 'Alliance',
	sorcier: 'Sorcier'
};

/** Nom affiché : celui de la fiche, sinon celui choisi à la création. */
export function characterName(row: CharacterRow): string {
	const fromSheet = row.data?.personnage?.trim();
	if (fromSheet) return fromSheet;
	if (row.name && row.name !== '(Sans nom)') return row.name;
	return 'Sans nom';
}
/** « de Brann », « d’Aliénor ». */
export const of = (name: string) => (/^[aeiouœæ]/i.test(name.normalize('NFD')) ? `d’${name}` : `de ${name}`);

export interface Level {
	id: 'legende' | 'conscience' | 'heritage';
	label: string;
	value: number;
}
/** Niveaux du personnage, avec les mêmes règles que la fiche : la Conscience et l'Héritage seulement s'il y a droit. */
export function levels(d: FicheData): Level[] {
	const out: Level[] = [{ id: 'legende', label: 'Légende', value: Number(d.legendTotal) || 0 }];
	if (d.conscienceMythos) out.push({ id: 'conscience', label: 'Conscience', value: Number(d.mythosTotal) || 0 });
	if (d.heritierDraconique) out.push({ id: 'heritage', label: 'Héritage', value: Number(d.heritageTotal) || 0 });
	// Un personnage sans Légende (Mythos, Héritier) montre d'abord le niveau qui lui sert.
	return out.length > 1 && !out[0].value ? out.slice(1) : out;
}

/** Parent divin, titanesque ou Seigneur du Mythos, selon ce qui est rempli. */
export function parentage(d: FicheData): string {
	if (d.ichorDivin && d.diviniteNom) return `Enfant de ${d.diviniteNom}`;
	if (d.titanide && d.titanNom) return `Enfant de ${d.titanNom}`;
	if (d.conscienceMythos && d.seigneurMythos) return `Éveillé par ${d.seigneurMythos}`;
	if (d.heritierDraconique && d.ancetreDraconique) return `Héritier de ${d.ancetreDraconique}`;
	return '';
}

/** Vocations remplies, avec leur niveau : « Guerrier 3 · Gardien 2 ». */
export function vocationLine(d: FicheData): string {
	const all = Array.isArray(d.vocations) ? (d.vocations as ({ name?: string; level?: number } | null)[]) : [];
	return all.filter((v) => v?.name).map((v) => [v!.name, v!.level || ''].filter(Boolean).join(' ')).join(' · ');
}
