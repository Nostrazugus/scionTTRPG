<script module lang="ts">
	/** Dernière fiche ouverte à chaque table, sur cet appareil. */
	const KEY = 'scion-dernier-personnage';
	function readLast(): Record<string, string> {
		try {
			return JSON.parse(localStorage.getItem(KEY) ?? '{}') ?? {};
		} catch {
			return {};
		}
	}
</script>

<script lang="ts">
	import { untrack } from 'svelte';
	import { online } from 'svelte/reactivity/window';
	import { afterNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { account } from '#lib/codex/account.svelte.ts';
	import { characterName, levels, RANG_LABELS } from '#lib/fiche/types.ts';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { countNews } from '#lib/supabase/journal.ts';
	import { countPlayers, getCharacterTable, listMembers, listMyTables, listTableCharacters, type Member, type TableCharacter, type TableRow } from '#lib/supabase/tables.ts';
	import { listSends, watchSends, type Send } from '#lib/supabase/sends.ts';
	import { watchTableRow } from '#lib/supabase/live.ts';
	import { latestCode, renaming, stableCode } from '#lib/table/codes.svelte.ts';
	import Counters from '#lib/table/Counters.svelte';
	import { install } from './install.svelte.ts';
	import { pageMenu } from './pageMenu.svelte.ts';
	import TextSizes from './TextSizes.svelte';
	import ThemeList from './ThemeList.svelte';
	import TurnNotice from './TurnNotice.svelte';

	/** Barre commune : table et personnage en cours, pages, thème et compte. En bas de l'écran sur téléphone. */
	const me = $derived(auth.user?.id ?? '');
	const route = $derived(page.route.id);
	const param = (name: string) => page.url.searchParams.get(name) ?? '';
	const asked = $derived(route === '/table' ? param('code') : param('table'));
	const off = $derived(online.current === false);
	const char = $derived(route === '/fiche' || route === '/codex' ? param('char') : '');

	/* ---------- Tables ---------- */
	let tables: TableRow[] = $state.raw([]);
	let players: Record<string, number> = $state.raw({});
	/** Table d'une fiche ouverte sans table dans l'adresse. */
	let guessed = $state('');
	const table = $derived.by(() => {
		if (route === '/') return undefined;
		const by = (v: string) => (v ? tables.find((t) => stableCode(t.code) === stableCode(v) || t.id === v) : undefined);
		return by(asked) ?? (route === '/codex' ? by(account.tableId) : route === '/fiche' ? by(guessed) : undefined);
	});
	const tableId = $derived(table?.id ?? '');
	const isMj = $derived(!!table && table.created_by === me);

	// Hors connexion, la barre garde ce qu'elle sait déjà.
	const quiet = (e: Error) => console.warn('Barre :', e.message);
	async function readTables(user: string) {
		const list = await listMyTables(user);
		if (user === me) tables = list;
	}
	$effect(() => {
		void [route, asked];
		if (me) readTables(me).catch(quiet);
		else tables = [];
	});
	/* Code changé par le MJ : l'adresse suit, pour rester bonne au prochain chargement. */
	$effect(() => {
		const now = latestCode(asked);
		if (now === asked) return;
		const url = new URL(untrack(() => page.url.href));
		url.searchParams.set(route === '/table' ? 'code' : 'table', now);
		renaming.now = true;
		void goto(`${url.pathname}${url.search}${url.hash}`, { replaceState: true, reset: false }).finally(() => (renaming.now = false));
	});
	/** Réserves, nom, code, MJ et archivage de la table, en direct. */
	const patch = (id: string, row: Partial<TableRow>) => (tables = tables.map((t) => (t.id === id ? { ...t, ...row } : t)));
	$effect(() => {
		if (!tableId) return;
		const id = tableId;
		return watchTableRow(id, (row) => {
			const { momentum, collateraux, name, code, created_by, archived } = row as Partial<TableRow>;
			const sent = { momentum, collateraux, name, code, created_by, archived };
			patch(id, Object.fromEntries(Object.entries(sent).filter(([, v]) => v !== undefined && v !== null)));
		});
	});
	$effect(() => {
		guessed = '';
		if (!me || asked || !char) return;
		const id = char;
		getCharacterTable(id, null).then((t) => id === char && (guessed = t?.id ?? ''), quiet);
	});

	/* ---------- Personnages de la table ---------- */
	let people: TableCharacter[] = $state.raw([]);
	let members: Member[] = $state.raw([]);
	let news = $state(0);
	/** Table à laquelle appartiennent ces listes. */
	let of = $state('');
	async function readPeople(id: string) {
		const [list, who, n] = await Promise.all([listTableCharacters(id), listMembers(id), route === '/journal' ? 0 : countNews(id, me, isMj)]);
		if (id !== tableId) return;
		people = list;
		members = who;
		news = n;
		of = id;
	}
	$effect(() => {
		void [route, char];
		if (!tableId) return void (of = '');
		untrack(() => readPeople(tableId)).catch(quiet);
	});
	function refresh() {
		if (!me) return;
		readTables(me).catch(quiet);
		if (tableId) readPeople(tableId).catch(quiet);
	}

	const listed = $derived(of && of === tableId ? people : []);
	const mine = $derived(listed.filter((c) => c.owner_id === me));
	const others = $derived(listed.filter((c) => c.owner_id !== me));
	/* Ce que le MJ a envoyé à mes personnages et que leur fiche n'a pas encore pris en compte. */
	let sends: Send[] = $state.raw([]);
	const myIds = $derived(mine.map((c) => c.id));
	const plays = $derived(myIds.length > 0);
	$effect(() => {
		if (!plays) return void (sends = []);
		const id = tableId;
		return watchSends({ table: id }, () => listSends({ table: id }).then((l) => id === tableId && (sends = l), quiet));
	});
	const waiting = (c: string) => sends.filter((s) => s.character === c && (s.content.kind === 'condition' ? s.status === 'envoye' : s.status !== 'fini')).length;
	/** Ceux d'un joueur parti n'appellent pas le MJ. */
	const sent = $derived(mine.reduce((n, c) => n + (c.former_owner ? 0 : waiting(c.id)), 0));
	const badge = (id: string) => (id === route ? 0 : id === '/journal' ? news : id === '/fiche' ? sent : 0);
	let last = $state.raw(readLast());
	/** Le MJ garde la dernière fiche vue, quelle qu’elle soit ; un joueur revient toujours à la sienne. */
	const kept = $derived(isMj ? listed : mine);
	$effect(() => {
		if (!kept.some((c) => c.id === char) || last[tableId] === char) return;
		last = { ...last, [tableId]: char };
		try {
			localStorage.setItem(KEY, JSON.stringify(last));
		} catch {
			// Navigation privée : le choix reste le temps de la visite.
		}
	});
	/** Celui de la fiche ouverte, sinon le dernier ouvert à cette table. */
	const current = $derived(listed.find((c) => c.id === char) ?? kept.find((c) => c.id === last[tableId]) ?? mine.find((c) => (c.status ?? 'actif') === 'actif') ?? mine.find((c) => !c.former_owner));
	const who = $derived(current ? characterName(current) : '');
	/** Le Codex parle de ce personnage : ses ✓ et son filtre viennent de sa fiche. */
	$effect(() => {
		account.character = current;
	});

	/* ---------- Adresses ---------- */
	const at = (to: '/fiche' | '/journal' | '/registre' | '/codex', code: string, more = '') => `${resolve(to)}?table=${encodeURIComponent(code)}${more}`;
	const tableHref = (code: string) => `${resolve('/table')}?code=${encodeURIComponent(code)}`;
	const sheetHref = (code: string, id: string) => at('/fiche', code, `&char=${encodeURIComponent(id)}`);
	/** Changer de personnage ouvre sa fiche, sauf dans le Codex, qui reste où il est. */
	const pickHref = (code: string, id: string) => (route === '/codex' ? at('/codex', code, `&char=${encodeURIComponent(id)}${page.url.hash}`) : sheetHref(code, id));
	/** Changer de table garde la même page quand elle existe là-bas. */
	function sameHref(t: TableRow) {
		if (route === '/journal') return at('/journal', t.code);
		if (route === '/codex') return at('/codex', t.code, page.url.hash);
		if (route === '/registre' && t.created_by === me) return at('/registre', t.code);
		if (route === '/fiche' && last[t.id]) return sheetHref(t.code, last[t.id]);
		return tableHref(t.code);
	}
	interface Link {
		id: string;
		label: string;
		icon: string;
		/** Vide : la page demande d'abord de choisir un personnage. */
		href: string;
	}
	const ICONS = {
		table: 'M3 9h18M5 9v10M19 9v10M3 9l3-4h12l3 4',
		fiche: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21c0-4.5 3.6-7 8-7s8 2.5 8 7',
		journal: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM9 9h6M9 13h6',
		codex: 'M12 6C10 4.5 7 4 3 4v14c4 0 7 .5 9 2 2-1.5 5-2 9-2V4c-4 0-7 .5-9 2zM12 6v14',
		registre: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z'
	};
	const links = $derived.by<Link[]>(() => {
		if (!table)
			return [
				...(me ? [{ id: '/', label: 'Mes tables', icon: ICONS.table, href: resolve('/') }] : []),
				{ id: '/codex', label: 'Codex', icon: ICONS.codex, href: resolve('/codex') }
			];
		return [
			{ id: '/table', label: 'Table', icon: ICONS.table, href: tableHref(table.code) },
			{ id: '/fiche', label: 'Fiche', icon: ICONS.fiche, href: current ? sheetHref(table.code, current.id) : '' },
			{ id: '/journal', label: 'Journal', icon: ICONS.journal, href: at('/journal', table.code) },
			{ id: '/codex', label: 'Codex', icon: ICONS.codex, href: at('/codex', table.code) },
			...(isMj ? [{ id: '/registre', label: 'Registre', icon: ICONS.registre, href: at('/registre', table.code) }] : [])
		];
	});

	/* ---------- Menus ---------- */
	let bar: HTMLElement | undefined = $state();
	let sheet: HTMLDialogElement | undefined = $state();
	/** Sous son bouton, sans sortir de l'écran. */
	function onbeforetoggle(e: ToggleEvent & { currentTarget: HTMLElement }) {
		if (e.newState !== 'open') return;
		const menu = e.currentTarget;
		const from = bar!.querySelector(`[popovertarget="${menu.id}"]`)!.getBoundingClientRect();
		menu.style.top = `${from.bottom + 8}px`;
		menu.style.left = `${Math.max(12, Math.min(from.left, innerWidth - 372))}px`;
		refresh();
	}
	function openSheet() {
		refresh();
		if (tables.length) countPlayers(tables).then((n) => (players = n), quiet);
		sheet?.showModal();
	}
	/** « Fiche » sans personnage : on ouvre la liste. */
	function choose() {
		const menu = document.getElementById('menu-personnage');
		if (menu && innerWidth > 860) menu.showPopover();
		else openSheet();
	}
	afterNavigate(() => {
		if (renaming.now) return;
		for (const m of bar?.querySelectorAll<HTMLElement>(':popover-open') ?? []) m.hidePopover();
		sheet?.close();
	});
	const initial = (name: string) => (name.trim()[0] ?? '?').toUpperCase();
	const rank = (c: TableCharacter) =>
		[RANG_LABELS[c.data?.rangTier ?? ''], ...(c.data ? levels(c.data).filter((l) => l.label === 'Légende').map((l) => `${l.label} ${l.value}`) : [])].filter(Boolean).join(' · ');
	const owner = (c: TableCharacter) => members.find((m) => m.user_id === c.owner_id)?.display_name ?? 'Joueur';
	const count = (t: TableRow) => (players[t.id] === undefined ? '' : ` · ${players[t.id]} ${players[t.id] > 1 ? 'joueurs' : 'joueur'}`);
</script>

<svelte:document onvisibilitychange={() => document.visibilityState === 'visible' && refresh()} />

{#snippet item(href: string, name: string, note: string, on: boolean, letter: string)}
	<li>
		<a class={['choice', { on }]} {href} aria-current={on || undefined}>
			{#if letter}<span class="letter" aria-hidden="true">{letter}</span>{/if}
			<span class="what"><b>{name}</b><small>{note}</small></span>
			{#if on}<span class="check" aria-hidden="true">✓</span>{/if}
		</a>
	</li>
{/snippet}
{#snippet tableList()}
	<h2>Tes tables</h2>
	<ul>
		{#each tables as t (t.id)}
			{@render item(sameHref(t), t.name, `${t.created_by === me ? 'Tu es MJ' : 'Joueur'}${count(t)}${t.archived ? ' · archivée' : ''}`, t.id === tableId, '')}
		{/each}
	</ul>
	<p class="foot">
		<a class="btn" href={resolve('/')}>Toutes mes tables</a>
		<a class="btn" href="{resolve('/')}#rejoindre">Rejoindre une table</a>
	</p>
{/snippet}
{#snippet peopleList()}
	{#if table}
		{#if mine.length}
			<h2>Tes personnages</h2>
			<ul>{#each mine as c (c.id)}{@render item(pickHref(table.code, c.id), characterName(c), [rank(c), waiting(c.id) && `${waiting(c.id)} envoi${waiting(c.id) > 1 ? 's' : ''} du MJ`].filter(Boolean).join(' · '), c.id === current?.id, initial(characterName(c)))}{/each}</ul>
		{:else if !isMj}<p class="none">Tu n’as pas encore de personnage à cette table. <a href={tableHref(table.code)}>Crée-le depuis la Table.</a></p>{/if}
		{#if others.length}
			<h2>{isMj ? 'Les personnages des joueurs' : 'Le reste du groupe'}</h2>
			<ul>{#each others as c (c.id)}{@render item(pickHref(table.code, c.id), characterName(c), `${owner(c)} · lecture seule`, c.id === current?.id, initial(characterName(c)))}{/each}</ul>
		{:else if isMj && !mine.length}<p class="none">Aucun personnage à cette table pour l’instant.</p>{/if}
	{/if}
{/snippet}
{#snippet user()}
	<p class="user"><b>{auth.displayName}</b></p>
	<button type="button" class="btn" onclick={() => auth.signOut()}>Se déconnecter</button>
{/snippet}

{#snippet pools(t: TableRow)}
	<span title="Momentum"><small>Mom<i>entum</i></small><b>{t.momentum ?? 0}</b></span>
	<span class="collat" title="Dés Collatéraux"><small>Coll<i>atéraux</i></small><b>{t.collateraux ?? 0}</b></span>
{/snippet}

{#if table && !table.archived && plays && !isMj}{#key tableId}<TurnNotice table={tableId} mine={myIds} spoken={route === '/journal' || route === '/codex'} sheet={(c) => sheetHref(table.code, c)} />{/key}{/if}

<header class={['bar', { stay: route === '/fiche' }]} bind:this={bar}>
	<div class="side">
		<a class={['home', { alone: !table }]} href={resolve('/')}>Scion</a>
		{#if table}
			<button type="button" class="pick wide" popovertarget="menu-table" onclick={() => countPlayers(tables).then((n) => (players = n), quiet)}><span><small>Table</small><span class="name">{table.name}</span></span><i aria-hidden="true">⌄</i></button>
			<button type="button" class="pick wide" popovertarget="menu-personnage"><span><small>Personnage</small><span class="name">{who || 'Choisir une fiche'}</span></span><i aria-hidden="true">⌄</i></button>
			<button type="button" class="now" aria-haspopup="dialog" aria-label="Changer de personnage ou de table : {who || auth.displayName}, {table.name}" onclick={openSheet}>
				<span class="letter">{initial(who || auth.displayName)}</span>
				<span><span class="name">{who || (isMj ? `${auth.displayName}, MJ` : 'Choisir une fiche')} <i aria-hidden="true">⌄</i></span><small class={{ off }}>{off ? 'Hors ligne' : table.name}</small></span>
			</button>
		{/if}
	</div>
	<nav aria-label="Pages">
		{#each links as l (l.id)}
			{#snippet inside()}
				<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d={l.icon} /></svg>
				{l.label}
				{const n = $derived(badge(l.id))}
				{#if n}<span class="news" aria-label="{n} {n > 1 ? 'nouveautés' : 'nouveauté'}">{n}</span>{/if}
			{/snippet}
			{#if l.href}<a href={l.href} class={{ on: l.id === route }} aria-current={l.id === route ? 'page' : undefined}>{@render inside()}</a>
			{:else}<button type="button" class={{ on: l.id === route }} aria-haspopup="true" onclick={choose}>{@render inside()}</button>{/if}
		{/each}
	</nav>
	<div class="side end">
		{#if off}<span class={['off', 'chip', { wide: table }]} role="status" title="Pas de connexion : ce que tu vois peut dater.">Hors ligne</span>{/if}
		{#if table}
			{const spoken = $derived(`Momentum ${table.momentum ?? 0}, Dés Collatéraux ${table.collateraux ?? 0}`)}
			{#if isMj && !table.archived}<button type="button" class="pools" popovertarget="menu-reserves" aria-label="{spoken}. Modifier">{@render pools(table)}</button>
			{:else}<div class="pools" role="group" aria-label={spoken}>{@render pools(table)}</div>{/if}
		{/if}
		{#if auth.ready && !me}<a class="btn" href={resolve('/')}>Se connecter</a>{/if}
		<button type="button" class={['round', { wide: me }]} popovertarget="menu-theme" aria-label="Thème et taille du texte" title="Thème et taille du texte">
			<svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M10 2a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
		</button>
		{#if me}
			<button type="button" class="account wide" popovertarget="menu-compte" aria-label="Mon compte" title="Mon compte"><span class="letter">{initial(auth.displayName)}</span></button>
			<button type="button" class="more" popovertarget="menu-plus" aria-label={pageMenu.items ? `${pageMenu.title}, thème, taille du texte et compte` : 'Thème, taille du texte et compte'}>⋯</button>
		{/if}
	</div>

	<div popover class="menu" id="menu-table" {onbeforetoggle}>{@render tableList()}</div>
	<div popover class="menu" id="menu-personnage" {onbeforetoggle}>{@render peopleList()}</div>
	<div popover class="menu" id="menu-reserves" {onbeforetoggle}>
		{#if table && isMj}{#key table.id}<Counters {table} editable onsaved={(key, value) => patch(tableId, { [key]: value })} />{/key}{/if}
	</div>
	<div popover class="menu" id="menu-theme" {onbeforetoggle}><h2>Thème</h2><ThemeList /><h2>Taille du texte</h2><TextSizes /></div>
	<div popover class="menu small" id="menu-compte" {onbeforetoggle}>{@render user()}</div>
	<div popover class="menu" id="menu-plus" {onbeforetoggle}>{#if pageMenu.items}<h2>{pageMenu.title}</h2><div class="own">{@render pageMenu.items()}</div><hr />{/if}<h2>Thème</h2><ThemeList /><h2>Taille du texte</h2><TextSizes />
		{#if install.ready}<h2>Sur ton téléphone</h2><button type="button" class="btn install" onclick={() => install.run()}>Installer Scion</button>
		{:else if install.byHand}<h2>Sur ton téléphone</h2><p class="none">Pour l’icône et le plein écran : bouton Partager de Safari, puis « Sur l’écran d’accueil ».</p>{/if}
		<hr />{@render user()}</div>

	<!-- Un clic sur le fond, hors du volet, le ferme. -->
	<dialog bind:this={sheet} aria-labelledby="changer" onclick={(e) => e.target === sheet && sheet?.close()}>
		<div class="volet">
			<p class="heading" id="changer">Changer <button type="button" class="btn close" onclick={() => sheet?.close()}>Fermer</button></p>
			{@render peopleList()}
			{@render tableList()}
		</div>
	</dialog>
</header>

<style>
	.bar {
		position: sticky;
		top: 0;
		z-index: 22;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		height: 60px;
		padding: 0 24px;
		background: var(--panel);
		border-bottom: 1px solid var(--line);
		view-transition-name: barre;
	}
	.side {
		flex: 1 1 0;
		display: flex;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}
	.end {
		flex: 0 0 auto;
		gap: 8px;
	}
	.home {
		flex-shrink: 0;
		font: 400 1.5rem var(--disp);
		color: var(--acc2);
		text-decoration: none;
	}
	small {
		font-size: 0.75rem;
		line-height: 1.3;
		color: var(--muted);
	}
	i {
		font-style: normal;
		color: var(--sub);
	}
	.pick,
	.now {
		display: flex;
		align-items: center;
		gap: 10px;
		min-width: 0;
		max-width: 260px;
		min-height: 44px;
		padding: 0 12px;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--text);
		text-align: left;
		cursor: pointer;
		transition: border-color 0.2s;
	}
	.pick:hover {
		border-color: var(--acc);
	}
	:is(.pick, .now) > span:not(.letter) {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.name,
	.now small {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		font-size: 0.9375rem;
		line-height: 1.3;
	}
	.now small {
		font-size: 0.75rem;
		color: var(--sub);
	}
	.now,
	.more {
		display: none;
	}
	nav {
		display: flex;
	}
	nav :is(a, button) {
		position: relative;
		display: flex;
		align-items: center;
		gap: 8px;
		height: 60px;
		padding: 2px 14px 0;
		border: 0;
		border-bottom: 2px solid transparent;
		background: none;
		color: var(--sub);
		font: 400 0.9375rem var(--body);
		text-decoration: none;
		cursor: pointer;
		transition: color 0.2s;
	}
	nav :is(a, button):hover {
		color: var(--text);
	}
	nav .on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	nav svg {
		display: none;
	}
	.news {
		padding: 1px 7px;
		border-radius: 999px;
		background: var(--acc);
		color: var(--onacc);
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.5;
	}
	.off,
	.now .off {
		color: var(--bad);
		font-weight: 600;
	}
	.chip {
		padding: 4px 12px;
		border: 1px solid currentColor;
		border-radius: 999px;
		font-size: 0.8125rem;
		white-space: nowrap;
	}
	.pools {
		display: flex;
		align-items: center;
		min-height: 44px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--text);
		transition: border-color 0.2s;
	}
	button.pools {
		cursor: pointer;
	}
	button.pools:hover {
		border-color: var(--acc);
	}
	.pools span {
		display: flex;
		flex-direction: column;
		align-items: center;
		padding: 0 10px;
	}
	.pools span + span {
		border-left: 1px solid var(--line);
	}
	.pools i {
		color: inherit;
	}
	.pools b {
		font-size: 1rem;
		font-weight: 600;
		line-height: 1.25;
		font-variant-numeric: tabular-nums;
		color: var(--acc);
	}
	.pools .collat b {
		color: var(--bad);
	}
	.round,
	.account,
	.more {
		width: 44px;
		height: 44px;
		padding: 0;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: none;
		color: var(--acc);
		cursor: pointer;
	}
	.round {
		display: grid;
		place-items: center;
	}
	.round:hover {
		border-color: var(--acc);
	}
	.account,
	.more {
		border: 0;
	}
	.more {
		color: var(--sub);
		font-size: 1.25rem;
	}
	.letter {
		flex-shrink: 0;
		display: grid;
		place-items: center;
		width: 40px;
		height: 40px;
		border-radius: 12px;
		background: var(--line);
		color: var(--text);
		font-size: 0.875rem;
	}
	.account .letter {
		border-radius: 50%;
	}

	/* ---------- Menus ---------- */
	.menu {
		position: fixed;
		inset: auto;
		width: min(360px, calc(100vw - 24px));
		max-height: calc(100dvh - 90px);
		margin: 0;
		padding: 12px;
		overflow-y: auto;
		border: 1px solid var(--line2);
		border-radius: 18px;
		background: var(--panel);
		color: var(--text);
		box-shadow: 0 18px 60px rgb(0 0 0 / 0.6);
		animation: menu 0.25s var(--ease-out);
	}
	.own {
		padding: 0 0 4px;
	}
	.menu.small {
		width: 260px;
	}
	@keyframes menu {
		from {
			opacity: 0;
			transform: translateY(-8px);
		}
	}
	h2 {
		padding: 8px 12px 4px;
		font: 600 0.8125rem/1.4 var(--body);
		color: var(--acc2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.choice {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 6px 12px;
		border-radius: 12px;
		color: var(--text);
		text-decoration: none;
	}
	.choice:hover,
	.choice.on {
		background: var(--chip);
	}
	.what {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		overflow-wrap: anywhere;
	}
	b {
		font-size: 0.9375rem;
		font-weight: 500;
		line-height: 1.4;
	}
	.what small {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.check {
		color: var(--acc);
	}
	.foot {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin: 8px 0 0;
		padding: 12px 4px 4px;
		border-top: 1px solid var(--line);
	}
	.foot .btn {
		padding-inline: 14px;
		font-size: 0.875rem;
	}
	.none,
	.user {
		margin: 0;
		padding: 8px 12px;
		font-size: 0.9375rem;
		line-height: 1.5;
		color: var(--sub);
	}
	.user b {
		color: var(--text);
	}
	.none a {
		color: var(--acc2);
	}
	hr {
		height: 1px;
		margin: 12px 0;
		border: 0;
		background: var(--line);
	}
	dialog {
		width: 100%;
		max-width: none;
		max-height: 88dvh;
		margin: auto 0 0;
		padding: 0;
		border: 0;
		border-top: 1px solid var(--line2);
		border-radius: 22px 22px 0 0;
		background: var(--panel);
		color: var(--text);
	}
	dialog[open] {
		animation: volet 0.35s var(--ease-out);
	}
	dialog::backdrop {
		background: rgb(0 0 0 / 0.6);
	}
	@keyframes volet {
		from {
			transform: translateY(60px);
			opacity: 0;
		}
	}
	.volet {
		padding: 16px 12px max(20px, env(safe-area-inset-bottom));
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: 0;
		padding: 0 4px 4px 12px;
		font: 400 1.5rem var(--disp);
	}
	.close {
		font: 500 0.9375rem var(--body);
	}

	@media (max-width: 1200px) {
		.pools i {
			display: none;
		}
	}
	@media (max-width: 1080px) {
		.bar {
			gap: 8px;
			padding: 0 12px;
		}
		nav :is(a, button) {
			padding-inline: 9px;
		}
	}
	/* Téléphone et petite tablette : une ligne en haut, les pages en bas, sous le pouce. */
	@media (max-width: 860px) {
		.bar {
			position: static;
			view-transition-name: none;
		}
		/* Sur la fiche, le nom et les réserves restent au-dessus des onglets. */
		.stay {
			position: sticky;
		}
		.wide,
		.home:not(.alone) {
			display: none;
		}
		.now,
		.more {
			display: flex;
			align-items: center;
			justify-content: center;
		}
		.now {
			max-width: 100%;
			padding: 0;
			border: 0;
		}
		nav {
			position: fixed;
			z-index: 22;
			inset: auto 0 0;
			height: var(--nav-h);
			padding: 0 4px env(safe-area-inset-bottom);
			background: var(--panel);
			border-top: 1px solid var(--line);
			view-transition-name: barre;
		}
		nav :is(a, button) {
			flex: 1;
			flex-direction: column;
			justify-content: center;
			gap: 3px;
			height: 60px;
			padding: 0;
			border: 0;
			font-size: 0.75rem;
		}
		nav .on {
			font-weight: 600;
		}
		nav svg {
			display: block;
		}
		.news {
			position: absolute;
			top: 3px;
			left: calc(50% + 6px);
			font-size: 0.6875rem;
		}
	}
	/* Téléphone à l'horizontale : les pages reviennent dans la barre du haut, la seule. */
	@media (max-width: 860px) and (max-height: 480px) and (orientation: landscape) {
		.bar {
			position: sticky;
			height: 52px;
		}
		.now {
			max-width: 180px;
		}
		nav {
			position: static;
			height: auto;
			padding: 0;
			border: 0;
			background: none;
		}
		nav :is(a, button) {
			flex: none;
			height: 52px;
			min-width: 58px;
			padding: 0 6px;
			gap: 1px;
		}
		nav svg {
			width: 20px;
			height: 20px;
		}
		nav .on {
			box-shadow: inset 0 -2px var(--acc);
		}
	}
	@media print {
		.bar {
			display: none;
		}
	}
</style>
