import { NEW_PRIVILEGE, newId, sameContent, type Effect, type Privilege, type PrivilegeKind, type Sheet, type Skill } from './sheet.ts';

/** Ce que les achats posent sur la fiche : le poser, le retrouver, le reprendre. */

export const specsOf = (c: Skill): string[] => [c.spec, ...(Array.isArray(c.specs) ? c.specs : [])].map((s) => String(s ?? '').trim()).filter(Boolean);
function setSpecs(c: Skill, all: string[]) {
	c.spec = all[0] ?? '';
	c.specs = all.slice(1);
}

const itemsOf = (d: Sheet, sorte: PrivilegeKind) => (d[sorte] ?? []) as Privilege[];
type Bought = Extract<Effect, { kind: 'privilege' }>;
const find = (d: Sheet, e: Bought) => itemsOf(d, e.sorte).find((p) => p.id === e.id);
const isTransformation = (nom: string) => (t: { nom: string; transformationDefinitiveCheck: boolean }) => t.nom === nom && t.transformationDefinitiveCheck;

export function newPrivilege(d: Sheet, sorte: PrivilegeKind, nom: string): Effect {
	const id = newId('priv');
	itemsOf(d, sorte).push({ ...NEW_PRIVILEGE[sorte](), id, nom, niveau: 1 });
	return { kind: 'privilege', sorte, id, nom, neuf: true };
}
export function raisePrivilege(p: Privilege, sorte: PrivilegeKind): Effect {
	// Un Privilège d'avant les achats n'a pas d'identifiant.
	const id = (p.id = typeof p.id === 'string' && p.id ? p.id : newId('priv'));
	p.niveau = (p.niveau || 0) + 1;
	return { kind: 'privilege', sorte, id, nom: p.nom };
}
export function put(d: Sheet, e: Exclude<Effect, { kind: 'privilege' }>): Effect {
	if (e.kind === 'spec') setSpecs(d.comp[e.key], [...specsOf(d.comp[e.key]), e.nom]);
	else if (e.kind === 'talent') d.talentsAchetes.push({ vocation: e.vocation, nom: e.nom });
	else if (e.kind === 'transformation') {
		const t = d.transformationsDraconiques.find((x) => x.nom === e.nom && !x.transformationDefinitiveCheck);
		if (t) t.transformationDefinitiveCheck = true;
	} else if (e.kind === 'don') d.sphereDons[e.sphere] = [...(d.sphereDons[e.sphere] ?? []), { nom: e.nom }];
	else d.spheresDeuxPouvoirs.push(e.sphere);
	return e;
}

/** `later` : les achats faits ensuite. Intact, retouché par le joueur depuis, ou introuvable. */
export function stateOf(d: Sheet, e: Effect, later: Effect[]): 'intact' | 'retouche' | 'absent' {
	const there = (yes: boolean) => (yes ? 'intact' : 'absent');
	if (e.kind === 'spec') return there(!!d.comp[e.key] && specsOf(d.comp[e.key]).includes(e.nom));
	if (e.kind === 'talent') return there(d.talentsAchetes.some((t) => t.vocation === e.vocation && t.nom === e.nom));
	if (e.kind === 'transformation') return there(d.transformationsDraconiques.some(isTransformation(e.nom)));
	if (e.kind === 'don') return there(!!d.sphereDons[e.sphere]?.some((x) => x.nom === e.nom));
	if (e.kind === 'pouvoirs') return there(d.spheresDeuxPouvoirs.includes(e.sphere));
	const p = find(d, e);
	if (!p?.niveau) return there(!!p && !!e.neuf);
	if (!e.neuf || heir(e, later)) return 'intact';
	return sameContent(p, { ...NEW_PRIVILEGE[e.sorte](), id: e.id, nom: e.nom, niveau: 1 }) ? 'intact' : 'retouche';
}
/** L'achat suivant du même Privilège : si le premier est repris, c'est lui qui l'aura créé. */
const heir = (e: Bought, later: Effect[]) => later.find((x): x is Bought => x.kind === 'privilege' && x.id === e.id);

/** Reprend ce que l'achat avait posé ; ce qui est introuvable est laissé. */
export function take(d: Sheet, e: Effect, later: Effect[]) {
	const drop = <T>(list: T[], is: (x: T) => boolean) => {
		const i = list.findIndex(is);
		if (i >= 0) list.splice(i, 1);
	};
	if (e.kind === 'spec') {
		const c = d.comp[e.key];
		if (!c) return;
		const all = specsOf(c);
		drop(all, (s) => s === e.nom);
		setSpecs(c, all);
	} else if (e.kind === 'talent') drop(d.talentsAchetes, (t) => t.vocation === e.vocation && t.nom === e.nom);
	else if (e.kind === 'transformation') {
		const t = d.transformationsDraconiques.find(isTransformation(e.nom));
		if (t) t.transformationDefinitiveCheck = false;
	} else if (e.kind === 'don') drop(d.sphereDons[e.sphere] ?? [], (x) => x.nom === e.nom);
	else if (e.kind === 'pouvoirs') drop(d.spheresDeuxPouvoirs, (s) => s === e.sphere);
	else {
		const p = find(d, e);
		if (!p) return;
		const next = e.neuf ? heir(e, later) : undefined;
		if (e.neuf && !next) return drop(itemsOf(d, e.sorte), (x) => x.id === e.id);
		if (next) next.neuf = true;
		p.niveau = Math.max(0, (p.niveau || 0) - 1);
	}
}
