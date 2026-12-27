import { SvelteMap } from 'svelte/reactivity';

/**
 * Codes de table changés pendant la visite : une page ouverte avec l'ancien code le garde comme repère,
 * au lieu de se recharger, et ses liens portent le nouveau.
 */
const known = new Map<string, string>();
/** Chaque code vu pour une table, et le premier d'entre eux. */
const first = new SvelteMap<string, string>();
const latest = new SvelteMap<string, string>();

/** Une table vient d'être lue, ou annoncée par la base. */
export function sawTable(t: { id?: string; code?: string } | null | undefined) {
	if (!t?.id || !t.code) return;
	const start = known.get(t.id);
	if (start === undefined) return void known.set(t.id, t.code);
	if (latestCode(start) === t.code) return;
	first.set(t.code, start);
	latest.set(start, t.code);
}
/** Le même tout au long de la visite, même si le code change. */
export const stableCode = (code: string) => first.get(code) ?? code;
export const latestCode = (code: string) => latest.get(stableCode(code)) ?? code;

/** L'adresse prend le nouveau code : la page, elle, ne change pas. */
export const renaming = { now: false };
