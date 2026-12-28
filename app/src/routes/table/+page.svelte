<script lang="ts">
	import '#lib/styles/fiche.css';
	import { untrack } from 'svelte';
	import { slide } from 'svelte/transition';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { latestCode, stableCode } from '#lib/table/codes.svelte.ts';
	import {
		changeTableCode,
		characterMarks,
		createCharacter,
		getTable,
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
		NO_QUEST,
		type Quest,
		type QuestStep,
		type TableCharacter,
		type TableRow
	} from '#lib/supabase/tables.ts';
	import { plural } from '#lib/fiche/dice.ts';
	import { downloadSheet } from '#lib/fiche/download.ts';
	import { characterName } from '#lib/fiche/types.ts';
	import { relativeTime } from '#lib/time.ts';
	import { complain, say } from '#lib/ui/toasts.svelte.ts';
	import { connected } from '#lib/supabase/failure.ts';
	import { merged, stale } from '#lib/table/people.ts';
	import LoadError from '#lib/ui/LoadError.svelte';
	import InitiativePlayer from '#lib/initiative/InitiativePlayer.svelte';
	import InitiativeTab from '#lib/initiative/InitiativeTab.svelte';
	import { LiveTrack } from '#lib/initiative/live.svelte.ts';
	import Bloc from '#lib/fiche/Bloc.svelte';
	import RollLog from '#lib/fiche/RollLog.svelte';
	import { rollFeed } from '#lib/fiche/rolls.svelte.ts';
	import { watchTable, type LiveTable, type OnlineUser } from '#lib/supabase/live.ts';
	import { Windows } from '#lib/ui/windows.svelte.ts';
	import QuestBlock from '#lib/table/QuestBlock.svelte';
	import LinksBlock from '#lib/table/LinksBlock.svelte';
	import CharacterCard from '#lib/table/CharacterCard.svelte';
	import JournalBlock from '#lib/table/JournalBlock.svelte';

	let table = $state<TableRow | null>(null);
	let members: Member[] = $state([]);
	let characters: TableCharacter[] = $state([]);
	let myTables: TableRow[] = $state([]);
	let quest = $state.raw<Quest>(NO_QUEST);
	let questSteps: QuestStep[] = $state([]);
	let online: OnlineUser[] = $state([]);
	let journal: JournalPreview[] = $state([]);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let error = $state('');

	const code = $derived(stableCode(page.url.searchParams.get('code') ?? ''));
	const me = $derived(auth.user?.id ?? '');
	const isMj = $derived(!!table && table.created_by === me);
	const archived = $derived(!!table?.archived);
	const journalHref = $derived(table ? `${resolve('/journal')}?table=${encodeURIComponent(table.code)}` : '');

	async function load(c: string) {
		const t = await getTableByCode(untrack(() => latestCode(c)));
		if (c !== code) return;
		if (!t) return void (status = 'missing');
		table = t;
		const [m, ch, , q, mt] = await Promise.all([
			listMembers(t.id),
			listTableCharacters(t.id),
			readJournal(t.id),
			getQuest(t.id).catch(() => ({ quest: NO_QUEST, steps: [] as QuestStep[] })),
			listMyTables(me).catch(() => [] as TableRow[])
		]);
		if (c !== code) return;
		members = m;
		characters = ch;
		quest = q.quest;
		questSteps = q.steps;
		myTables = mt.filter((x) => x.id !== t.id);
		pinnedValue = t.pinned_message ?? '';
		pseudo = m.find((x) => x.user_id === me)?.display_name ?? '';
		renameValue = t.name;
		codeValue = t.code;
		status = 'ready';
	}

	let retry = $state(0);
	$effect(() => {
		void retry;
		if (!me) return;
		if (!code) return void (status = 'missing');
		status = 'loading';
		connected(() => load(code)).catch((e: Error) => {
			error = e.message;
			status = 'error';
		});
	});

	async function readJournal(id: string) {
		journal = await latestJournal(id, me).catch(() => journal);
	}
	const tableId = $derived(table?.id ?? '');
	function readQuest(id: string) {
		getQuest(id).then((q) => {
			if (id !== tableId) return;
			quest = q.quest;
			questSteps = q.steps;
		}, () => {});
	}
	/** Joueurs et personnages : seules les fiches nouvelles ou changées sont relues. */
	async function look() {
		const id = tableId;
		if (!id || document.visibilityState !== 'visible' || !navigator.onLine) return;
		try {
			const [who, marks] = await Promise.all([listMembers(id), characterMarks(id)]);
			const changed = stale(characters, marks);
			const read = changed.length ? await listTableCharacters(id, changed) : [];
			if (id !== tableId) return;
			members = who;
			if (read.length || characters.length > marks.length) characters = merged(characters, marks, read);
		} catch {
			// On regardera de nouveau dans dix secondes.
		}
	}
	$effect(() => {
		if (!tableId) return;
		// Les fiches ne préviennent pas de leurs changements : on regarde de temps en temps.
		const timer = setInterval(() => void look(), 10_000);
		return () => clearInterval(timer);
	});
	/** De retour sur la page, ou en ligne : tout ce qui a pu changer entre-temps. */
	function catchUp() {
		if (!table || status !== 'ready' || document.visibilityState !== 'visible') return;
		const { id } = table;
		void look();
		void readJournal(id);
		readQuest(id);
		getTable(id).then((t) => t && t.id === tableId && follow(t), () => {});
	}

	/** La table telle que la base la connaît ; un champ de réglage que je n'ai pas touché suit. */
	function follow(row: TableRow) {
		if (codeValue === table!.code) codeValue = row.code;
		table = row;
	}

	/* En direct : message épinglé, quête, nouveaux venus, et qui est là. */
	let live: LiveTable | null = null;
	$effect(() => {
		if (!tableId || !me) return;
		const name = untrack(() => members.find((x) => x.user_id === me)?.display_name ?? auth.displayName);
		const watch = watchTable(tableId, { user_id: me, name }, {
			ontable: (row) => {
				if (!table) return;
				const { pinned_message, name: n, code: k, archived: a, created_by } = row as Partial<TableRow>;
				follow({ ...table, pinned_message: pinned_message ?? null, name: n ?? table.name, code: k ?? table.code, archived: a ?? table.archived, created_by: created_by ?? table.created_by });
			},
			onquest: () => readQuest(tableId),
			onpeople: () => void look(),
			onpresence: (users) => {
				online = users;
				if (users.some((u) => !members.some((m) => m.user_id === u.user_id))) void look();
			}
		});
		live = watch;
		return () => {
			watch.stop();
			live = null;
			online = [];
		};
	});
	/* Piste d'initiative d'un joueur, en direct et dans sa fenêtre. Le MJ a la sienne dans le Registre. */
	let nav: HTMLElement | undefined = $state();
	const wins = new Windows({ initiative: 420 }, () => nav);
	const initiative = $derived(tableId && me && !isMj ? new LiveTrack(tableId, false) : null);
	$effect(() => initiative?.start());

	/* Jets de dés lancés depuis les fiches, en direct. */
	const feed = $derived(tableId ? rollFeed(tableId) : null);
	$effect(() => feed?.start());
	const lastRoll = $derived.by(() => {
		const rolls = feed?.list ?? [];
		return rolls.length ? [{ value: plural(rolls.length, 'jet') }, { label: 'Dernier', value: `${rolls[0].character}, ${relativeTime(rolls[0].at)}` }] : [];
	});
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
		live?.pingPeople();
	}
	const nameOf = (id: string) => members.find((m) => m.user_id === id)?.display_name ?? 'Joueur parti';

	function ficheHref(c: { id: string }) {
		return `${resolve('/fiche')}?table=${encodeURIComponent(table!.code)}&char=${encodeURIComponent(c.id)}`;
	}

	/** Confié à un joueur : la fiche a changé de mains. */
	async function given(id: string) {
		const [row] = await listTableCharacters(table!.id, [id]);
		replaceChar(id, row ?? null);
		if (row) say(`${characterName(row)} est maintenant à ${nameOf(row.owner_id)}.`);
	}
	const heirs = $derived(isMj ? members.filter((m) => m.user_id !== me) : []);
	const namesOf = (owner: string) => characters.filter((c) => c.owner_id === owner).map(characterName).join(', ');

	async function act(fn: () => Promise<void>, ok?: string) {
		try {
			await fn();
			if (ok) say(ok);
		} catch (e) {
			complain((e as Error).message);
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
	/** MJ sans personnage : le nom ne se demande qu'après un premier clic. */
	let naming = $state(false);
	async function onCreate(e: SubmitEvent) {
		e.preventDefault();
		creating = true;
		await act(async () => {
			const row = await createCharacter(table!.id, me, newCharName, members.find((m) => m.user_id === me)?.display_name ?? auth.displayName);
			live?.pingPeople();
			await goto(ficheHref(row));
		});
		creating = false;
	}

	/* Quitter */
	const myCharacters = $derived(characters.filter((c) => c.owner_id === me));
	/** Ceux que je joue aussi ailleurs restent à moi là-bas. */
	const shared = $derived(myCharacters.filter((c) => c.tableIds.length > 1));
	const taken = $derived(myCharacters.filter((c) => c.tableIds.length <= 1));
	let leaving = $state(false);
	function leave() {
		if (!leaving) return void (leaving = true);
		act(async () => {
			await leaveTable(table!.id, me);
			live?.pingPeople();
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
		}, next ? 'Table archivée : elle passe en bas de « Mes tables ». La Table et le Registre sont en lecture seule, les fiches restent modifiables.' : 'Table de nouveau active.');
	}
	let confirmRemove = $state('');
	function kick(m: Member) {
		if (confirmRemove !== m.user_id) return void (confirmRemove = m.user_id);
		confirmRemove = '';
		const names = namesOf(m.user_id);
		act(async () => {
			await removeMember(table!.id, m.user_id);
			members = members.filter((x) => x.user_id !== m.user_id);
			characters = await listTableCharacters(table!.id);
			live?.pingPeople();
		}, `${m.display_name} a été retiré de la table.${names ? ` Dans « Mes personnages », parmi les inactifs : ${names}.` : ''}`);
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
			live?.pingPeople();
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
			table = { ...table!, code: codeValue = clean };
		}, 'Code changé : l’ancien code et les anciennes invitations ne marchent plus.');
	}
