import type { FicheData } from './types.ts';

/** Enregistre une fiche dans un fichier, que « Importer une fiche » sait relire. */
export function downloadSheet(data: FicheData, name: string) {
	const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
	const a = document.createElement('a');
	a.href = url;
	a.download = `${name.replace(/[\\/:*?"<>|]/g, '').trim() || 'fiche-scion'}.json`;
	a.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
