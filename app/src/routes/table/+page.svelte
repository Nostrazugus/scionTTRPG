<script lang="ts">
	import { untrack } from 'svelte';
	import { slide } from 'svelte/transition';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import {
		changeTableCode,
		createCharacter,
		getTableByCode,
		latestJournal,
		leaveTable,
		getQuest,
		listMembers,
		listMyTables,
		listTableCharacters,
		removeMember,
		renameTable,
		setTablePseudo,
		transferMj,
		updateTable,
		type JournalPreview,
		type Member,
		type QuestStep,
		type TableCharacter,
		type TableRow
	} from '#lib/supabase/tables.ts';
	import type { Die, Setup } from '#lib/fiche/dice.ts';
	import InitiativeMj from '#lib/initiative/InitiativeMj.svelte';
	import InitiativePlayer from '#lib/initiative/InitiativePlayer.svelte';
	import InitiativeTab from '#lib/initiative/InitiativeTab.svelte';
	import { LiveTrack } from '#lib/initiative/live.svelte.ts';
	import MjDice from '#lib/table/MjDice.svelte';
	import RollLog from '#lib/fiche/RollLog.svelte';
	import { rollFeed } from '#lib/fiche/rolls.svelte.ts';
	import { watchTable, type LiveTable, type OnlineUser } from '#lib/supabase/live.ts';
	import Counters from '#lib/table/Counters.svelte';
	import MjSends from '#lib/table/MjSends.svelte';
	import FloatPanel from '#lib/ui/FloatPanel.svelte';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import { characterName } from '#lib/fiche/types.ts';
	import QuestBlock from '#lib/table/QuestBlock.svelte';
	import LinksBlock from '#lib/table/LinksBlock.svelte';
	import ThemePicker from '#lib/ui/ThemePicker.svelte';
	import UserMenu from '#lib/ui/UserMenu.svelte';
	import CharacterCard from '#lib/table/CharacterCard.svelte';
	import JournalBlock from '#lib/table/JournalBlock.svelte';

	let table = $state<TableRow | null>(null);
	let members: Member[] = $state([]);
	let characters: TableCharacter[] = $state([]);
	let myTables: TableRow[] = $state([]);
	let questBody = $state('');
	let questUpdated = $state<string | null>(null);
	let questSteps: QuestStep[] = $state([]);
	let online: OnlineUser[] = $state([]);
	let journal: JournalPreview[] = $state([]);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let error = $state('');
	let notice = $state('');

	const code = $derived(page.url.searchParams.get('code') ?? '');
	const me = $derived(auth.user?.id ?? '');
	const isMj = $derived(!!table && table.created_by === me);
	const archived = $derived(!!table?.archived);
	// Pages pas encore migrées : celles du site actuel, un niveau au-dessus de /v2/.
	const oldSite = $derived(new URL('../', new URL(resolve('/'), page.url.href)).href);
	const journalHref = $derived(table ? `${oldSite}journal.html?table=${encodeURIComponent(table.code)}` : '');

	async function load(c: string) {
		const t = await getTableByCode(c);
		if (!t) {
			status = 'missing';
			return;
		}
		table = t;
		const [m, ch, j, q, mt] = await Promise.all([
			listMembers(t.id),
			listTableCharacters(t.id),
			latestJournal(t.id, me).catch(() => [] as JournalPreview[]),
			getQuest(t.id).catch(() => ({ body: '', updated_at: null, steps: [] as QuestStep[] })),
			listMyTables(me).catch(() => [] as TableRow[])
		]);
		members = m;
		characters = ch;
		journal = j;
		questBody = q.body;
		questUpdated = q.updated_at;
		questSteps = q.steps;
		myTables = mt.filter((x) => x.id !== t.id);
		pinnedValue = t.pinned_message ?? '';
		pseudo = m.find((x) => x.user_id === me)?.display_name ?? '';
		renameValue = t.name;
		codeValue = t.code;
		status = 'ready';
	}

	$effect(() => {
		if (!me) return;
		if (!code) {
			status = 'missing';
			return;
		}
		status = 'loading';
		load(code).catch((e: Error) => {
			error = e.message;
			status = 'error';
		});
	});

	/* En direct : Momentum, Dés Collatéraux, message épinglé, quête, et qui est là. */
	let live: LiveTable | null = null;
	const tableId = $derived(table?.id ?? '');
	$effect(() => {
		if (!tableId || !me) return;
		const name = untrack(() => members.find((x) => x.user_id === me)?.display_name ?? auth.displayName);
		const watch = watchTable(tableId, { user_id: me, name }, {
			ontable: (row) => {
				if (!table) return;
				const { momentum, collateraux, pinned_message, name: n, archived: a, created_by } = row as Partial<TableRow>;
				table = { ...table, momentum: momentum ?? table.momentum, collateraux: collateraux ?? table.collateraux, pinned_message: pinned_message ?? null, name: n ?? table.name, archived: a ?? table.archived, created_by: created_by ?? table.created_by };
			},
			onquest: () => {
				getQuest(tableId).then((q) => {
					questBody = q.body;
					questUpdated = q.updated_at;
					questSteps = q.steps;
				}, () => {});
			},
			onpresence: (users) => (online = users)
		});
		live = watch;
		return () => {
			watch.stop();
			live = null;
			online = [];
		};
	});
	/* Fenêtres flottantes, de la première ouverte à la dernière. Sans la place pour toutes, la plus ancienne se ferme. */
	const WIDTHS = { des: 420, envois: 480, initiative: 420 };
	type Win = keyof typeof WIDTHS;
	let wins = $state<Win[]>([]);
	let nav: HTMLElement | undefined = $state();
	/** Elles s'ouvrent sous leurs boutons, sans les couvrir. */
	let under = $state(16);
	const shut = (w: Win) => (wins = wins.filter((x) => x !== w));
	function toggle(w: Win) {
		if (wins.includes(w)) return shut(w);
		if (!wins.length) under = Math.round(Math.max(16, Math.min(nav!.getBoundingClientRect().bottom + 12, innerHeight - 480)));
		wins = [...wins, w].slice(innerWidth < 960 ? -1 : innerWidth < 1400 ? -2 : -3);
	}
	/** Côte à côte depuis la droite. */
	const right = (w: Win) => wins.slice(0, wins.indexOf(w)).reduce((x, o) => x + WIDTHS[o] + 16, 16);

	/* Piste d'initiative, en direct. */
	const initiative = $derived(tableId && me ? new LiveTrack(tableId, isMj) : null);
	$effect(() => initiative?.start());

	/* Jets de dés lancés depuis les fiches, en direct. */
	const feed = $derived(tableId ? rollFeed(tableId) : null);
	$effect(() => feed?.start());
	const isOnline = (id: string) => online.some((u) => u.user_id === id);

	const byStatus = (list: TableCharacter[]) => ({
		active: list.filter((c) => (c.status ?? 'actif') === 'actif'),
		inactive: list.filter((c) => (c.status ?? 'actif') !== 'actif')
	});
	const mine = $derived(byStatus(characters.filter((c) => c.owner_id === me)));
	// Les autres joueurs voient les personnages visibles ; le MJ voit tout.
	const others = $derived(byStatus(characters.filter((c) => c.owner_id !== me && (c.linkVisible || isMj))));
	function replaceChar(id: string, next: TableCharacter | null) {
		characters = next ? characters.map((c) => (c.id === id ? next : c)) : characters.filter((c) => c.id !== id);
	}
	const nameOf = (id: string) => members.find((m) => m.user_id === id)?.display_name ?? 'Joueur parti';

	const named = (c: TableCharacter) => ({ id: c.id, name: characterName(c), player: nameOf(c.owner_id) });
	/** L'initiative d'un PNJ rejoint les jets de la séance, pour le MJ seul. */
	function rollNpc(character: string, dice: Die[], setup: Setup) {
		void feed?.send({ id: crypto.randomUUID(), character, title: 'Initiative', label: '', audience: 'mj', viewers: [], at: new Date().toISOString(), dice, setup }).catch(() => {});
	}

	function ficheHref(c: { id: string }) {
		return `${resolve('/fiche')}?table=${encodeURIComponent(table!.code)}&char=${encodeURIComponent(c.id)}`;
	}

	async function act(fn: () => Promise<void>, ok?: string) {
		notice = '';
		try {
			await fn();
			if (ok) notice = ok;
		} catch (e) {
			notice = (e as Error).message;
		}
	}

	/* Invitation */
	const inviteLink = $derived(table ? `${new URL(resolve('/'), page.url.href).href}?join=${encodeURIComponent(table.code)}` : '');
	function copyInvite() {
		act(async () => {
			await navigator.clipboard.writeText(inviteLink);
		}, 'Lien d’invitation copié. Envoie-le à tes joueurs : il les fait rejoindre la table après connexion.');
	}

	/* Nouveau personnage */
	let newCharName = $state('');
	let creating = $state(false);
	async function onCreate(e: SubmitEvent) {
		e.preventDefault();
		creating = true;
		await act(async () => {
			const row = await createCharacter(table!.id, me, newCharName);
			await goto(ficheHref(row));
		});
		creating = false;
	}

	/* Quitter */
	let leaving = $state(false);
	function leave() {
		if (!leaving) return void (leaving = true);
		act(async () => {
			await leaveTable(table!.id, me);
			await goto(resolve('/'));
		});
	}

	/* Réglages du MJ (lot 2) */
	let pinnedValue = $state('');
	function savePinned(e: SubmitEvent) {
		e.preventDefault();
		const text = pinnedValue.trim() || null;
		act(async () => {
			await updateTable(table!.id, { pinned_message: text });
			table = { ...table!, pinned_message: text };
		}, text ? 'Message épinglé.' : 'Message retiré.');
	}
	function toggleArchive() {
		const next = !archived;
		act(async () => {
			await updateTable(table!.id, { archived: next });
			table = { ...table!, archived: next };
		}, next ? 'Table archivée : elle passe en bas de « Mes tables », en lecture seule.' : 'Table de nouveau active.');
	}
	let confirmRemove = $state('');
	function kick(m: Member) {
		if (confirmRemove !== m.user_id) return void (confirmRemove = m.user_id);
		confirmRemove = '';
		act(async () => {
			await removeMember(table!.id, m.user_id);
			members = members.filter((x) => x.user_id !== m.user_id);
			characters = await listTableCharacters(table!.id);
		}, `${m.display_name} a été retiré de la table. Ses personnages y sont masqués ; toi, tu les vois toujours.`);
	}
	let confirmTransfer = $state('');
	function transfer(m: Member) {
		if (confirmTransfer !== m.user_id) return void (confirmTransfer = m.user_id);
		confirmTransfer = '';
		act(async () => {
			await transferMj(table!.id, m.user_id);
			table = { ...table!, created_by: m.user_id };
		}, `${m.display_name} est maintenant MJ de la table.`);
	}

	/* Personnages repliés, retenus sur cet appareil */
	const FOLDED = 'scion-personnages-replies';
	let folded: string[] = $state(readFolded());
	function readFolded(): string[] {
		try {
			const saved: unknown = JSON.parse(localStorage.getItem(FOLDED) ?? '[]');
			return Array.isArray(saved) ? saved.filter((x) => typeof x === 'string') : [];
		} catch {
			return [];
		}
	}
	function setFolded(ids: string[]) {
		folded = ids;
		try {
			localStorage.setItem(FOLDED, JSON.stringify(ids));
		} catch {
			// Navigation privée : le choix reste le temps de la visite.
		}
	}
	const myIds = $derived([...mine.active, ...mine.inactive].map((c) => c.id));
	const allFolded = $derived(myIds.every((id) => folded.includes(id)));
	/** Les personnages des autres tables gardent leur état. */
	const foldAll = () => setFolded([...folded.filter((id) => !myIds.includes(id)), ...(allFolded ? [] : myIds)]);

	/* Pseudo et réglages */
	let settings = $state(false);
	let pseudo = $state('');
	let renameValue = $state('');
	let codeValue = $state('');
	function savePseudo(e: SubmitEvent) {
		e.preventDefault();
		if (!pseudo.trim()) return;
		act(async () => {
			await setTablePseudo(table!.id, me, pseudo);
			members = members.map((m) => (m.user_id === me ? { ...m, display_name: pseudo.trim() } : m));
		}, 'Pseudo enregistré pour cette table.');
	}
	function saveName(e: SubmitEvent) {
		e.preventDefault();
		if (!renameValue.trim()) return;
		act(async () => {
			await renameTable(table!.id, renameValue);
			table = { ...table!, name: renameValue.trim() };
		}, 'Table renommée.');
	}
	function saveCode(e: SubmitEvent) {
		e.preventDefault();
		if (!codeValue.trim()) return;
		act(async () => {
			const clean = await changeTableCode(table!.id, codeValue);
			table = { ...table!, code: clean };
			await goto(`${resolve('/table')}?code=${encodeURIComponent(clean)}`, { replaceState: true });
		}, 'Code changé : l’ancien code et les anciennes invitations ne marchent plus.');
	}
