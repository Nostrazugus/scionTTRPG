import { supabase } from './client.ts';
import { french, missing, type Refusal } from './failure.ts';
import { removeImages } from './images.ts';

export type Kind = 'recit' | 'intime' | 'lettre' | 'note';
/** `tous` : la table ; `mj` : l'auteur et le MJ ; `cache` : préparé par le MJ, pas encore révélé. */
export type Visibility = 'tous' | 'mj' | 'cache';
/** `prive` : un chemin de l'espace scion-images ; `upload` : ancien Journal ; `link` : adresse d'un autre site. */
export interface JournalImage {
	url: string;
	source: 'prive' | 'upload' | 'link';
}
export interface Comment {
	id: string;
	entry_id: string;
	author_id: string;
	body: string;
	parent_id: string | null;
	created_at: string;
	updated_at: string | null;
}
export interface ArticleValues {
	title: string;
	body: string;
	kind: Kind;
	session_number: number | null;
	session_date: string | null;
	signed_as: string | null;
	signed_character: string | null;
	visibility: Visibility;
	images: JournalImage[];
}
export interface Article extends ArticleValues {
	id: string;
	table_id: string;
	author_id: string;
	created_at: string;
	updated_at: string | null;
	comments: Comment[];
	reactions: { user_id: string; emoji: string }[];
}
/** Un brouillon garde aussi les mots du Codex que l'auteur a choisi de laisser en texte. */
export interface DraftContent extends ArticleValues {
	ignored: string[];
	/** Lieux révélés dont parle l'article. */
	places: string[];
	/** Lieux suggérés au MJ pendant l'écriture, à relier s'ils sont révélés. */
	suggested: string[];
}
export interface Draft {
	id: string;
	author_id: string;
	content: DraftContent;
	shared: boolean;
	mj_note: string | null;
	mj_note_at: string | null;
	updated_at: string;
}
export type RevealKind = 'pnj' | 'lieu' | 'quete';
export interface Reveal {
	id: string;
	kind: RevealKind;
	title: string;
	subtitle: string;
	body: string;
	image: string | null;
	/** Identifiant de l'élément dans le Registre. */
	source: string;
	everyone: boolean;
	revealed_at: string;
	/** Sa place sur la carte, si le MJ la montre. */
	lat: number | null;
	lng: number | null;
	/** Sa frontière, si le MJ la montre (voir ui/border.ts). */
	border: string | null;
	/** Articles qui en parlent, parmi ceux que je peux lire. */
	entries: { entry_id: string }[];
	/** Personnages dont le joueur le voit ; lisible par le MJ seul. */
	targets: { character_id: string }[];
}
/** Un lieu suggéré au MJ par un joueur. Eux seuls le voient. */
export interface Suggestion {
	id: string;
	author_id: string;
	name: string;
	words: string;
	lat: number | null;
	lng: number | null;
	/** La frontière que le joueur a tracée. */
	border: string | null;
	entry_id: string | null;
	status: 'attente' | 'revele' | 'refuse';
	created_at: string;
	/** Le lieu du Registre qu'il est devenu ; lisible par le MJ seul. */
	place: { source: string } | null;
}

/** Table, colonne ou lien inconnus : le script du Journal n'est pas passé. */
export class MissingScript extends Error {}
const failure = (e: Refusal) => (missing(e) ? new MissingScript('le script Supabase du Journal n’a pas encore été lancé') : new Error(french(e)));
function changed(res: { error: Refusal | null; data: unknown[] | null }, what: string) {
	if (res.error) throw failure(res.error);
	if (!res.data?.length) throw new Error(`la base a refusé ${what}`);
}

