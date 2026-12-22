<script lang="ts">
	import { characterName, parentage, RANG_LABELS } from '#lib/fiche/types.ts';
	import {
		deleteCharacter,
		linkCharacter,
		setCharacterStatus,
		setCharacterVisible,
		STATUS_LABELS,
		unlinkCharacter,
		type CharacterStatus,
		type TableCharacter,
		type TableRow
	} from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';

	interface Props {
		row: TableCharacter;
		/** La table affichée. */
		tableId: string;
		href: string;
		mine: boolean;
		ownerName?: string;
		/** Masqué aux autres joueurs : vu ici seulement parce que je suis MJ. */
		hiddenForMj?: boolean;
		/** Mes autres tables, pour partager le personnage. */
		myTables?: TableRow[];
		/** Table archivée : rien ne se modifie. */
		readonly?: boolean;
		ondeleted?: (id: string) => void;
		/** Retiré de cette table, ou statut changé : la page se met à jour. */
		onchanged?: (row: TableCharacter | null) => void;
	}
	let { row, tableId, href, mine, ownerName, hiddenForMj = false, myTables = [], readonly = false, ondeleted, onchanged }: Props = $props();

	// Valeur de départ seulement : ensuite la case suit les clics (et revient en arrière si la base refuse).
	// svelte-ignore state_referenced_locally
	let visible = $state(!!row.linkVisible);
	const status = $derived<CharacterStatus>(row.status ?? 'actif');
	const isOrigin = $derived(row.table_id === tableId);
	const shareable = $derived(myTables.filter((t) => !t.archived && !row.tableIds.includes(t.id)));
	let shareTo = $state('');
	let busy = $state(false);
	let error = $state('');
	let confirming = $state(false);

	const d = $derived(row.data ?? {});
	const line = $derived([RANG_LABELS[d.rangTier ?? ''], d.pantheon, parentage(d)].filter(Boolean).join(' · '));

	async function toggle() {
		const wanted = !visible;
		visible = wanted; // affiché tout de suite, annulé si la base refuse
		busy = true;
		error = '';
		try {
			await setCharacterVisible(row, tableId, wanted);
			row.linkVisible = wanted;
		} catch (e) {
			visible = !wanted;
			error = `Visibilité non modifiée : ${(e as Error).message}`;
		}
		busy = false;
	}

	async function run(fn: () => Promise<void>, fail: string) {
		busy = true;
		error = '';
		try {
			await fn();
		} catch (e) {
			error = `${fail} : ${(e as Error).message}`;
		}
		busy = false;
	}

	function changeStatus(e: Event) {
		const next = (e.currentTarget as HTMLSelectElement).value as CharacterStatus;
		run(async () => {
			await setCharacterStatus(row.id, next);
			onchanged?.({ ...row, status: next });
		}, 'Statut non modifié');
	}

	function share() {
		if (!shareTo) return;
		const id = shareTo;
		run(async () => {
			await linkCharacter(row.id, id);
			shareTo = '';
			onchanged?.({ ...row, tableIds: [...row.tableIds, id] });
		}, 'Partage impossible');
	}

	let unlinking = $state(false);
	function unlink() {
		if (!unlinking) return void (unlinking = true);
		run(async () => {
			await unlinkCharacter(row.id, tableId);
			onchanged?.(null);
		}, 'Retrait impossible');
	}

	async function remove() {
		if (!confirming) {
			confirming = true;
			return;
		}
		busy = true;
		error = '';
		try {
			await deleteCharacter(row.id);
			ondeleted?.(row.id);
		} catch (e) {
			error = `Suppression impossible : ${(e as Error).message}`;
			confirming = false;
		}
		busy = false;
	}
</script>

