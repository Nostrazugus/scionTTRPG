import type { ScionData } from '#lib/data/scion-data.ts';
import type { AxisKey, Sheet } from './sheet.ts';

/** Vertus et Actes : les mêmes dans l'onglet Légende et en Mode séance. */

export interface VirtueAxis {
	key: AxisKey;
	title: string;
	ends: string[];
}
export function virtueAxes(d: Sheet, lists: ScionData['lists']): VirtueAxis[] {
	const virtues = (pantheon: string) => {
		const p = lists.pantheons?.find((x) => x.nom === pantheon);
		return [String(p?.vertu1 ?? 'Vertu 1'), String(p?.vertu2 ?? 'Vertu 2')];
	};
	const flight = lists.envolees?.find((x) => x.nom === d.envolee);
	const all: (VirtueAxis & { show: boolean })[] = [
		{ show: d.ichorDivin, key: 'vertuAxisDivin', title: 'Vertus du Panthéon Divin', ends: virtues(d.divinitePantheon) },
		{ show: d.titanide, key: 'vertuAxisTitan', title: 'Vertus du Panthéon du Titan', ends: virtues(d.titanPantheon) },
		{ show: d.conscienceMythos, key: 'vertuAxisMythos', title: 'Vertus du Mythos', ends: virtues('Mythos') },
		{ show: d.heritierDraconique, key: 'rememorationAxis', title: 'Remémoration', ends: [String(flight?.chiffre ?? 'Chiffre'), String(flight?.defection ?? 'Défection')] }
	];
	return all.filter((a) => a.show);
}

const ACTES = [
	{ key: 'acteCourt1', label: 'Acte court 1' },
	{ key: 'acteCourt2', label: 'Acte court 2' },
	{ key: 'acteCourt3', label: 'Acte court 3' },
	{ key: 'acteMythos', label: 'Acte Mythos', onlyIf: 'conscienceMythos' },
	{ key: 'acteLong', label: 'Acte long' },
	{ key: 'acteGroupe', label: 'Acte de groupe' },
	{ key: 'acteCouvee', label: 'Acte de Couvée', onlyIf: 'heritierDraconique' },
	{ key: 'acteMemoriel', label: 'Acte Mémoriel', onlyIf: 'heritierDraconique' },
	{ key: 'acteDraconique', label: 'Acte Draconique', onlyIf: 'heritierDraconique' }
] as const;
export const deeds = (d: Sheet) => ACTES.filter((a) => !('onlyIf' in a) || d[a.onlyIf]);
/** L'issue d'un Acte, selon `deedState`. */
export const DEED_STATES = ['à faire', 'réussi', 'réussi', 'échoué'];
