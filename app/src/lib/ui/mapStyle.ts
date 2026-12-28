/** Une image du MJ, et sa taille en pixels. */
export interface MapImage {
	path: string;
	w: number;
	h: number;
}
/** Ce que le MJ masque sur la carte de sa table, et ses teintes. Rangé avec la table (`tables.map_style`). */
export interface MapStyle {
	/** Routes montrées : 0 aucune, puis un des `ROAD_LEVELS`. */
	routes: number;
	/** Noms et icônes. */
	sansNoms: boolean;
	/** Bâtiments, quartiers, aéroports et frontières. */
	sansBatiments: boolean;
	parchemin: boolean;
	/** Sa propre carte, gardée même quand la carte du monde est montrée. */
	image?: MapImage;
	/** La table montre l'image, pas la carte du monde. */
	surImage?: boolean;
}
/** Toutes les routes, chemins et voies ferrées compris : une table qui n'a rien réglé. */
export const ALL_ROADS = 4;
export const ROAD_LEVELS = [
	{ level: 0, label: 'Aucune' },
	{ level: 1, label: 'Grands axes' },
	{ level: 2, label: '+ routes secondaires' },
	{ level: 3, label: '+ rues' }
];
const ROAD_CLASSES = [[], ['motorway', 'trunk', 'primary'], ['secondary', 'tertiary'], ['minor'], ['service', 'track', 'path', 'pedestrian']];
/** Les sortes de routes d'OpenFreeMap que ce réglage montre. */
export const roadClasses = (level: number) => ROAD_CLASSES.slice(0, level + 1).flat();
const KEYS = ['sansNoms', 'sansBatiments', 'parchemin'] as const;
const all = (on: boolean): MapStyle => ({ routes: on ? 0 : ALL_ROADS, sansNoms: on, sansBatiments: on, parchemin: on });
export const PLAIN_MAP = all(false);
export const OLD_MAP = all(true);
export const readMapStyle = (raw: unknown): MapStyle => {
	const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	// Avant ces réglages, une seule case masquait toutes les routes.
	const routes = Number.isInteger(r.routes) && Number(r.routes) >= 0 && Number(r.routes) <= ALL_ROADS ? Number(r.routes) : r.sansRoutes === true ? 0 : ALL_ROADS;
	const style = { routes, ...Object.fromEntries(KEYS.map((k) => [k, r[k] === true])) } as MapStyle;
	const i = r.image as MapImage | undefined;
	if (typeof i?.path === 'string' && i.path.startsWith('carte/') && i.w > 0 && i.h > 0) Object.assign(style, { image: { path: i.path, w: i.w, h: i.h }, surImage: r.surImage === true });
	return style;
};
/** L'image que la table montre à la place de la carte du monde. */
export const shownImage = (s: MapStyle | undefined) => (s?.surImage ? s.image : undefined);

interface At {
	lat: number;
	lng: number;
}
/**
 * Les places sur une image : son plus long côté fait 80 unités, à partir de la longitude 200.
 * La carte du monde s'arrête à 180 : une place dit d'elle-même sur laquelle des deux elle est.
 */
const SIDE = 80;
const WEST = 200;
/** Jusqu'où la vue s'éloigne de l'image : assez pour montrer une épingle au-dessus d'un volet. */
export const IMAGE_REACH: [[number, number], [number, number]] = [[-1.5 * SIDE, WEST - SIDE], [1.5 * SIDE, WEST + 2 * SIDE]];
export const onImage = (at: { lng: number | null }) => (at.lng ?? 0) > 180;
export function imageBounds({ w, h }: MapImage): [[number, number], [number, number]] {
	const k = SIDE / Math.max(w, h);
	return [[(-h * k) / 2, WEST], [(h * k) / 2, WEST + w * k]];
}
/** La place la plus proche dans l'image. */
export function insideImage(at: At, image: MapImage): At {
	const [[south, west], [north, east]] = imageBounds(image);
	return { lat: Math.min(north, Math.max(south, at.lat)), lng: Math.min(east, Math.max(west, at.lng)) };
}
/** La même longitude, entre -180 et 180. */
export const wrapped = (at: At): At => ({ lat: at.lat, lng: at.lng >= -180 && at.lng <= 180 ? at.lng : ((((at.lng + 180) % 360) + 360) % 360) - 180 });

export const sameMap = (a: MapStyle, b: MapStyle) => a.routes === b.routes && KEYS.every((k) => a[k] === b[k]);

/** Un style MapLibre, réduit à ce qu'on y retouche. */
interface Layer {
	id: string;
	type: string;
	'source-layer'?: string;
	paint?: Record<string, unknown>;
	[key: string]: unknown;
}
export interface GlStyle {
	layers: Layer[];
	[key: string]: unknown;
}

const ROADS = ['transportation', 'transportation_name'];
const BUILT = ['building', 'boundary', 'aeroway', 'landuse'];
const LAND: Record<string, string> = { wood: '#b9b27c', grass: '#d9cd98', ice: '#f4ecd8', wetland: '#c3bd92', sand: '#e6cf9a' };

function parchment(l: Layer): Layer {
	const p = { ...l.paint };
	const from = l['source-layer'];
	if (l.type === 'background') p['background-color'] = '#ead9b5';
	else if (l.type === 'raster') Object.assign(p, { 'raster-saturation': -0.7, 'raster-opacity': 0.45 });
	else if (l.type === 'fill') {
		delete p['fill-pattern'];
		delete p['fill-outline-color'];
		p['fill-color'] = from === 'water' ? '#9db5ad' : from === 'landcover' ? (LAND[l.id.replace('landcover_', '')] ?? '#d9cd98') : from === 'park' ? '#d9cd98' : from === 'transportation' ? '#f3e6c8' : '#d9c194';
		p['fill-opacity'] = from === 'water' ? 1 : from === 'park' ? 0.35 : 0.7;
	} else if (l.type === 'fill-extrusion') p['fill-extrusion-color'] = '#d0b685';
	else if (l.type === 'line') {
		p['line-color'] = from === 'waterway' ? '#7f9c96' : from === 'transportation' ? (l.id.endsWith('_casing') ? '#b89b68' : l.id.includes('rail') ? '#a58d63' : '#f3e6c8') : '#a58d63';
	} else if (l.type === 'symbol') Object.assign(p, { 'text-color': '#4b3a20', 'text-halo-color': '#f1e4c6' });
	return { ...l, paint: p };
}
/** Le style d'OpenFreeMap, sans ce que le MJ masque. */
export function restyle(base: GlStyle, s: MapStyle): GlStyle {
	const layers = base.layers.filter((l) => {
		const from = l['source-layer'] ?? '';
		return !((!s.routes && ROADS.includes(from)) || (s.sansNoms && l.type === 'symbol') || (s.sansBatiments && (BUILT.includes(from) || l.id === 'park_outline')));
	});
	const shown = s.routes >= ALL_ROADS ? layers : layers.map((l) => (ROADS.includes(l['source-layer'] ?? '') ? { ...l, filter: ['all', l.filter ?? true, ['match', ['get', 'class'], roadClasses(s.routes), true, false]] } : l));
	return { ...base, layers: s.parchemin ? shown.map(parchment) : shown };
}
