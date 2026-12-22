import type { ScionData } from '#lib/data/scion-data.ts';
import { countDons, sphereItems, str } from './powers.ts';
import { LEGEND_MAX, openTalentSlots } from './rules.ts';
import type { Sheet } from './sheet.ts';

/** Petites incohérences à signaler, sans jamais rien corriger ni bloquer. */
export interface Check {
	/** Change avec les nombres en cause : une alerte ignorée revient si la situation évolue. */
	key: string;
	text: string;
	/** Onglet où la régler. */
	section: string;
}

const some = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

export function checks(d: Sheet, lists: ScionData['lists']): Check[] {
	const out: Check[] = [];
	if (d.xpDepensee > d.xpTotale) out.push({ key: `xp-${d.xpDepensee}-${d.xpTotale}`, text: `${d.xpDepensee} XP dépensés pour ${d.xpTotale} gagnés.`, section: 'legende' });
	const max = LEGEND_MAX[d.rangTier] ?? 0;
	if (d.legendTotal > max) out.push({ key: `legende-${d.legendTotal}-${max}`, text: `Légende ${d.legendTotal}, alors que ton Rang s’arrête à ${max}.`, section: 'legende' });
	// Sans les listes du Codex, on ne sait ni quelles Sphères sont acquises, ni quels Talents sont Immortels.
	if (!lists.talents || !lists.spheres) return out;

	const dons = countDons(d, new Set(sphereItems(d, lists).map((i) => i.name))).total;
	const advised = Math.max(2, d.legendTotal);
	if (dons > advised) out.push({ key: `dons-${dons}-${advised}`, text: `${some(dons, 'Don')} pour ${advised} au plus avec ta Légende.`, section: 'sphere-dons' });

	for (const v of d.vocations) {
		if (!v.name) continue;
		const immortal = (nom: string) => !!lists.talents.find((t) => t.vocation === v.name && t.nom === nom && t.niveau === 'Immortel');
		const missing = openTalentSlots(v, immortal).filter((i) => !v.talents[i]).length;
		if (missing) out.push({ key: `talents-${v.name}-${missing}`, text: `${v.name} niveau ${v.level} : encore ${some(missing, 'Talent')} à choisir.`, section: 'chemins-vocations' });
	}

	const parents = [
		d.ichorDivin && lists.divinites?.find((x) => x.nom === d.diviniteNom),
		d.titanide && lists.titans?.find((x) => x.nom === d.titanNom),
		d.heritierDraconique && lists.dragons?.find((x) => x.nom === d.ancetreDraconique)
	].filter((x) => !!x);
	const first = d.vocations[0]?.name;
	const allowed = parents.flatMap((p) => (Array.isArray(p.vocations) ? p.vocations.map(str) : []));
	if (first && allowed.length && !allowed.some((v) => v === first || v.startsWith(`${first} (`)))
		out.push({ key: `parent-${first}`, text: `Ta première Vocation, ${first}, n’est pas l’une de celles de ton parent (${[...new Set(allowed)].join(', ')}).`, section: 'chemins-vocations' });
	return out;
}