</script>

<svelte:head>
	<title>{table?.name ?? 'Table'} · Scion</title>
</svelte:head>

<div class="page">
	<a class="back" href={resolve('/')}>← Mes tables</a>

	{#if status === 'loading'}
		<p class="info" aria-busy="true">Chargement de la table…</p>
	{:else if status === 'error'}
		<p class="info">Impossible de charger la table : {error}</p>
	{:else if status === 'missing' || !table}
		<p class="info">Cette table est introuvable.</p>
	{:else}
		<header class="page-head">
			<div class="ident">
				<p class="eyebrow">Table · code {table.code}{isMj ? ' · tu es MJ' : ''}{archived ? ' · archivée' : ''}</p>
				<h1 class="page-title">{table.name}</h1>
				<ul class="members" aria-label="Joueurs">
					{#each members as m (m.user_id)}
						<li class={{ gm: m.user_id === table.created_by }}>
							{#if isOnline(m.user_id)}<span class="dot" title="En ligne sur la table"></span>{/if}
							{m.display_name}{m.user_id === table.created_by ? ' · MJ' : ''}
						</li>
					{/each}
				</ul>
			</div>
			<div class="tools">
				<UserMenu />
				<ThemePicker />
			</div>
		</header>

		<nav class="links" aria-label="Pages et actions de la table" bind:this={nav}>
			<a class="btn" href={journalHref}>Journal</a>
			{#if isMj}<a class="btn" href="{oldSite}mj.html?table={encodeURIComponent(table.code)}">Registre du MJ</a>{/if}
			<a class="btn" href="{resolve('/codex')}?table={table.id}" target="_blank" rel="noopener">Codex</a>
			<a class="btn" href="{oldSite}fiche-impression.html" target="_blank" rel="noopener">Fiche papier</a>
			{#if !archived}<button type="button" class="btn" onclick={copyInvite}>Copier l’invitation</button>{/if}
			<button type="button" class={['btn', { on: settings }]} aria-expanded={settings} aria-controls="reglages" onclick={() => (settings = !settings)}>Réglages</button>
			{#if isMj && !archived}
				{#if feed}<button type="button" class={['btn', { on: wins.includes('des') }]} aria-expanded={wins.includes('des')} onclick={() => toggle('des')}>Lancer des dés</button>{/if}
				<button type="button" class={['btn', { on: wins.includes('envois') }]} aria-expanded={wins.includes('envois')} onclick={() => toggle('envois')}>Envoyer aux joueurs</button>
				<button type="button" class={['btn', { on: wins.includes('initiative') }]} aria-expanded={wins.includes('initiative')} onclick={() => toggle('initiative')}>{initiative?.track ? 'Initiative' : 'Lancer un combat'}</button>
			{:else if initiative?.track && !archived}
				<InitiativeTab track={initiative.track} mine={myIds} open={wins.includes('initiative')} onclick={() => toggle('initiative')} />
			{/if}
			{#if !isMj}
				{#if leaving}<button type="button" class="btn" onclick={() => (leaving = false)}>Annuler</button>{/if}
				<button type="button" class={['btn', { primary: leaving }]} onclick={leave}>
					{leaving ? 'Confirmer : quitter la table' : 'Quitter la table'}
				</button>
			{/if}
		</nav>
		{#if leaving}<p class="info">Tes personnages resteront à la table, masqués aux autres joueurs.</p>{/if}
		<p class="notice" role="status" aria-live="polite">{notice}</p>
		{#if settings}
			<section class="settings surface" id="reglages" aria-label="Réglages" transition:slide={{ duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 }}>
			<div class="forms">
				<form onsubmit={savePseudo}>
					<label class="field">Mon pseudo à cette table <input bind:value={pseudo} autocomplete="nickname" /></label>
					<button class="btn">Enregistrer</button>
				</form>
				{#if isMj}
					<form onsubmit={saveName}>
						<label class="field">Nom de la table <input bind:value={renameValue} autocomplete="off" /></label>
						<button class="btn">Renommer</button>
					</form>
					<form onsubmit={saveCode}>
						<label class="field">Code d’invitation (l’ancien cessera de marcher) <input bind:value={codeValue} autocomplete="off" /></label>
						<button class="btn">Changer le code</button>
					</form>
					<form onsubmit={savePinned}>
						<label class="field">Message épinglé (vide pour le retirer) <textarea bind:value={pinnedValue} rows="3"></textarea></label>
						<button class="btn">Épingler</button>
					</form>
					<div class="mj-members">
						<p class="label">Joueurs</p>
						<ul>
							{#each members.filter((x) => x.user_id !== me) as m (m.user_id)}
								<li>
									<span class="who">{m.display_name}</span>
									<button type="button" class={['btn', 'small', { primary: confirmTransfer === m.user_id }]} onclick={() => transfer(m)}>
										{confirmTransfer === m.user_id ? 'Confirmer : lui passer le rôle de MJ' : 'Passer MJ'}
									</button>
									<button type="button" class={['btn', 'small', { primary: confirmRemove === m.user_id }]} onclick={() => kick(m)}>
										{confirmRemove === m.user_id ? 'Confirmer le retrait' : 'Retirer'}
									</button>
								</li>
							{:else}
								<li class="faint">Aucun autre joueur pour l’instant.</li>
							{/each}
						</ul>
						{#if confirmTransfer || confirmRemove}
							<button type="button" class="btn small" onclick={() => ((confirmTransfer = ''), (confirmRemove = ''))}>Annuler</button>
						{/if}
					</div>
					<div class="archive">
						<p class="label">Archiver</p>
						<p class="faint">Une table archivée passe en bas de « Mes tables », en lecture seule. Rien n’est supprimé.</p>
						<button type="button" class="btn" onclick={toggleArchive}>{archived ? 'Réactiver la table' : 'Archiver la table'}</button>
					</div>
				{/if}
			</div>
			</section>
		{/if}
		{#if online.length > 1}<p class="online">En ligne : {online.map((u) => u.name).join(', ')}</p>{/if}
		{#if archived}<p class="info archived-note">Cette table est archivée : elle est en lecture seule{isMj ? '. Tu peux la réactiver dans les réglages' : ''}.</p>{/if}
		{#if table.pinned_message}
			<aside class="pinned surface" aria-label="Message du MJ">
				<p class="eyebrow">Message du MJ</p>
				<p class="pinned-text">{table.pinned_message}</p>
			</aside>
		{/if}

		<section class="block">
			<div class="block-head">
				<h2>Mes personnages</h2>
				{#if !archived && myIds.length > 1}<button type="button" class="btn small" onclick={foldAll}>{allFolded ? 'Tout déplier' : 'Tout replier'}</button>{/if}
				{#if !archived}<form class="create" onsubmit={onCreate}>
					<label class="field">
						<span class="sr">Nom du nouveau personnage</span>
						<input bind:value={newCharName} placeholder="Nom du nouveau personnage" autocomplete="off" />
					</label>
					<button class="btn primary" disabled={creating}>Créer un personnage</button>
				</form>{/if}
			</div>
			{#if mine.active.length + mine.inactive.length === 0}
				<p class="info">Tu n'as pas encore de personnage à cette table.</p>
			{:else}
				{#snippet myCard(c: TableCharacter, i: number)}
					<li class="enter" style="animation-delay: {i * 60}ms">
						<CharacterCard
							row={c}
							tableId={table!.id}
							href={ficheHref(c)}
							mine
							{myTables}
							readonly={archived}
							collapsed={folded.includes(c.id)}
							oncollapse={() => setFolded(folded.includes(c.id) ? folded.filter((id) => id !== c.id) : [...folded, c.id])}
							ondeleted={(id) => replaceChar(id, null)}
							onchanged={(next) => replaceChar(c.id, next)}
						/>
					</li>
				{/snippet}
				{#if mine.active.length}
					<ul class="grid">
						{#each mine.active as c, i (c.id)}{@render myCard(c, i)}{/each}
					</ul>
				{/if}
				{#if mine.inactive.length}
					<details class="inactive">
						<summary>Personnages inactifs ({mine.inactive.length})</summary>
						<ul class="grid">
							{#each mine.inactive as c, i (c.id)}{@render myCard(c, i)}{/each}
						</ul>
					</details>
				{/if}
			{/if}
		</section>

		<section class="block">
			<h2>Les autres personnages</h2>
			{#if others.active.length + others.inactive.length === 0}
				<p class="info">Aucun autre personnage n'est visible pour l'instant.</p>
			{:else}
				{#snippet otherCard(c: TableCharacter, i: number)}
					<li class="enter" style="animation-delay: {i * 60}ms">
						<CharacterCard row={c} tableId={table!.id} href={ficheHref(c)} mine={false} ownerName={nameOf(c.owner_id)} hiddenForMj={!c.linkVisible} />
					</li>
				{/snippet}
				{#if others.active.length}
					<ul class="grid">
						{#each others.active as c, i (c.id)}{@render otherCard(c, i)}{/each}
					</ul>
				{/if}
				{#if others.inactive.length}
					<details class="inactive">
						<summary>Personnages inactifs ({others.inactive.length})</summary>
						<ul class="grid">
							{#each others.inactive as c, i (c.id)}{@render otherCard(c, i)}{/each}
						</ul>
					</details>
				{/if}
			{/if}
		</section>

		<Counters {table} editable={isMj && !archived} onsaved={(key, value) => (table = { ...table!, [key]: value })} />

		{#if feed}
			<details class="rolls surface" open>
				<summary><h2>Jets de la séance</h2></summary>
				<div class="rolls-list"><RollLog {feed} removable={isMj} nameOf={isMj ? nameOf : undefined} /></div>
			</details>
		{/if}

		<JournalBlock entries={journal} {members} href={journalHref} />

		<QuestBlock tableId={table.id} {me} {isMj} readonly={archived} bind:body={questBody} updatedAt={questUpdated} bind:steps={questSteps} onchanged={() => live?.pingQuest()} />

		<!-- Liens et Liens du Destin : pour le MJ seulement. -->
		{#if isMj}<LinksBlock {characters} />{/if}

		{#if isMj && !archived}
			{#if wins.includes('envois')}
				<FloatPanel title="Envoyer aux joueurs" what="les envois" width={WIDTHS.envois} top={under} bottom={16} right={right('envois')} place={tray.prefs.placeEnvois} onplace={(at) => tray.setPref('placeEnvois', at)} onclose={() => shut('envois')}>
					<MjSends tableId={table.id} characters={others.active.map(named)} />
				</FloatPanel>
			{/if}
			{#if wins.includes('des') && feed}
				<FloatPanel title="Lanceur de dés" what="le lanceur" top={under} bottom={16} right={right('des')} place={tray.prefs.placeMj} onplace={(at) => tray.setPref('placeMj', at)} onclose={() => shut('des')}>
					<MjDice {feed} players={members.filter((m) => m.user_id !== me)} {nameOf} />
				</FloatPanel>
			{/if}
			{#if wins.includes('initiative') && initiative}
				<FloatPanel title="Initiative" what="l’initiative" top={under} bottom={16} right={right('initiative')} place={tray.prefs.placeInitiative} onplace={(at) => tray.setPref('placeInitiative', at)} onclose={() => shut('initiative')}>
					<InitiativeMj track={initiative.track} error={initiative.error} characters={[...mine.active, ...others.active].map(named)} onchange={(t) => initiative.set(t)} onroll={rollNpc} />
				</FloatPanel>
			{/if}
		{:else if wins.includes('initiative') && initiative?.track && !archived}
			<InitiativePlayer track={initiative.track} mine={myIds} top={under} bottom={16} onclose={() => shut('initiative')} />
		{/if}
	{/if}
</div>

<style>
	.members {
		list-style: none;
		margin: 4px 0 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.members li {
		padding: 4px 12px;
		border-radius: 999px;
		background: var(--chip);
		color: var(--text2);
		font-size: 14px;
	}
	.dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: #5fd38d;
		box-shadow: 0 0 0 3px color-mix(in srgb, #5fd38d 30%, transparent);
	}
	.online {
		margin: -16px 0 0;
		font-size: 14px;
		color: var(--muted);
	}
	.pinned {
		padding: 18px 24px;
		border-left: 3px solid var(--acc);
	}
	.pinned-text {
		margin: 4px 0 0;
		white-space: pre-wrap;
		line-height: 1.6;
	}
	.archived-note {
		color: var(--acc2);
	}
	.forms textarea {
		width: 100%;
		padding-block: 10px;
		line-height: 1.5;
		resize: vertical;
	}
	.label {
		margin: 0;
		font-weight: 500;
		color: var(--sub);
	}
	.faint {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}
	.mj-members ul {
		list-style: none;
		margin: 8px 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.mj-members li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.mj-members .who {
		flex: 1;
		min-width: 120px;
	}
	.btn.small {
		min-height: 40px;
		padding: 0 14px;
		font-size: 13px;
	}
	.archive {
		display: flex;
		flex-direction: column;
		gap: 8px;
		align-items: flex-start;
	}
	.inactive summary {
		cursor: pointer;
		min-height: 44px;
		display: flex;
		align-items: center;
		color: var(--sub);
	}
	.inactive .grid {
		margin-top: 12px;
	}
	.rolls {
		padding: 12px 24px;
	}
	.rolls summary {
		cursor: pointer;
		min-height: 44px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		list-style: none;
	}
	.rolls summary::after {
		content: '⌄';
		color: var(--sub);
		transition: transform 0.2s;
	}
	.rolls[open] summary::after {
		transform: rotate(180deg);
	}
	.rolls h2 {
		font-size: 28px;
		color: var(--acc2);
	}
	/* Une longue séance défile dans son bloc, sans repousser le reste de la table. */
	.rolls-list {
		max-height: 420px;
		overflow-y: auto;
		padding-bottom: 12px;
	}
	.members li.gm {
		background: var(--acc);
		color: var(--onacc);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
	}
	.notice {
		margin: -20px 0 0;
		min-height: 1.2em;
		color: var(--acc2);
	}
	.settings {
		padding: 0 24px;
	}
	.forms {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
		gap: 20px;
		padding: 24px 0;
	}
	.forms form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.forms .btn {
		align-self: flex-start;
	}
	.block {
		display: flex;
		flex-direction: column;
		gap: 16px;
	}
	.block-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}
	.block h2 {
		font-size: 28px;
		color: var(--acc2);
	}
	.block-head h2 {
		margin-right: auto;
	}
	.links .on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.create {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
	}
	.create .field input {
		width: min(280px, 70vw);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	.grid {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(340px, 100%), 1fr));
		gap: 20px;
	}
</style>
