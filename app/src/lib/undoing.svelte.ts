import { getContext, setContext } from 'svelte';
import type { AutoSaver } from './autosave.svelte.ts';
import { sameContent } from './fiche/sheet.ts';
import { toasts } from './ui/toasts.svelte.ts';
import { undo } from './undo.ts';

/** Supprime, puis laisse 10 secondes pour revenir en arrière. `onkept` : la suppression est définitive. */
export function removing(editor: AutoSaver<object, object>, what: string, act: () => void, onkept?: () => void) {
	const before = $state.snapshot(editor.data) as Record<string, unknown>;
	act();
	const after = $state.snapshot(editor.data) as Record<string, unknown>;
	if (sameContent(before, after)) return onkept?.();
	toasts.offer({
		text: `Supprimé : ${what}`,
		label: 'Annuler',
		run() {
			const data = editor.data as Record<string, unknown>;
			const now = $state.snapshot(data) as Record<string, unknown>;
			const back = undo(before, after, now) as Record<string, unknown>;
			for (const k of Object.keys(back)) if (!sameContent(back[k], now[k])) data[k] = back[k];
		},
		onend: onkept
	});
}

const KEY = Symbol('suppression');
type Remover = (what: string, act: () => void) => void;
/** À la racine d'une page : ses boutons ✕ proposent d'annuler. */
export const setRemover = (editor: () => AutoSaver<object, object> | null | undefined) =>
	setContext<Remover>(KEY, (what, act) => {
		const open = editor();
		if (open) removing(open, what, act);
		else act();
	});
export const getRemover = (): Remover => getContext<Remover | undefined>(KEY) ?? ((_, act) => act());