export async function listArticles(tableId: string): Promise<Article[]> {
	const { data, error } = await supabase
		.from('journal_entries')
		.select('*, comments:journal_comments(*), reactions:journal_reactions(user_id, emoji)')
		.eq('table_id', tableId)
		.order('created_at', { ascending: false })
		.order('created_at', { referencedTable: 'comments', ascending: true });
	if (error) throw failure(error);
	return ((data ?? []) as Article[]).map((a) => ({ ...a, title: a.title ?? '', body: a.body ?? '', images: a.images ?? [] }));
}
export async function addArticle(tableId: string, authorId: string, values: ArticleValues): Promise<string> {
	const { data, error } = await supabase.from('journal_entries').insert({ table_id: tableId, author_id: authorId, ...values }).select('id').single();
	if (error) throw failure(error);
	return data.id as string;
}
export async function updateArticle(id: string, values: ArticleValues) {
	changed(await supabase.from('journal_entries').update({ ...values, updated_at: new Date().toISOString() }).eq('id', id).select('id'), 'la modification');
}
/** La base date l'article du moment où il devient visible. */
export async function revealArticle(id: string) {
	changed(await supabase.from('journal_entries').update({ visibility: 'tous' }).eq('id', id).select('id'), 'la révélation');
}
export async function deleteArticle(id: string) {
	changed(await supabase.from('journal_entries').delete().eq('id', id).select('id'), 'la suppression');
}
/** Images envoyées par l'ancien Journal, dans son espace public. Au mieux : un fichier en trop n'est montré nulle part. */
export async function removeOldImages(images: JournalImage[]) {
	const paths = images.filter((i) => i.source === 'upload').flatMap((i) => i.url.split('/journal-images/')[1] ?? []);
	if (paths.length) await supabase.storage.from('journal-images').remove(paths.map(decodeURIComponent)).catch(() => {});
}

export async function pinArticle(tableId: string, id: string | null) {
	changed(await supabase.from('tables').update({ pinned_entry: id }).eq('id', tableId).select('id'), 'l’épingle');
}
export async function getPinned(tableId: string): Promise<string | null> {
	const { data, error } = await supabase.from('tables').select('pinned_entry').eq('id', tableId).maybeSingle();
	if (error) throw failure(error);
	return (data?.pinned_entry as string | null) ?? null;
}

export async function addComment(entryId: string, authorId: string, body: string, parent: string | null) {
	const { error } = await supabase.from('journal_comments').insert({ entry_id: entryId, author_id: authorId, body, parent_id: parent });
	if (error) throw failure(error);
}
export async function editComment(id: string, body: string) {
	changed(await supabase.from('journal_comments').update({ body }).eq('id', id).select('id'), 'la modification');
}
export async function deleteComment(id: string) {
	changed(await supabase.from('journal_comments').delete().eq('id', id).select('id'), 'la suppression');
}

export async function react(entryId: string, userId: string, emoji: string, on: boolean) {
	const table = supabase.from('journal_reactions');
	const { error } = await (on ? table.insert({ entry_id: entryId, emoji }) : table.delete().eq('entry_id', entryId).eq('user_id', userId).eq('emoji', emoji));
	// Déjà posée depuis un autre appareil.
	if (error && error.code !== '23505') throw failure(error);
}

const DRAFT_COLS = 'id, author_id, content, shared, mj_note, mj_note_at, updated_at';
/** Les miens, et pour le MJ ceux qu'on lui a demandé de relire. */
export async function listDrafts(tableId: string): Promise<Draft[]> {
	const { data, error } = await supabase.from('journal_drafts').select(DRAFT_COLS).eq('table_id', tableId).order('updated_at', { ascending: false });
	if (error) throw failure(error);
	return (data ?? []) as Draft[];
}
export async function addDraft(tableId: string, content: DraftContent): Promise<string> {
	const { data, error } = await supabase.from('journal_drafts').insert({ table_id: tableId, content }).select('id').single();
	if (error) throw failure(error);
	return data.id as string;
}
export async function updateDraft(id: string, patch: { content?: DraftContent; shared?: boolean }) {
	changed(await supabase.from('journal_drafts').update(patch).eq('id', id).select('id'), 'l’enregistrement du brouillon');
}
export async function deleteDraft(id: string) {
	changed(await supabase.from('journal_drafts').delete().eq('id', id).select('id'), 'la suppression du brouillon');
}
export async function replyDraft(id: string, note: string) {
	const { error } = await supabase.rpc('scion_draft_reply', { draft: id, note });
	if (error) throw failure(error);
}

