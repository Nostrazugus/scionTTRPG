import type { ScionData } from '#lib/data/scion-data.ts';
import { newPrivilege, put, raisePrivilege, specsOf } from './effects.ts';
import { byText, codexOption, linkedTalents, numbered, sphereItems, spherePowers, str, type Option } from './powers.ts';
import { PRIVILEGES } from './privileges.ts';
import { FAMILIES } from './sections.ts';
import { APPROCHES, ATTR_NAMES, COMPETENCES, type Effect, type Privilege, type PrivilegeKind, type Sheet } from './sheet.ts';
import { canRaise, changeApproche, prices, raise, spend, traitLevel, xpLeft, type Price, type Raised } from './xp.ts';

/** Le formulaire de dépense : ce qu'on peut acheter, ce qu'il faut choisir, et l'achat lui-même. */

type Lists = ScionData['lists'];
/** Une dépense hors barème, au coût libre. */
export const OTHER = 'Autre';
/** Le barème nomme « Sphère » l'achat d'un Don par un Denizen. */
export const natureLabel = (nature: string) => (nature === 'Sphère' ? 'Don de Denizen' : nature);

const isDenizen = (name: string) => name.startsWith('Denizen');
const denizens = (d: Sheet, lists: Lists) => sphereItems(d, lists).map((s) => s.name).filter(isDenizen);
const FOR: Record<string, (d: Sheet, lists: Lists) => boolean> = {
	Sphère: (d, lists) => denizens(d, lists).length > 0,
	'Débloquer Pouvoir Inné': (d) => d.titanide,
	'Débloquer Épicentre': (d) => d.ichorDivin || d.conscienceMythos,
	'Transformation Draconique': (d) => d.heritierDraconique
};
/** Les dépenses qui concernent ce personnage. */
export const offers = (d: Sheet, lists: Lists): Price[] => prices(lists).filter((p) => FOR[p.nature]?.(d, lists) ?? true);

const TRAIT: Record<string, Raised['kind']> = { Attribut: 'attr', Compétence: 'comp' };
const privilegeKinds = (d: Sheet) =>
	FAMILIES.find((f) => f.id === 'privileges')!.sections.filter((s) => s.visibleIf?.(d) ?? true).map((s) => s.id as PrivilegeKind);
const itemsOf = (d: Sheet, kind: PrivilegeKind) => d[kind] as Privilege[];

export interface Form {
	/** Première liste, puis la seconde une fois la première choisie. */
	first?: { label: string; options: Option[]; empty: string };
	second?: { label: string; options: Option[] };
	text?: { label: string; placeholder: string; required: boolean };
}
export function form(d: Sheet, lists: Lists, nature: string, first: string): Form {
	const kind = TRAIT[nature];
	if (kind) {
		const names = kind === 'attr' ? Object.entries(ATTR_NAMES) : COMPETENCES;
		const options = names.map(([key, name]) => {
			const free = canRaise(d, { kind, key });
			const level = traitLevel(d, { kind, key });
			return { value: key, label: free ? `${name}, de ${level} à ${level + 1}` : `${name}, au maximum`, disabled: !free };
		});
		return { first: { label: 'Lequel ?', options, empty: '' } };
	}
	switch (nature) {
		case 'Approche Favorite':
			return { first: { label: 'Laquelle ?', options: APPROCHES.map((a) => ({ value: a.key, label: a.name, disabled: a.key === d.approche })), empty: '' } };
		case 'Spécialité':
			return {
				first: { label: 'Compétence', options: COMPETENCES.map(([value, label]) => ({ value, label: [label, specsOf(d.comp[value]).join(', ')].filter(Boolean).join(' : ') })), empty: '' },
				text: { label: 'Nom de la Spécialité', placeholder: 'Escalade, Runes…', required: true }
			};
		case 'Talent': {
			const own = [...d.vocations, ...d.guides.map((g) => g.vocation)].map((v) => v.name);
			const vocations = [...new Set([...own, d.titanide ? 'Général (Titanesque)' : ''])].filter(Boolean).sort(byText);
			const has = linkedTalents(d, lists).filter((t) => t.group === first).map((t) => t.nom);
			return {
				first: { label: 'Vocation', options: vocations.map((value) => ({ value })), empty: 'Choisis d’abord une Vocation dans l’onglet Chemins & Vocations.' },
				second: first ? { label: 'Talent', options: (lists.talents ?? []).filter((t) => t.vocation === first).map((t) => codexOption(t, { disabled: has.includes(str(t.nom)) })) } : undefined
			};
		}
		case 'Privilège': {
			const kinds = privilegeKinds(d);
			const old = kinds.flatMap((k) =>
				itemsOf(d, k).map((p, i) => {
					const level = p.niveau || 0;
					return { value: `${k}:${i}`, label: `${numbered(PRIVILEGES[k].one, i, p.nom)}, ${level < 5 ? `de ${level} à ${level + 1}` : 'au maximum'}`, disabled: level >= 5 };
				})
			);
			return {
				first: { label: 'Lequel ?', options: [...old, ...kinds.map((k) => ({ value: k, label: PRIVILEGES[k].fresh }))], empty: '' },
				text: first && !first.includes(':') ? { label: 'Son nom', placeholder: 'Facultatif', required: false } : undefined
			};
		}
		case 'Sphère': {
			const has = (d.sphereDons[first] ?? []).map((x) => x.nom);
			return {
				first: { label: 'Sphère', options: denizens(d, lists).map((value) => ({ value })), empty: '' },
				second: first ? { label: 'Don', options: (lists.dons ?? []).filter((x) => x.sphere === first).map((x) => codexOption(x, { disabled: has.includes(str(x.nom)) })) } : undefined
			};
		}
		case 'Débloquer Pouvoir Inné':
		case 'Débloquer Épicentre': {
			const names = [...new Set(sphereItems(d, lists).map((s) => s.name))].filter((name) => {
				const { powers, choice } = spherePowers(d, lists, name);
				return choice && ['inne', 'epicentre'].every((id) => powers.some((p) => p.id === id)) && !d.spheresDeuxPouvoirs.includes(name);
			});
			return { first: { label: 'Sphère', options: names.map((value) => ({ value })), empty: 'Aucune de tes Sphères n’a un second pouvoir à débloquer.' } };
		}
		case 'Transformation Draconique': {
			const mine = d.transformationsDraconiques.filter((t) => t.nom && !t.transformationDefinitiveCheck);
			return { first: { label: 'Laquelle ?', options: mine.map((t) => ({ value: t.nom })), empty: 'Aucune Transformation à rendre définitive : ajoute-la d’abord dans Pouvoirs.' } };
		}
		default:
			return { text: { label: nature === OTHER ? 'Quoi ?' : 'Précision', placeholder: nature === OTHER ? 'Ce que tu achètes' : 'Nom, facultatif', required: nature === OTHER } };
	}
}

