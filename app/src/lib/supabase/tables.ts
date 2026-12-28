import { readMapStyle, type MapStyle } from '#lib/ui/mapStyle.ts';
import { supabase } from './client.ts';
import { failure, type Refusal } from './failure.ts';
import { keepOnly } from './images.ts';
import { lastVisit } from './journal.ts';
import type { CharacterRow } from '#lib/fiche/types.ts';
import { sawTable } from '#lib/table/codes.svelte.ts';
import type { Mark } from '#lib/table/people.ts';

export interface TableRow {
	id: string;
	code: string;
	name: string;
	created_by: string;
	archived?: boolean;
	pinned_message?: string | null;
	momentum?: number;
	collateraux?: number;
}

const TABLE_COLS = 'id, code, name, created_by, archived, pinned_message, momentum, collateraux';

/** Tables que j'ai rejointes (ou créées). */
export async function listMyTables(userId: string): Promise<TableRow[]> {
	const { data, error } = await supabase
		.from('table_members')
		.select(`table_id, tables(${TABLE_COLS})`)
		.eq('user_id', userId);
	if (error) throw failure(error);
	const tables = ((data ?? []) as unknown as { tables: TableRow | null }[]).map((r) => r.tables).filter((t): t is TableRow => !!t);
	tables.forEach(sawTable);
	return tables
		// Les tables archivées passent en bas.
		.sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.name.localeCompare(b.name, 'fr'));
}

async function getTableBy(column: 'code' | 'id', value: string): Promise<TableRow | null> {
	const { data, error } = await supabase.from('tables').select(TABLE_COLS).eq(column, value).maybeSingle();
	if (error) throw failure(error);
	sawTable(data as TableRow | null);
	return (data as TableRow | null) ?? null;
}
export const getTableByCode = (code: string) => getTableBy('code', code);
export const getTable = (id: string) => getTableBy('id', id);

/** La table d'où vient la fiche (son code est dans l'adresse), sinon la première table en cours du personnage. */
export async function getCharacterTable(characterId: string, code: string | null): Promise<TableRow | null> {
	const { data, error } = await supabase.from('character_tables').select(`tables(${TABLE_COLS})`).eq('character_id', characterId);
	if (error) throw failure(error);
	const tables = ((data ?? []) as unknown as { tables: TableRow | null }[]).map((r) => r.tables).filter((t): t is TableRow => !!t);
	tables.forEach(sawTable);
	return (
		tables.find((t) => t.code === code) ??
		tables.filter((t) => !t.archived).sort((a, b) => a.name.localeCompare(b.name, 'fr'))[0] ??
		null
	);
}

/** Rejoindre une table par son code. Déjà membre : rien ne change, son pseudo à cette table reste. */
export async function joinTable(code: string, userId: string, displayName: string): Promise<TableRow> {
	const table = await getTableByCode(code.trim().toLowerCase());
	if (!table) throw new Error("Aucune table avec ce code. Vérifie l'orthographe.");
	const { error } = await supabase
		.from('table_members')
		.upsert({ table_id: table.id, user_id: userId, display_name: displayName }, { onConflict: 'table_id,user_id', ignoreDuplicates: true });
	if (error) throw failure(error);
	return table;
}

/** Créer une table (tu en deviens le MJ) et la rejoindre. */
export async function createTable(name: string, code: string, userId: string, displayName: string): Promise<TableRow> {
	const cleanCode = code.trim().toLowerCase().replace(/\s+/g, '-');
	const { data, error } = await supabase
		.from('tables')
		.insert({ code: cleanCode, name: name.trim(), created_by: userId })
		.select()
		.single();
	if (error) throw error.message.includes('duplicate') ? new Error('Ce code est déjà pris, choisis-en un autre.') : failure(error);
	const table = data as TableRow;
	const res = await supabase.from('table_members').insert({ table_id: table.id, user_id: userId, display_name: displayName });
	if (res.error) throw failure(res.error);
	return table;
}

export interface Member {
	user_id: string;
	display_name: string;
}