/** Sans son script (2026-12-29-frontieres.sql), le Journal continue sans frontières. */
let borderless = false;
export const BORDER_SCRIPT = 'le script Supabase « 2026-12-29-frontieres.sql » n’a pas encore été lancé';
export const canShowBorders = () => !borderless;
type Read = PromiseLike<{ data: unknown; error: Refusal | null }>;
async function withBorders<T extends { border: string | null }>(read: (border: string) => Read): Promise<T[]> {
	let { data, error } = await read(', border');
	borderless = !!error && missing(error) && /border/.test(error.message);
	if (borderless) ({ data, error } = await read(''));
	if (error) throw failure(error);
	return ((data ?? []) as T[]).map((x) => ({ ...x, border: x.border ?? null }));
}
export const listReveals = (tableId: string) =>
	withBorders<Reveal>((border) =>
		supabase
			.from('journal_reveals')
			.select(`id, kind, source, title, subtitle, body, image, everyone, revealed_at, lat, lng${border}, entries:journal_entry_places(entry_id), targets:journal_reveal_targets(character_id)`)
			.eq('table_id', tableId)
			.order('revealed_at', { ascending: false })
	);
export interface RevealValues extends Pick<Reveal, 'kind' | 'source' | 'title' | 'subtitle' | 'body' | 'image' | 'lat' | 'lng' | 'border'> {
	/** Aucun : toute la table. */
	characters: string[];
}
/** Révèle, ou met à jour ce qui l'était déjà. */
export async function reveal(tableId: string, v: RevealValues) {
	const { error } = await supabase.rpc('scion_reveal', { tid: tableId, what: v.kind, src: v.source, name: v.title, role: v.subtitle, words: v.body, picture: v.image, chars: v.characters, at_lat: v.lat, at_lng: v.lng, ...(!borderless && { at_border: v.border }) });
	if (error) throw failure(error);
}
/** Le retire du Journal, avec sa copie de l'image. */
export async function unreveal(r: Reveal) {
	changed(await supabase.from('journal_reveals').delete().eq('id', r.id).select('id'), 'le retrait');
	if (r.image) await removeImages([r.image]);
}

/** Relie et délie des lieux d'un article. Ceux que je ne connais pas ne sont jamais touchés. */
export async function linkPlaces(entryId: string, add: string[], drop: string[]) {
	const table = () => supabase.from('journal_entry_places');
	if (drop.length) {
		const { error } = await table().delete().eq('entry_id', entryId).in('reveal_id', drop);
		if (error) throw failure(error);
	}
	for (const reveal_id of add) {
		const { error } = await table().insert({ entry_id: entryId, reveal_id });
		// Déjà relié depuis un autre appareil, ou par le MJ.
		if (error && error.code !== '23505') throw failure(error);
	}
}

export const listSuggestions = (tableId: string) =>
	withBorders<Suggestion>((border) =>
		supabase
			.from('journal_suggestions')
			.select(`id, author_id, name, words, lat, lng${border}, entry_id, status, created_at, place:journal_suggestion_places(source)`)
			.eq('table_id', tableId)
			.order('created_at', { ascending: false })
	);