<article class="card surface">
	<a class="main" {href}>
		<span class="ring" aria-hidden="true">{d.legendTotal ?? 0}</span>
		<span class="body">
			<span class="name">{characterName(row)}</span>
			{#if line}<span class="meta">{line}</span>{/if}
			{#if status !== 'actif' || hiddenForMj || row.tableIds.length > 1}
				<span class="tags">
					{#if status !== 'actif'}<span class="tag">{STATUS_LABELS[status]}</span>{/if}
					{#if hiddenForMj}<span class="tag" title="Masqué aux autres joueurs : tu le vois parce que tu es MJ.">Masqué · vu par le MJ</span>{/if}
					{#if row.tableIds.length > 1}<span class="tag" title="La même fiche est partagée entre plusieurs tables.">Sur {row.tableIds.length} tables</span>{/if}
				</span>
			{/if}
			<span class="meta faint">
				{#if ownerName}{ownerName} ·{/if}
				{#if row.updated_at}modifiée {relativeTime(row.updated_at)}{:else}jamais modifiée{/if}
			</span>
		</span>
	</a>

	{#if mine && !readonly}
		<div class="actions">
			<button
				type="button"
				class={['switch', { on: visible }]}
				role="switch"
				aria-checked={visible}
				disabled={busy}
				title="Visible : les autres joueurs de la table peuvent consulter ce personnage, sans le modifier."
				onclick={toggle}
			>
				<span class="knob" aria-hidden="true"></span>
				{visible ? 'Visible' : 'Masqué'}
			</button>
			<label class="select">
				<span class="sr">Statut</span>
				<select value={status} onchange={changeStatus} disabled={busy}>
					{#each Object.entries(STATUS_LABELS) as [k, label] (k)}<option value={k}>{label}</option>{/each}
				</select>
			</label>
			<span class="spacer"></span>
			{#if !isOrigin}
				{#if unlinking}<button type="button" class="ghost" onclick={() => (unlinking = false)} disabled={busy}>Annuler</button>{/if}
				<button type="button" class={['ghost', { danger: unlinking }]} onclick={unlink} disabled={busy}>
					{unlinking ? 'Confirmer : retirer de cette table' : 'Retirer de cette table'}
				</button>
			{:else}
			{#if confirming}
				<button type="button" class="ghost" onclick={() => (confirming = false)} disabled={busy}>Annuler</button>
			{/if}
			<button type="button" class={['ghost', { danger: confirming }]} onclick={remove} disabled={busy}>
				{confirming ? 'Supprimer définitivement' : 'Supprimer'}
			</button>
			{/if}
		</div>
		{#if shareable.length}
			<div class="actions share">
				<label class="select grow">
					<span class="sr">Partager avec une autre de mes tables</span>
					<select bind:value={shareTo} disabled={busy}>
						<option value="">Partager avec une autre table…</option>
						{#each shareable as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
					</select>
				</label>
				<button type="button" class="ghost" onclick={share} disabled={busy || !shareTo}>Partager</button>
			</div>
		{/if}
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</article>

<style>
	.card {
		display: flex;
		flex-direction: column;
		transition:
			transform 0.35s var(--ease-out),
			box-shadow 0.35s,
			border-color 0.35s;
	}
	.card:hover {
		transform: translateY(-3px);
		border-color: color-mix(in srgb, var(--acc) 50%, var(--line));
		box-shadow: 0 18px 40px -12px color-mix(in srgb, var(--acc) 27%, transparent);
	}
	.main {
		display: flex;
		gap: 18px;
		align-items: center;
		padding: 22px;
		color: inherit;
		text-decoration: none;
	}
	.ring {
		width: 64px;
		height: 64px;
		flex-shrink: 0;
		border-radius: 50%;
		border: 1px dashed var(--line2);
		display: grid;
		place-items: center;
		font: 400 26px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.name {
		font: 400 24px/1.15 var(--disp);
		color: var(--text);
	}
	.meta {
		font-size: 14px;
		color: var(--sub);
	}
	.faint {
		color: var(--muted);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 10px 16px;
		border-top: 1px solid var(--line);
	}
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.tag {
		padding: 2px 10px;
		border-radius: 999px;
		background: var(--chip);
		color: var(--text2);
		font-size: 12px;
	}
	.select select {
		min-height: 44px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid var(--line);
		background: var(--panel);
		color: var(--sub);
		font: inherit;
		font-size: 13px;
	}
	.select.grow {
		flex: 1;
	}
	.select.grow select {
		width: 100%;
	}
	.share {
		border-top-style: dashed;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	.spacer {
		flex: 1;
	}
	button {
		min-height: 44px;
		border-radius: 999px;
		cursor: pointer;
		font-size: 13px;
	}
	button:disabled {
		opacity: 0.6;
		cursor: progress;
	}
	.switch {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 0 14px 0 6px;
		border: 1px solid var(--line);
		background: none;
		color: var(--sub);
	}
	.knob {
		position: relative;
		width: 34px;
		height: 20px;
		border-radius: 999px;
		background: var(--dotoff);
		transition: background-color 0.3s;
	}
	.knob::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--text2);
		transition: transform 0.35s var(--ease-spring);
	}
	.switch.on {
		color: var(--text);
	}
	.switch.on .knob {
		background: var(--acc);
	}
	.switch.on .knob::after {
		transform: translateX(14px);
		background: var(--onacc);
	}
	.ghost {
		padding: 0 14px;
		border: 1px solid transparent;
		background: none;
		color: var(--muted);
	}
	.ghost:hover {
		color: var(--text);
		border-color: var(--line);
	}
	.ghost.danger {
		color: var(--onacc);
		background: var(--acc);
	}
	.error {
		margin: 0;
		padding: 0 16px 14px;
		font-size: 14px;
		color: var(--acc2);
	}
</style>
