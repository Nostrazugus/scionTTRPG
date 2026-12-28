<script lang="ts">
	import { characterName, formerPlayer, levels, parentage, RANG_LABELS, vocationLine } from '#lib/fiche/types.ts';
	import {
		deleteCharacter,
		giveCharacter,
		linkCharacter,
		setCharacterStatus,
		setCharacterVisible,
		STATUS_LABELS,
		unlinkCharacter,
		type CharacterStatus,
		type Member,
		type TableCharacter,
		type TableRow
	} from '#lib/supabase/tables.ts';
	import Picture from '#lib/ui/Picture.svelte';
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
		/** Joueurs à qui le MJ peut confier son personnage. */
		heirs?: Member[];
		/** Pour un personnage repris d'un joueur parti : en faire un PNJ du Registre, écrire sa page d'adieu. */
		npcHref?: string;
		farewellHref?: string;
		/** Table archivée : rien ne se modifie. */
		readonly?: boolean;
		/** Seule la partie du haut est affichée. */
		collapsed?: boolean;
		oncollapse?: () => void;
		ondeleted?: (id: string) => void;
		/** Confié à un joueur : la fiche est à relire. */
		ongiven?: () => Promise<void>;
		/** Retiré de cette table, ou statut changé : la page se met à jour. */
		onchanged?: (row: TableCharacter | null) => void;
	}
	let { row, tableId, href, mine, ownerName, hiddenForMj = false, myTables = [], heirs = [], npcHref, farewellHref, readonly = false, collapsed = false, oncollapse, ondeleted, ongiven, onchanged }: Props = $props();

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
	const ORDER = ['legende', 'heritage', 'conscience'];
	/** Une bulle par niveau au-dessus de 0, d'autant plus grande qu'il est haut. */
	const bubbles = $derived(levels(d).filter((l) => l.value > 0).sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id)));
	const foldable = $derived(mine && !readonly);
	const uid = $props.id();
	const line = $derived([RANG_LABELS[d.rangTier ?? ''], d.pantheon, parentage(d)].filter(Boolean).join(' · '));

	const vocations = $derived(vocationLine(d));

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
			error = `Visibilité non modifiée : ${(e as Error).message}.`;
		}
		busy = false;
	}

	async function run(fn: () => Promise<void>, fail: string) {
		busy = true;
		error = '';
		try {
			await fn();
		} catch (e) {
			error = `${fail} : ${(e as Error).message}.`;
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

	/** Revenu à la table, son ancien joueur est proposé d'abord. */
	// svelte-ignore state_referenced_locally
	let giveTo = $state(heirs.some((h) => h.user_id === row.former_owner) ? row.former_owner! : '');
	const heir = $derived(heirs.find((h) => h.user_id === giveTo));
	let giving = $state(false);
	function give() {
		if (!heir) return;
		if (!giving) return void (giving = true);
		giving = false;
		const { user_id } = heir;
		run(async () => {
			await giveCharacter(row.id, tableId, user_id);
			await ongiven?.();
		}, 'Personnage non confié');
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
			error = `Suppression impossible : ${(e as Error).message}.`;
			confirming = false;
		}
		busy = false;
	}
</script>

{#snippet edited()}
	<span class="edited">{row.updated_at ? `modifiée ${relativeTime(row.updated_at)}` : 'jamais modifiée'}</span>
{/snippet}

<article class={['card', 'surface', { foldable }]}>
	<div class="main">
		{#if bubbles.length}
			<span class="bubbles" role="img" aria-label={bubbles.map((l) => `${l.label} ${l.value}`).join(', ')}>
				{#each bubbles as l (l.id)}
					<span class={['bubble', l.id]}><b>{l.value}</b><small>{l.label[0]}</small></span>
				{/each}
			</span>
		{/if}
		{#if d.portrait}<Picture path={d.portrait} name={characterName(row)} size={64} />{/if}
		<div class="body">
			<a class="name" {href} title="Ouvrir la fiche">{characterName(row)}</a>
			{#if line}<span class="meta">{line}</span>{/if}
			{#if vocations}<span class="meta vocations">{vocations}</span>{/if}
			{#if status !== 'actif' || hiddenForMj || (foldable && collapsed && !visible) || row.tableIds.length > 1 || row.former_owner}
				<span class="tags">
					{#if status !== 'actif'}<span class="tag">{STATUS_LABELS[status]}</span>{/if}
					{#if foldable && collapsed && !visible}<span class="tag">Masqué</span>{/if}
					{#if hiddenForMj}<span class="tag" title="Masqué aux autres joueurs : tu le vois parce que tu es MJ.">Masqué · vu par le MJ</span>{/if}
					{#if row.former_owner}<span class="tag">Joué par {formerPlayer(row)}</span>{/if}
					{#if row.tableIds.length > 1}<span class="tag" title="La même fiche est partagée entre plusieurs tables.">Sur {row.tableIds.length} tables</span>{/if}
				</span>
			{/if}
			{#if ownerName}<span class="meta faint">{ownerName}</span>{/if}
		</div>
		{#if !foldable || collapsed}{@render edited()}{/if}
		{#if foldable}
			<button type="button" class="fold" aria-expanded={!collapsed} aria-controls="{uid}-options" aria-label="Options de {characterName(row)}" title={collapsed ? 'Déplier' : 'Replier'} onclick={oncollapse}>
				<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M3 6l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
			</button>
		{/if}
	</div>

	{#if foldable}
		<div class={['options', { collapsed }]} id="{uid}-options" inert={collapsed}>
		<div>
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
			{@render edited()}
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
		{#if heirs.length}
			<div class="actions share">
				<label class="select grow">
					<span class="sr">Confier à un joueur de la table</span>
					<select bind:value={giveTo} onchange={() => (giving = false)} disabled={busy}>
						<option value="">Confier à un joueur…</option>
						{#each heirs as h (h.user_id)}<option value={h.user_id}>{h.display_name}</option>{/each}
					</select>
				</label>
				{#if giving}<button type="button" class="ghost" onclick={() => (giving = false)} disabled={busy}>Annuler</button>{/if}
				<button type="button" class={['ghost', { danger: giving }]} onclick={give} disabled={busy || !heir}>{giving ? `Confirmer : confier à ${heir?.display_name}` : 'Confier'}</button>
				{#if giving}<p class="note">Il sera à ce joueur : tu pourras lire la fiche, plus la modifier.{row.tableIds.length > 1 ? ' Aux tables où ce joueur n’est pas, une copie te reste.' : ''}</p>{/if}
			</div>
		{/if}
		{#if npcHref || farewellHref}
			<div class="actions share">
				{#if npcHref}<a class="ghost" href={npcHref}>En faire un PNJ</a>{/if}
				{#if farewellHref}<a class="ghost" href={farewellHref}>Écrire sa page d’adieu</a>{/if}
			</div>
		{/if}
		</div>
		</div>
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
		position: relative;
		flex-wrap: wrap;
		gap: 8px 16px;
		align-items: center;
		padding: 20px;
	}
	/* Empilées, pour laisser la largeur au nom. */
	.bubbles {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.bubble {
		--c: var(--acc);
		box-sizing: border-box;
		width: 45px;
		height: 45px;
		border-radius: 50%;
		border: 1px solid var(--c);
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1px;
	}
	.bubble b {
		font: 400 1.0625rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--c);
	}
	.bubble small {
		font-size: 0.6875rem;
		line-height: 1;
		color: var(--sub);
	}
	/* Un peu de la couleur du texte : lisible aussi sur les thèmes clairs. */
	.heritage {
		--c: color-mix(in srgb, #e08a5a 80%, var(--text));
	}
	.conscience {
		--c: color-mix(in srgb, #8fb8d8 80%, var(--text));
	}
	.edited {
		margin-left: auto;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.main > .edited {
		flex-basis: 100%;
		text-align: right;
	}
	.foldable .main {
		padding-right: 48px;
	}
	.foldable .main > .edited {
		margin-right: -28px;
	}
	.fold {
		position: absolute;
		z-index: 1;
		top: 14px;
		right: 14px;
		width: 28px;
		height: 28px;
		min-height: 0;
		padding: 0;
		display: grid;
		place-items: center;
		border: 0;
		background: none;
		color: var(--muted);
		transition:
			color 0.2s,
			background-color 0.2s;
	}
	/* Petite à l'œil, mais toujours facile à toucher du doigt. */
	.fold::before {
		content: '';
		position: absolute;
		inset: -8px;
	}
	.fold:hover {
		color: var(--text);
		background: var(--chip);
	}
	.fold svg {
		transition: transform 0.35s var(--ease-out);
	}
	.fold[aria-expanded='true'] svg {
		transform: rotate(180deg);
	}
	.options {
		display: grid;
		grid-template-rows: 1fr;
		transition: grid-template-rows 0.35s var(--ease-out);
	}
	.options.collapsed {
		grid-template-rows: 0fr;
	}
	.options > div {
		min-height: 0;
		overflow: hidden;
	}
	.body {
		flex: 1 1 100px;
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.name {
		font: 400 1.5rem/1.15 var(--disp);
		color: var(--text);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	/* Toute la partie du haut ouvre aussi la fiche. */
	.name::after {
		content: '';
		position: absolute;
		inset: 0;
		border-radius: var(--radius);
	}
	.main:has(.name:hover) .name {
		color: var(--acc2);
	}
	.meta {
		font-size: 0.875rem;
		color: var(--sub);
	}
	.vocations {
		color: var(--text2);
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
		font-size: 0.75rem;
	}
	.select select {
		min-height: 44px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid var(--line);
		background: var(--panel);
		color: var(--sub);
		font: inherit;
		font-size: 0.8125rem;
	}
	/* Au doigt, assez grand pour être lu, et pour qu'un iPhone n'agrandisse pas la page en l'ouvrant. */
	@media (pointer: coarse) {
		.select select {
			font-size: 1rem;
		}
	}
	.select.grow {
		flex: 1 1 150px;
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
	button {
		min-height: 44px;
		border-radius: 999px;
		cursor: pointer;
		font-size: 0.8125rem;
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
	a.ghost {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		border-radius: 999px;
		font-size: 0.8125rem;
		text-decoration: none;
	}
	.note {
		flex-basis: 100%;
		margin: 0;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.ghost:hover {
		color: var(--text);
		border-color: var(--line);
	}
	.ghost.danger {
		color: var(--bad);
		border-color: var(--bad);
	}
	.error {
		margin: 0;
		padding: 0 16px 14px;
		font-size: 0.875rem;
		color: var(--acc2);
	}
</style>