</script>

<svelte:document onvisibilitychange={catchUp} />
<svelte:window ononline={catchUp} />
<svelte:head>
	<title>{table?.name ?? 'Table'} · Scion</title>
</svelte:head>

<div class="page">
	{#if status === 'loading'}
		<p class="info" aria-busy="true">Chargement de la table…</p>
	{:else if status === 'error'}
		<LoadError what="Impossible de charger la table" {error} retry={() => retry++} />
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
							{#if isOnline(m.user_id)}<span class="dot" role="img" aria-label="En ligne" title="En ligne sur la table"></span>{/if}
							{m.display_name}{m.user_id === table.created_by ? ' · MJ' : ''}
						</li>
					{/each}
				</ul>
			</div>
			<nav class="links" aria-label="Actions de la table" bind:this={nav}>
				{#if isMj}<a class="btn primary" href="{resolve('/registre')}?table={encodeURIComponent(table.code)}">Ouvrir le Registre</a>
				{:else if initiative?.track && !archived}
					<InitiativeTab track={initiative.track} mine={myIds} open={wins.has('initiative')} onclick={() => wins.toggle('initiative')} />
				{/if}
				<button type="button" class={['btn', { on: settings }]} aria-expanded={settings} aria-controls="reglages" onclick={() => (settings = !settings)}>Réglages</button>
			</nav>
		</header>

		{#if settings}
			<section class="settings surface" id="reglages" aria-label="Réglages" transition:slide={{ duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 300 }}>
			<div class="shared">
				{#if !archived}<button type="button" class="btn" onclick={copyInvite}>Copier l’invitation</button>{/if}
				<a class="btn" href="{resolve('/')}fiche-impression.html" target="_blank" rel="noopener">Fiche papier</a>
			</div>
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
									{#if confirmRemove === m.user_id}
										<p class="faint back" role="status">
											{#if namesOf(m.user_id)}Tu récupères : {namesOf(m.user_id)}. Masqués et « En retrait ». Un personnage encore joué à une autre table y reste, et tu en reçois une copie.
											{:else}Ce joueur n’a pas de personnage à cette table.{/if}
										</p>
									{/if}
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
						<p class="faint">Une table archivée passe en bas de « Mes tables ». La Table et le Registre passent en lecture seule ; les fiches et le Journal restent modifiables. Rien n’est supprimé.</p>
						<button type="button" class="btn" onclick={toggleArchive}>{archived ? 'Réactiver la table' : 'Archiver la table'}</button>
					</div>
				{/if}
			</div>
			{#if !isMj}
				<div class="shared leave">
					{#if leaving}<button type="button" class="btn" onclick={() => (leaving = false)}>Annuler</button>{/if}
					<button type="button" class={['btn', { primary: leaving }]} onclick={leave}>{leaving ? 'Confirmer : quitter la table' : 'Quitter la table'}</button>
					{#if leaving && myCharacters.length}
						<p class="faint">
							{#if taken.length}{taken.map(characterName).join(', ')} : au MJ dès ton départ, tu ne pourras plus ouvrir {taken.length > 1 ? 'ces fiches' : 'cette fiche'}.{/if}
							{#if shared.length}{shared.map(characterName).join(', ')} : à toi à ton autre table, le MJ en garde une copie.{/if}
						</p>
						<div class="exports">
							<p class="label">Exporter mes fiches</p>
							{#each myCharacters as c (c.id)}<button type="button" class="btn small" onclick={() => downloadSheet(c.data ?? {}, characterName(c))}>{characterName(c)}</button>{/each}
							<p class="faint">Une copie dans un fichier, à importer plus tard dans une autre fiche.</p>
						</div>
					{/if}
				</div>
			{/if}
			</section>
		{/if}
		{#if archived}<p class="info archived-note">Cette table est archivée : {isMj ? 'elle et son Registre sont' : 'elle est'} en lecture seule. Les fiches restent modifiables{isMj ? ', et tu peux la réactiver dans les réglages' : ''}.</p>{/if}
		{#if table.pinned_message}
			<aside class="pinned surface" aria-label="Message du MJ">
				<p class="eyebrow">Message du MJ</p>
				<p class="pinned-text">{table.pinned_message}</p>
			</aside>
		{/if}

		{#snippet create()}
			<form class="create" onsubmit={onCreate}>
				<label class="field">
					<span class="sr">Nom du nouveau personnage</span>
					<input bind:value={newCharName} placeholder="Nom du nouveau personnage" autocomplete="off" />
				</label>
				<button class={['btn', { primary: !isMj && !myIds.length }]} disabled={creating}>Créer un personnage</button>
			</form>
		{/snippet}
		{#snippet ours()}
		<section class="block">
			<div class="block-head">
				<h2>Mes personnages</h2>
				{#if !archived && myIds.length > 1}<button type="button" class="btn small" onclick={foldAll}>{allFolded ? 'Tout déplier' : 'Tout replier'}</button>{/if}
				{#if !archived}{@render create()}{/if}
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
							{heirs}
							npcHref={isMj && c.former_owner && c.status !== 'pnj' ? `${resolve('/registre')}?table=${encodeURIComponent(table!.code)}&vue=pnj&depuis=${c.id}` : undefined}
							farewellHref={isMj && c.former_owner ? `${journalHref}&adieu=${c.id}` : undefined}
							ongiven={() => given(c.id)}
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
		{/snippet}
		{#snippet theirs()}
		<section class="block">
			<h2>{isMj ? 'Les personnages des joueurs' : 'Les autres personnages'}</h2>
			{#if others.active.length + others.inactive.length === 0}
				<p class="info">{isMj ? 'Aucun joueur n’a encore de personnage ici. Le lien d’invitation est dans les Réglages.' : 'Aucun autre personnage n’est visible pour l’instant.'}</p>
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
		{/snippet}
		{#if !isMj}
			{@render ours()}
			{@render theirs()}
		{:else}
			{@render theirs()}
			{#if myIds.length}{@render ours()}
			{:else if !archived}
				<div class="none">
					<p>Tu n’as pas de personnage à cette table.</p>
					{#if naming}{@render create()}{:else}<button type="button" class="btn" onclick={() => (naming = true)}>Créer un personnage</button>{/if}
				</div>
			{/if}
		{/if}

		<div class="sheet">
			<div class="recent">
				{#if feed}
					<Bloc id="table-jets" title="Jets de la séance" resume={[lastRoll]} empty="Aucun jet pour l’instant">
						<div class="rolls-list"><RollLog {feed} removable={isMj} nameOf={isMj ? nameOf : undefined} /></div>
					</Bloc>
				{/if}
				<JournalBlock entries={journal} {members} href={journalHref} />
			</div>
			<QuestBlock tableId={table.id} code={table.code} {me} {isMj} readonly={archived} bind:quest bind:steps={questSteps} {nameOf} onchanged={() => live?.pingQuest()} />
			<!-- Liens et Liens du Destin : pour le MJ seulement. -->
			{#if isMj}<LinksBlock {characters} />{/if}
		</div>

		{#if wins.has('initiative') && initiative?.track && !archived}
			<InitiativePlayer track={initiative.track} mine={myIds} top={wins.top} bottom={16} onclose={() => wins.close('initiative')} />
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
		font-size: 0.875rem;
	}
	.dot {
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 6px;
		border-radius: 50%;
		background: var(--good);
		box-shadow: 0 0 0 3px color-mix(in srgb, var(--good) 30%, transparent);
	}
	.back {
		flex-basis: 100%;
	}
	.exports {
		flex-basis: 100%;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		margin-top: 8px;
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
		font-size: 0.875rem;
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
		min-width: 80px;
		overflow-wrap: anywhere;
	}
	.btn.small {
		min-height: 40px;
		padding: 0 14px;
		font-size: 0.8125rem;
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
	/* Une longue séance défile dans son bloc, sans repousser le reste de la table. */
	.rolls-list {
		max-height: 420px;
		overflow-y: auto;
	}
	.members li.gm {
		background: none;
		box-shadow: inset 0 0 0 1px var(--acc);
		color: var(--acc2);
	}
	.links {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-self: flex-end;
		margin-left: auto;
	}
	.shared {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
		padding-top: 24px;
	}
	.leave {
		padding-block: 20px;
		border-top: 1px solid var(--line);
	}
	.none {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px 16px;
		padding-top: 12px;
		border-top: 1px solid var(--line);
	}
	.none p {
		margin: 0;
		color: var(--sub);
	}
	.recent {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(420px, 100%), 1fr));
		align-items: start;
		gap: 20px;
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
		font-size: 1.75rem;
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
	@media (max-width: 760px) {
		.page {
			gap: 20px;
			padding-top: 18px;
		}
		.page-head {
			gap: 14px;
		}
		.page-title {
			font-size: 1.875rem;
		}
		.links {
			width: 100%;
			margin: 0;
		}
		.block h2 {
			font-size: 1.5rem;
		}
	}</style>