export interface Picked {
	nature: string;
	first: string;
	second: string;
	text: string;
	pourquoi: string;
	cost: number;
}
/** Tout ce qu'il faut est choisi. */
export const complete = (f: Form, p: Picked) => (!f.first || !!p.first) && (!f.second || !!p.second) && (!f.text?.required || !!p.text.trim());

function acquire(d: Sheet, { nature, first, second, text }: Picked): { detail: string; effet?: Effect } {
	const nom = text.trim();
	switch (nature) {
		case 'Spécialité':
			return { detail: `${nom}, en ${COMPETENCES.find(([k]) => k === first)?.[1] ?? first}`, effet: put(d, { kind: 'spec', key: first, nom }) };
		case 'Talent':
			return { detail: `${second} (${first})`, effet: put(d, { kind: 'talent', vocation: first, nom: second }) };
		case 'Privilège': {
			const [kind, at] = first.split(':') as [PrivilegeKind, string?];
			if (at === undefined) return { detail: `${PRIVILEGES[kind].fresh}${nom && ` : ${nom}`}`, effet: newPrivilege(d, kind, nom) };
			const p = itemsOf(d, kind)[Number(at)];
			const effet = raisePrivilege(p, kind);
			return { detail: `${numbered(PRIVILEGES[kind].one, Number(at), p.nom)}, de ${p.niveau - 1} à ${p.niveau}`, effet };
		}
		case 'Sphère':
			return { detail: `${second} (${first})`, effet: put(d, { kind: 'don', sphere: first, nom: second }) };
		case 'Débloquer Pouvoir Inné':
		case 'Débloquer Épicentre':
			return { detail: first, effet: put(d, { kind: 'pouvoirs', sphere: first }) };
		case 'Transformation Draconique':
			return { detail: first, effet: put(d, { kind: 'transformation', nom: first }) };
		default:
			return { detail: nom };
	}
}
/** Achète, et rend le message à montrer. */
export function buy(d: Sheet, p: Picked): string {
	const pourquoi = p.pourquoi.trim();
	const kind = TRAIT[p.nature];
	if (kind) return raise(d, { kind, key: p.first }, p.cost, pourquoi);
	const nature = natureLabel(p.nature);
	if (p.nature === 'Approche Favorite') changeApproche(d, p.first, p.cost, pourquoi);
	else spend(d, { nature, ...acquire(d, p), cout: p.cost, ...(pourquoi && { pourquoi }) });
	return `${nature} : ${p.cost} XP dépensés, il en reste ${xpLeft(d)}.`;
}
/** Dit à quoi a servi de l'XP déjà dépensée : ni nouveau coût, ni changement sur la fiche. */
export function explain(d: Sheet, p: Picked) {
	const pourquoi = p.pourquoi.trim();
	spend(d, { nature: natureLabel(p.nature), detail: p.text.trim(), cout: p.cost, deja: true, ...(pourquoi && { pourquoi }) });
}
