import { getContext, setContext } from 'svelte';
import type { Attachment } from 'svelte/attachments';
import type { AutoSaver } from './autosave.svelte.ts';
import { sameContent } from './fiche/sheet.ts';
import { toasts } from './ui/toasts.svelte.ts';
import { undo } from './undo.ts';

type Doc = Record<string, unknown>;
const copy = (editor: AutoSaver<object, object>) => $state.snapshot(editor.data) as Doc;
/** Revient sur ce qui a changé entre `before` et `after`, sans toucher au reste. */
function goBack(editor: AutoSaver<object, object>, before: Doc, after: Doc) {
	const data = editor.data as Doc;
	const now = copy(editor);
	const back = undo(before, after, now) as Doc;
	for (const k of Object.keys(back)) if (!sameContent(back[k], now[k])) data[k] = back[k];
}

/** Supprime, puis laisse 10 secondes pour revenir en arrière. `onkept` : la suppression est définitive. */
export function removing(editor: AutoSaver<object, object>, what: string, act: () => void, onkept?: () => void, said = 'Supprimé') {
	const before = copy(editor);
	act();
	const after = copy(editor);
	if (sameContent(before, after)) return onkept?.();
	toasts.offer({ text: `${said} : ${what}`, label: 'Annuler', run: () => goBack(editor, before, after), onend: onkept });
}

/** Points, cases et coches : ce qu'un doigt change sans le vouloir. */
const TOUCHED = '.dot, .tick, :is(.track, .boxes, .levels, .marks) > button, :is(.track .col, .squares) > button';
/** À attacher autour d'une page : une pastille ou une case touchée par erreur s'annule d'un geste. */
export function touching(editor: () => AutoSaver<object, object> | null | undefined): Attachment<HTMLElement> {
	return (node) => {
		function onclick(e: Event) {
			const button = (e.target as Element).closest<HTMLElement>(TOUCHED);
			const open = editor();
			if (!button || !open?.editable) return;
			const before = copy(open);
			// Le nom de la réserve ou du trait plutôt que celui de la case, lu avant qu'il ne change.
			const what = (button.closest('[role=group]') ?? button).getAttribute('aria-label')?.split(' : ')[0] ?? '';
			// Sur la fenêtre, donc après que la case a fait son travail.
			const done = () => {
				const after = copy(open);
				if (!sameContent(before, after)) toasts.offer({ text: `Modifié : ${what}`, label: 'Annuler', kind: 'touche', run: () => goBack(open, before, after) });
			};
			addEventListener('click', done, { once: true });
		}
		node.addEventListener('click', onclick, true);
		return () => node.removeEventListener('click', onclick, true);
	};
}

const KEY = Symbol('suppression');
/** `said` : ce que dit le message, « Supprimé » sinon. */
type Remover = (what: string, act: () => void, said?: string) => void;
/** À la racine d'une page : ses boutons ✕ proposent d'annuler. */
export const setRemover = (editor: () => AutoSaver<object, object> | null | undefined) =>
	setContext<Remover>(KEY, (what, act, said) => {
		const open = editor();
		if (open) removing(open, what, act, undefined, said);
		else act();
	});
export const getRemover = (): Remover => getContext<Remover | undefined>(KEY) ?? ((_, act) => act());