export async function listMembers(tableId: string): Promise<Member[]> {
	const { data, error } = await supabase.from('table_members').select('user_id, display_name').eq('table_id', tableId);
	if (error) throw failure(error);
	return ((data ?? []) as { user_id: string; display_name: string | null }[]).map((m) => ({
		user_id: m.user_id,
		display_name: m.display_name || 'Joueur'
	}));
}

/** Nombre de joueurs de chaque table, MJ non compris. */
export async function countPlayers(tables: TableRow[]): Promise<Record<string, number>> {
	const { data, error } = await supabase.from('table_members').select('table_id, user_id').in('table_id', tables.map((t) => t.id));
	if (error) throw failure(error);
	const rows = (data ?? []) as { table_id: string; user_id: string }[];
	return Object.fromEntries(tables.map((t) => [t.id, rows.filter((r) => r.table_id === t.id && r.user_id !== t.created_by).length]));
}

/** Un personnage tel qu'il apparaît à une table : visible ou masqué à cette table-là. */
export interface TableCharacter extends CharacterRow {
	/** Visible à cette table (réglé table par table). */
	linkVisible: boolean;
	/** Tables (ids) auxquelles ce personnage est relié, quand je peux les voir. */
	tableIds: string[];
}

/**
 * Personnages de la table que je peux voir : les miens, ceux rendus visibles par les autres,
 * et pour le MJ tous, même masqués. Un personnage peut être relié à plusieurs tables.
 * `only` : seulement ceux-là.
 */
export async function listTableCharacters(tableId: string, only?: string[]): Promise<TableCharacter[]> {
	const all = supabase.from('character_tables').select('visible, characters(*, character_tables(table_id))').eq('table_id', tableId);
	const { data, error } = await (only ? all.in('character_id', only) : all);
	if (error) throw failure(error);
	type Raw = { visible: boolean; characters: (CharacterRow & { character_tables: { table_id: string }[] | null }) | null };
	return ((data ?? []) as unknown as Raw[])
		.filter((r) => !!r.characters)
		.map(({ visible, characters }) => {
			const { character_tables, ...c } = characters!;
			return { ...c, linkVisible: visible, tableIds: (character_tables ?? []).map((l) => l.table_id) };
		})
		.sort((a, b) => a.created_at.localeCompare(b.created_at));
}

/** Les mêmes en bref, relus souvent pour voir ce qui a changé. */
export async function characterMarks(tableId: string): Promise<Mark[]> {
	const { data, error } = await supabase.from('character_tables').select('visible, characters(id, owner_id, updated_at, status)').eq('table_id', tableId);
	if (error) throw failure(error);
	return ((data ?? []) as unknown as { visible: boolean; characters: Omit<Mark, 'visible'> | null }[]).flatMap(({ visible, characters }) => (characters ? { ...characters, visible } : []));
}

/** Échec si la base n'a modifié aucune ligne (droits insuffisants, ligne déjà supprimée…). */
function ensureChanged(res: { error: Refusal | null; data: unknown[] | null }, what: string) {
	if (res.error) throw failure(res.error);
	if (!res.data || res.data.length === 0) throw new Error(`la base a refusé ${what}`);
}

/** Nouveau personnage, visible par défaut (choix d'Hugues). `player` : son pseudo à la table, déjà écrit sur la fiche. */
export const createCharacter = (tableId: string, ownerId: string, name: string, player: string) =>
	insertCharacter({ table_id: tableId, owner_id: ownerId, name: name.trim() || 'Nouveau Scion', visible: true, data: { joueur: player } });

/** Fiche complète d'un PNJ : au MJ, et masquée. */
export const createNpcSheet = (tableId: string, ownerId: string, name: string, pantheon: string) =>
	insertCharacter({ table_id: tableId, owner_id: ownerId, name, visible: false, status: 'pnj', data: { personnage: name, ...(pantheon && { pantheon }) } });

async function insertCharacter(row: Pick<CharacterRow, 'owner_id' | 'name' | 'data' | 'status'> & { table_id: string; visible: boolean }): Promise<CharacterRow> {
	const { data, error } = await supabase
		.from('characters')
		.insert(row)
		.select()
		.single();
	if (error) throw failure(error);
	const link = await supabase.from('character_tables').upsert({ character_id: data.id, table_id: row.table_id, visible: row.visible });
	if (link.error) throw failure(link.error);
	return data as CharacterRow;
}