export async function suggestPlace(tableId: string, { border, ...v }: Pick<Suggestion, 'name' | 'words' | 'lat' | 'lng' | 'border'>): Promise<string> {
	const { data, error } = await supabase.from('journal_suggestions').insert({ table_id: tableId, ...v, ...(border && { border }) }).select('id').single();
	if (error) throw failure(error);
	return data.id as string;
}
export async function dropSuggestion(id: string) {
	changed(await supabase.from('journal_suggestions').delete().eq('id', id).select('id'), 'le retrait');
}
async function call(name: string, args: Record<string, string>) {
	const { error } = await supabase.rpc(name, args);
	if (error) throw failure(error);
}
/** L'article publié parle du lieu suggéré. */
export const suggestionEntry = (id: string, entry: string) => call('scion_suggestion_entry', { sid: id, entry });
/** Le MJ en a fait ce lieu de son Registre. */
export const takeSuggestion = (id: string, source: string) => call('scion_suggestion_take', { sid: id, src: source });
export const refuseSuggestion = (id: string) => call('scion_suggestion_refuse', { sid: id });
/** Prévient le MJ à chaque suggestion envoyée, rattachée à son article ou retirée, et à chaque (re)connexion. */
export function watchSuggestions(tableId: string, onchange: () => void): () => void {
	const channel = supabase
		.channel(`suggestions-journal:${tableId}:${crypto.randomUUID()}`)
		.on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'journal_suggestions', filter: `table_id=eq.${tableId}` }, onchange)
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'journal_suggestions', filter: `table_id=eq.${tableId}` }, onchange)
		.on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'journal_suggestions' }, onchange)
		.subscribe((status) => status === 'SUBSCRIBED' && onchange());
	return () => void supabase.removeChannel(channel);
}

/** Prévient à chaque changement lisible, et à chaque (re)connexion. */
export function watchJournal(tableId: string, onchange: () => void): () => void {
	const filter = `table_id=eq.${tableId}`;
	let channel = supabase.channel(`journal:${tableId}:${crypto.randomUUID()}`);
	for (const table of ['journal_entries', 'journal_drafts', 'journal_reveals', 'journal_suggestions']) {
		channel = channel
			.on('postgres_changes', { event: 'INSERT', schema: 'public', table, filter }, onchange)
			.on('postgres_changes', { event: 'UPDATE', schema: 'public', table, filter }, onchange)
			// Une suppression n'annonce que l'identifiant, et ne peut pas être filtrée.
			.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, onchange);
	}
	for (const table of ['journal_comments', 'journal_reactions', 'journal_entry_places']) channel = channel.on('postgres_changes', { event: '*', schema: 'public', table }, onchange);
	channel
		.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'tables', filter: `id=eq.${tableId}` }, onchange)
		.subscribe((status) => status === 'SUBSCRIBED' && onchange());
	return () => void supabase.removeChannel(channel);
}

/* ---------- Dernière visite, gardée dans ce navigateur et partagée avec l'ancien Journal ---------- */
const visitKey = (tableId: string) => `scionJournal:lastVisit:${tableId}`;
export function lastVisit(tableId: string): number | null {
	try {
		const ms = Date.parse(localStorage.getItem(visitKey(tableId)) ?? '');
		return Number.isNaN(ms) ? null : ms;
	} catch {
		return null;
	}
}
export function markVisit(tableId: string) {
	try {
		localStorage.setItem(visitKey(tableId), new Date().toISOString());
	} catch {
		// Navigation privée : tout paraîtra lu.
	}
}
/** Articles, commentaires et révélations des autres depuis la dernière visite. */
export async function countNews(tableId: string, userId: string, isMj: boolean): Promise<number> {
	const since = lastVisit(tableId);
	if (since === null) return 0;
	const from = new Date(since).toISOString();
	const [a, c, r] = await Promise.all([
		supabase.from('journal_entries').select('id', { count: 'exact', head: true }).eq('table_id', tableId).neq('author_id', userId).gt('created_at', from),
		supabase.from('journal_comments').select('id, journal_entries!inner(table_id)', { count: 'exact', head: true }).eq('journal_entries.table_id', tableId).neq('author_id', userId).gt('created_at', from),
		isMj ? { count: 0 } : supabase.from('journal_reveals').select('id', { count: 'exact', head: true }).eq('table_id', tableId).gt('revealed_at', from)
	]);
	return (a.count ?? 0) + (c.count ?? 0) + (r.count ?? 0);
}
