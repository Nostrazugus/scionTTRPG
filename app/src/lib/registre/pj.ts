import { specsOf } from '../fiche/effects.ts';
import { ATTR_NAMES, COMPETENCES, prepareSheet, SANTE, type Dot, type Sheet } from '#lib/fiche/sheet.ts';
import { deedState, segmentSize } from '#lib/fiche/rules.ts';
import { characterName, levels, parentage, RANG_LABELS } from '#lib/fiche/types.ts';
import type { TableCharacter } from '#lib/supabase/tables.ts';
import { num } from './registre.ts';

/** Ce que le registre lit sur une fiche. Il n'y écrit jamais. */
export interface Pj {
	id: string;
	name: string;
	player: string;
	owner: string;
	row: TableCharacter;
	sheet: Sheet;
}
export const toPj = (row: TableCharacter, player: string): Pj => ({ id: row.id, name: characterName(row), player, owner: row.owner_id, row, sheet: prepareSheet(row.data, row.name) });

export const describe = (p: Pj) => [RANG_LABELS[p.sheet.rangTier ?? ''], parentage(p.sheet) || p.sheet.pantheon].filter(Boolean).join(' · ');
/** Légende restante, et les autres niveaux du personnage. */
export const levelText = (p: Pj) => levels(p.sheet).map((l) => (l.id === 'legende' ? `Légende ${Math.max(0, l.value - num(p.sheet.legendSpent))}/${l.value}` : `${l.label} ${l.value}`)).join(' · ');

const DEEDS: [string, string][] = [
	['acteCourt1', 'Court terme'], ['acteCourt2', 'Court terme'], ['acteCourt3', 'Court terme'], ['acteLong', 'Long terme'], ['acteGroupe', 'De groupe'],
	['acteMythos', 'Mythos'], ['acteCouvee', 'Couvée'], ['acteMemoriel', 'Mémoriel'], ['acteDraconique', 'Draconique']
];
export interface Deed {
	kind: string;
	text: string;
	state: 'open' | 'won' | 'lost';
}
export function deeds(d: Sheet): Deed[] {
	return DEEDS.map(([key, kind]): Deed => {
		const done = deedState(d[`${key}Done`]);
		return { kind, text: String(d[key] ?? '').trim(), state: done === 3 ? 'lost' : done ? 'won' : 'open' };
	}).filter((x) => x.text);
}

const PRIVILEGES: [string, string][] = [['reliques', 'Relique'], ['guides', 'Guide'], ['disciples', 'Disciples'], ['creatures', 'Créature'], ['sectes', 'Secte'], ['sanctuaires', 'Sanctuaire'], ['royaumes', 'Royaume']];
type Row = Record<string, unknown>;
const rows = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is Row => !!x && typeof x === 'object');
const eachPrivilege = (d: Sheet) => PRIVILEGES.flatMap(([key, kind]) => rows(d[key]).map((x) => ({ kind, x })));
export const privileges = (d: Sheet) => eachPrivilege(d).filter(({ x }) => x.nom || num(x.niveau)).map(({ kind, x }) => ({ kind, name: String(x.nom || kind), level: num(x.niveau) }));

export interface Bond {
	name: string;
	role: string;
	strength: number;
	destiny: boolean;
}
/** Liens du Destin (Contacts et Privilèges), puis liens ordinaires des Contacts. */
export function bonds(d: Sheet): Bond[] {
	const contacts = rows(d.contacts).map((c) => ({ ...c, name: String(c.nom || '').trim() || 'Contact sans nom' }) as Row & { name: string });
	return [
		...contacts.filter((c) => c.lienDestin || num(c.lienDestinNiveau)).map((c) => ({ name: c.name, role: String(c.lienDestin || ''), strength: num(c.lienDestinNiveau), destiny: true })),
		...eachPrivilege(d).filter(({ x }) => x.lienDestinNom || num(x.lienDestin)).map(({ kind, x }) => ({ name: String(x.nom || kind), role: String(x.lienDestinNom || ''), strength: num(x.lienDestin), destiny: true })),
		...contacts.filter((c) => c.lienType || num(c.lienNiveau)).map((c) => ({ name: c.name, role: String(c.lienType || ''), strength: num(c.lienNiveau), destiny: false }))
	];
}

/** Cases de santé des Formes, dans l'ordre : cochées, et sur combien. */
export function wounds(d: Sheet): { name: string; boxes: { on: boolean; armor: boolean }[] }[] {
	return d.formes.flatMap((f) =>
		f.segments.map((s, i) => ({
			name: [f.nom, f.segments.length > 1 && (s.nom || `Segment ${i + 1}`)].filter(Boolean).join(' · '),
			boxes: SANTE.flatMap((t) => s.marks[t].slice(0, segmentSize(f, t)).map((m) => ({ on: m.checked, armor: t === 'Sain' })))
		}))
	).filter((s) => s.boxes.length);
}
/** Les Conditions en cours : sur la fiche, une case cochée veut dire « active ». */
export const conditions = (d: Sheet) => d.conditions.filter((c) => c.name && c.check);

const dots = (v: Dot[]) => v.filter(Boolean).length;
export const attributes = (d: Sheet) => Object.entries(ATTR_NAMES).map(([key, name]) => ({ name, dots: dots(d.attr[key]) }));
export const skills = (d: Sheet) => COMPETENCES.map(([key, name]) => ({ name, dots: dots(d.comp[key].v), spec: specsOf(d.comp[key]).join(', ') })).filter((c) => c.dots || c.spec);
export const playerNotes = (d: Sheet) => d.notesBlocs.filter((n) => n.texte?.trim());
export const stats = (d: Sheet) => (['defense', 'initiative', 'mouvement'] as const).map((k) => ({ label: { defense: 'Défense', initiative: 'Initiative', mouvement: 'Mouvement' }[k], value: d[k] })).filter((x) => x.value !== '' && x.value !== 0);