/**
 * Visible ou masqué à cette table. Si c'est sa table d'origine, l'ancien site est tenu à jour aussi.
 */
export async function setCharacterVisible(row: CharacterRow, tableId: string, visible: boolean) {
	ensureChanged(
		await supabase.from('character_tables').update({ visible }).eq('character_id', row.id).eq('table_id', tableId).select('table_id'),
		'la modification'
	);
	if (row.table_id === tableId) {
		const old = await supabase.from('characters').update({ visible }).eq('id', row.id);
		if (old.error) throw failure(old.error);
	}
}

export type CharacterStatus = 'actif' | 'retrait' | 'mort' | 'pnj';
export const STATUS_LABELS: Record<CharacterStatus, string> = {
	actif: 'Actif',
	retrait: 'En retrait',
	mort: 'Mort',
	pnj: 'PNJ confié'
};

export async function setCharacterStatus(id: string, status: CharacterStatus) {
	ensureChanged(await supabase.from('characters').update({ status }).eq('id', id).select('id'), 'le changement de statut');
}

/** Relier un de mes personnages à une autre de mes tables (même fiche, partagée). */
export async function linkCharacter(id: string, tableId: string) {
	const res = await supabase.from('character_tables').upsert({ character_id: id, table_id: tableId, visible: true }).select('table_id');
	ensureChanged(res, 'le partage');
}

/** Retirer le personnage d'une table où il était partagé (pas de sa table d'origine). */
export async function unlinkCharacter(id: string, tableId: string) {
	ensureChanged(
		await supabase.from('character_tables').delete().eq('character_id', id).eq('table_id', tableId).select('table_id'),
		'le retrait de la table'
	);
}

export async function deleteCharacter(id: string) {
	// D'abord : la base ne laisse toucher au portrait que tant que la fiche existe.
	await keepOnly(id);
	ensureChanged(await supabase.from('characters').delete().eq('id', id).select('id'), 'la suppression');
}

/** Le MJ confie un de ses personnages à un membre de la table. Aux tables où ce joueur n'est pas, il lui en reste une copie. */
export async function giveCharacter(id: string, tableId: string, userId: string) {
	const { error } = await supabase.rpc('scion_give_character', { cid: id, tid: tableId, heir: userId });
	if (error) throw failure(error);
}

/** Quitter la table. La base donne mes personnages au MJ, ou une copie de ceux que je joue encore ailleurs. */
export async function leaveTable(tableId: string, userId: string) {
	ensureChanged(
		await supabase.from('table_members').delete().eq('table_id', tableId).eq('user_id', userId).select('table_id'),
		'le départ de la table'
	);
}

export async function renameTable(tableId: string, name: string) {
	ensureChanged(await supabase.from('tables').update({ name: name.trim() }).eq('id', tableId).select('id'), 'le changement de nom');
}

/** Nouveau code d'invitation : l'ancien cesse de marcher. */
export async function changeTableCode(tableId: string, code: string): Promise<string> {
	const clean = code.trim().toLowerCase().replace(/\s+/g, '-');
	const res = await supabase.from('tables').update({ code: clean }).eq('id', tableId).select('id');
	if (res.error?.message.includes('duplicate')) throw new Error('Ce code est déjà pris, choisis-en un autre.');
	ensureChanged(res, 'le changement de code');
	sawTable({ id: tableId, code: clean });
	return clean;
}

/** Réglages du MJ : archiver, message épinglé, Momentum, Dés Collatéraux. */
export async function updateTable(tableId: string, patch: Partial<Pick<TableRow, 'archived' | 'pinned_message' | 'momentum' | 'collateraux'>>) {
	ensureChanged(await supabase.from('tables').update(patch).eq('id', tableId).select('id'), 'la modification de la table');
}

