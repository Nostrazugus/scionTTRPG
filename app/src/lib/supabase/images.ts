import { supabase } from './client.ts';
import type { MapImage } from '#lib/ui/mapStyle.ts';
import { french, type Refusal } from './failure.ts';

/**
 * Images privées, en JPEG : `registre/<table>/…` pour le MJ, `personnages/<personnage>/…` pour qui peut lire la fiche,
 * `journal/<table>/<auteur>/…` pour qui peut lire l'article, `carte/<table>/…` pour les joueurs quand le MJ la montre.
 */
const files = () => supabase.storage.from('scion-images');
/** Côté le plus long, comme les images du Journal. */
const LARGE = 1600;
/** La vignette est carrée. */
const SMALL = 256;

/** Une image du Journal peut aussi être l'adresse d'un autre site : elle n'a pas de vignette. */
export const isAddress = (path: string) => /^https?:/.test(path);
/** Vignette rangée à côté de l'image. */
export const thumb = (path: string) => (isAddress(path) ? path : path.replace(/\.jpg$/, '-p.jpg'));
export const registreFolder = (tableId: string) => `registre/${tableId}`;
export const journalFolder = (tableId: string, userId: string) => `journal/${tableId}/${userId}`;
export const portraitFolder = (characterId: string) => `personnages/${characterId}`;

/** « Bucket not found » : l'espace des images n'existe pas encore. */
const failure = (e: Refusal) => new Error(/bucket not found/i.test(e.message) ? 'le script Supabase des images n’a pas encore été lancé' : french(e));

function draw(image: HTMLImageElement, width: number, height: number, from: { x: number; y: number; w: number; h: number }): Promise<Blob> {
	const canvas = document.createElement('canvas');
	canvas.width = width;
	canvas.height = height;
	const g = canvas.getContext('2d')!;
	// Le JPEG n'a pas de transparence.
	g.fillStyle = '#ffffff';
	g.fillRect(0, 0, width, height);
	g.drawImage(image, from.x, from.y, from.w, from.h, 0, 0, width, height);
	return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('image illisible'))), 'image/jpeg', 0.82));
}
async function opened<T>(file: File, use: (image: HTMLImageElement) => Promise<T>): Promise<T> {
	const url = URL.createObjectURL(file);
	try {
		const image = new Image();
		image.src = url;
		await image.decode().catch(() => {
			throw new Error('ce fichier n’est pas une image que ton navigateur sait lire (essaie en JPEG ou PNG)');
		});
		return await use(image);
	} finally {
		URL.revokeObjectURL(url);
	}
}
const shrink = (file: File): Promise<{ large: Blob; small: Blob }> =>
	opened(file, async (image) => {
		const [w, h] = [image.naturalWidth, image.naturalHeight];
		const k = Math.min(1, LARGE / Math.max(w, h));
		const side = Math.min(w, h);
		return {
			large: await draw(image, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), { x: 0, y: 0, w, h }),
			// En hauteur, le visage est plutôt vers le haut.
			small: await draw(image, SMALL, SMALL, { x: (w - side) / 2, y: (h - side) * 0.2, w: side, h: side })
		};
	});

/** Réduit et range une image ; rend son chemin. */
export async function uploadImage(folder: string, file: File): Promise<string> {
	const { large, small } = await shrink(file);
	const path = `${folder}/${crypto.randomUUID()}.jpg`;
	const options = { contentType: 'image/jpeg', cacheControl: '31536000' };
	const first = await files().upload(path, large, options);
	if (first.error) throw failure(first.error);
	const second = await files().upload(thumb(path), small, options);
	if (second.error) {
		await files().remove([path]);
		throw failure(second.error);
	}
	return path;
}
/** Côtés essayés pour une carte, qui se regarde de près, jusqu'à tenir dans la limite du stockage (4 Mo). */
const MAP_SIDES = [4096, 3000, 2200, LARGE];
const MAX_BYTES = 4_000_000;
/** Range la carte du MJ, sans vignette. */
export async function uploadMap(tableId: string, file: File): Promise<MapImage> {
	const made = await opened(file, async (image) => {
		const [w, h] = [image.naturalWidth, image.naturalHeight];
		for (const side of MAP_SIDES) {
			const k = Math.min(1, side / Math.max(w, h));
			const size = { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
			const blob = await draw(image, size.w, size.h, { x: 0, y: 0, w, h });
			if (blob.size <= MAX_BYTES) return { blob, ...size };
		}
		throw new Error('cette image reste trop lourde, même réduite');
	});
	const path = `carte/${tableId}/${crypto.randomUUID()}.jpg`;
	const { error } = await files().upload(path, made.blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
	if (error) throw /row-level security/i.test(error.message) ? new Error('le script Supabase « 2026-12-28-image-carte.sql » n’a pas encore été lancé') : failure(error);
	return { path, w: made.w, h: made.h };
}
/** Range une copie de l'image, et de sa vignette, dans un autre dossier ; rend son chemin. */
export async function copyImage(from: string, folder: string): Promise<string> {
	const path = `${folder}/${crypto.randomUUID()}.jpg`;
	const first = await files().copy(from, path);
	if (first.error) throw failure(first.error);
	const second = await files().copy(thumb(from), thumb(path));
	if (second.error) {
		await files().remove([path]);
		throw failure(second.error);
	}
	return path;
}
/** Au mieux : un fichier resté en trop n'est montré nulle part. */
export async function removeImages(paths: string[]) {
	if (paths.length) await files().remove(paths.flatMap((p) => [p, thumb(p)])).catch(() => {});
}
/** Chemins des fichiers d'un dossier, ou rien s'il est illisible. */
export async function listImages(folder: string): Promise<string[] | null> {
	const { data, error } = await files().list(folder, { limit: 1000 });
	return error ? null : data.map((f) => `${folder}/${f.name}`);
}
/** Ne garde qu'un portrait dans le dossier d'un personnage. */
export async function keepOnly(characterId: string, path = '') {
	const found = (await listImages(portraitFolder(characterId)).catch(() => null)) ?? [];
	const extra = found.filter((f) => f !== path && f !== thumb(path));
	if (extra.length) await files().remove(extra).catch(() => {});
}

/** Adresses temporaires ; '' pour une image absente ou interdite. */
export async function signImages(paths: string[], seconds: number): Promise<Map<string, string>> {
	const { data, error } = await files().createSignedUrls(paths, seconds);
	if (error) throw failure(error);
	return new Map(data.map((d) => [d.path ?? '', d.error ? '' : (d.signedUrl ?? '')]));
}