/** Style de la carte des lieux. Sans son script (2026-12-28-style-carte.sql), ou s'il ne se lit pas : la carte actuelle. */
export async function getMapStyle(tableId: string): Promise<MapStyle> {
	const { data } = await supabase.from('tables').select('map_style').eq('id', tableId).maybeSingle();
	return readMapStyle(data?.map_style);
}
export async function saveMapStyle(tableId: string, style: MapStyle) {
	const res = await supabase.from('tables').update({ map_style: style }).eq('id', tableId).select('id');
	if (res.error && /map_style/.test(res.error.message)) throw new Error('le script Supabase « 2026-12-28-style-carte.sql » n’a pas encore été lancé');
	ensureChanged(res, 'le style de la carte');
}

/** Le MJ retire un joueur. Comme à un départ, la base lui donne ses personnages. */
export async function removeMember(tableId: string, userId: string) {
	ensureChanged(
		await supabase.from('table_members').delete().eq('table_id', tableId).eq('user_id', userId).select('table_id'),
		'le retrait du joueur'
	);
}

/** Passer le rôle de MJ à un autre membre de la table. */
export async function transferMj(tableId: string, userId: string) {
	ensureChanged(await supabase.from('tables').update({ created_by: userId }).eq('id', tableId).select('id'), 'le passage du rôle de MJ');
}

/* ---------- Quête de groupe ---------- */

export interface QuestStep {
	id: string;
	table_id: string;
	body: string;
	validated: boolean;
	position: number;
}

export interface Quest {
	body: string;
	/** Date et auteur du dernier enregistrement ; vides tant que personne n'a écrit. */
	updated_at: string | null;
	updated_by: string | null;
}
export const NO_QUEST: Quest = { body: '', updated_at: null, updated_by: null };
const QUEST_COLS = 'body, updated_at, updated_by';

async function readQuest(tableId: string): Promise<Quest> {
	const { data, error } = await supabase.from('table_quests').select(QUEST_COLS).eq('table_id', tableId).maybeSingle();
	if (error) throw failure(error);
	return (data as Quest | null) ?? NO_QUEST;
}

export async function getQuest(tableId: string): Promise<{ quest: Quest; steps: QuestStep[] }> {
	const [quest, s] = await Promise.all([
		readQuest(tableId),
		supabase.from('quest_steps').select('*').eq('table_id', tableId).order('position').order('created_at')
	]);
	if (s.error) throw failure(s.error);
	return { quest, steps: (s.data ?? []) as QuestStep[] };
}

/** Enregistre le texte, sauf si quelqu'un l'a changé depuis la version `known` : rend alors le sien, sans l'écraser. */
export async function saveQuest(tableId: string, userId: string, body: string, known: string | null): Promise<{ saved: boolean; quest: Quest }> {
	const row = { body, updated_by: userId, updated_at: new Date().toISOString() };
	const from = supabase.from('table_quests');
	const { data, error } = known
		? await from.update(row).eq('table_id', tableId).eq('updated_at', known).select(QUEST_COLS).maybeSingle()
		: await from.insert({ table_id: tableId, ...row }).select(QUEST_COLS).single();
	if (data) return { saved: true, quest: data as Quest };
	// Ligne déjà là : un premier texte est arrivé entre-temps.
	if (error && error.code !== '23505') throw failure(error);
	const quest = await readQuest(tableId);
	if (!quest.updated_at || quest.updated_at === known) throw new Error('la base a refusé la quête');
	return { saved: false, quest };
}

export async function addQuestStep(tableId: string, body: string, position: number): Promise<QuestStep> {
	const { data, error } = await supabase.from('quest_steps').insert({ table_id: tableId, body: body.trim(), position }).select().single();
	if (error) throw failure(error);
	return data as QuestStep;
}

export async function setQuestStepValidated(id: string, validated: boolean) {
	ensureChanged(await supabase.from('quest_steps').update({ validated }).eq('id', id).select('id'), 'la validation');
}

export async function rewriteQuestStep(id: string, body: string) {
	ensureChanged(await supabase.from('quest_steps').update({ body: body.trim() }).eq('id', id).select('id'), 'la modification');
}

/** Range les étapes dans cet ordre ; seules celles qui bougent sont écrites. Rend la liste avec ses nouvelles places. */
export async function orderQuestSteps(steps: QuestStep[]): Promise<QuestStep[]> {
	const placed = steps.map((s, position) => ({ ...s, position }));
	const moved = placed.filter((s, i) => s.position !== steps[i].position);
	await Promise.all(moved.map(async (s) => ensureChanged(await supabase.from('quest_steps').update({ position: s.position }).eq('id', s.id).select('id'), 'le nouvel ordre')));
	return placed;
}

export async function deleteQuestStep(id: string) {
	ensureChanged(await supabase.from('quest_steps').delete().eq('id', id).select('id'), 'la suppression');
}
/** Remet une étape supprimée, telle qu'elle était. */
export async function restoreQuestStep(step: QuestStep) {
	ensureChanged(await supabase.from('quest_steps').insert(step).select('id'), 'de remettre l’étape');
}

/** Une quête du registre, telle que la Table la montre. */
export interface ShownQuest {
	body: string;
	steps: { body: string; validated: boolean }[];
}
/**
 * Fait dire `want` au bloc de la Table, qui disait `now`. Le texte passe en dernier : c'est lui que les joueurs suivent,
 * et une étape cachée de nouveau ne leur est pas annoncée. Comme `saveQuest`, n'écrase pas un texte arrivé entre-temps.
 */
export async function showQuest(tableId: string, userId: string, want: ShownQuest, now: { quest: Quest; steps: QuestStep[] }): Promise<{ saved: boolean; quest: Quest }> {
	const rows = want.steps.map((s, position) => ({ id: now.steps[position]?.id ?? crypto.randomUUID(), table_id: tableId, ...s, position }));
	const changed = rows.filter((r, i) => (['body', 'validated', 'position'] as const).some((k) => r[k] !== now.steps[i]?.[k]));
	const extra = now.steps.slice(rows.length).map((s) => s.id);
	if (!changed.length && !extra.length && want.body === now.quest.body) return { saved: true, quest: now.quest };
	const from = supabase.from('quest_steps');
	if (changed.length) ensureChanged(await from.upsert(changed).select('id'), 'les étapes de la quête');
	if (extra.length) ensureChanged(await from.delete().in('id', extra).select('id'), 'les étapes de la quête');
	return saveQuest(tableId, userId, want.body, now.quest.updated_at);
}
/** La quête du registre que la Table montre, s'il y en a une. La base ne la donne qu'au MJ. */
export async function shownQuestId(tableId: string): Promise<string> {
	const { data, error } = await supabase.from('registres_mj').select('id:data->meta->v2->groupe->>quete').eq('table_id', tableId).maybeSingle();
	if (error) throw failure(error);
	return (data as { id: string | null } | null)?.id ?? '';
}

/** Pseudo propre à cette table. */
export async function setTablePseudo(tableId: string, userId: string, name: string) {
	ensureChanged(
		await supabase.from('table_members').update({ display_name: name.trim() }).eq('table_id', tableId).eq('user_id', userId).select('table_id'),
		'le changement de pseudo'
	);
}

export interface JournalPreview {
	id: string;
	title: string | null;
	author_id: string;
	signed_as: string | null;
	session_number: number | null;
	created_at: string;
	isNew: boolean;
	newComments: number;
}

/**
 * Les 3 derniers articles du Journal, avec les mêmes mentions « Nouveau » que le Journal :
 * depuis la dernière visite du Journal enregistrée dans ce navigateur.
 */
export async function latestJournal(tableId: string, userId: string): Promise<JournalPreview[]> {
	const { data, error } = await supabase
		.from('journal_entries')
		.select('*, journal_comments(author_id, created_at)')
		.eq('table_id', tableId)
		// Les textes que le MJ prépare ne sont pas encore des articles.
		.neq('visibility', 'cache')
		.order('created_at', { ascending: false })
		.limit(3);
	if (error) throw failure(error);
	const since = lastVisit(tableId);
	const after = (iso: string) => since !== null && new Date(iso).getTime() > since;
	type Raw = Omit<JournalPreview, 'isNew' | 'newComments'> & { journal_comments: { author_id: string; created_at: string }[] | null };
	return ((data ?? []) as Raw[]).map(({ journal_comments, ...e }) => ({
		...e,
		isNew: e.author_id !== userId && after(e.created_at),
		newComments: (journal_comments ?? []).filter((c) => c.author_id !== userId && after(c.created_at)).length
	}));
}
