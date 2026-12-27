<script lang="ts">
	import { untrack } from 'svelte';
	import '#lib/styles/fiche.css';
	import '#lib/styles/registre.css';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { loadScionData } from '#lib/data/scion-data.ts';
	import type { Die, Setup } from '#lib/fiche/dice.ts';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import { rollFeed } from '#lib/fiche/rolls.svelte.ts';
	import SaveDock from '#lib/fiche/SaveDock.svelte';
	import InitiativeMj from '#lib/initiative/InitiativeMj.svelte';
	import { LiveTrack } from '#lib/initiative/live.svelte.ts';
	import { Campaign } from '#lib/registre/campaign.svelte.ts';
	import DirectTab from '#lib/registre/DirectTab.svelte';
	import HomeTab from '#lib/registre/HomeTab.svelte';
	import LieuxTab from '#lib/registre/LieuxTab.svelte';
	import OutilsTab from '#lib/registre/OutilsTab.svelte';
	import PjTab from '#lib/registre/PjTab.svelte';
	import PnjTab from '#lib/registre/PnjTab.svelte';
	import QuetesTab from '#lib/registre/QuetesTab.svelte';
	import ScenesTab from '#lib/registre/ScenesTab.svelte';
	import SeancesTab from '#lib/registre/SeancesTab.svelte';
	import Search from '#lib/registre/Search.svelte';
	import Strip from '#lib/registre/Strip.svelte';
	import ToileTab from '#lib/registre/ToileTab.svelte';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { connected } from '#lib/supabase/failure.ts';
	import { watchTableRow } from '#lib/supabase/live.ts';
	import { getTableByCode, type TableRow } from '#lib/supabase/tables.ts';
	import { latestCode, renaming, stableCode } from '#lib/table/codes.svelte.ts';
	import MjDice from '#lib/table/MjDice.svelte';
	import MjSends from '#lib/table/MjSends.svelte';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import FloatPanel from '#lib/ui/FloatPanel.svelte';
	import RoundMenu from '#lib/ui/RoundMenu.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import { setRemover } from '#lib/undoing.svelte.ts';
	import SavePill from '#lib/ui/SavePill.svelte';
	import { toasts } from '#lib/ui/toasts.svelte.ts';
	import { Windows } from '#lib/ui/windows.svelte.ts';

	const TABS = [
		{ id: 'accueil', label: 'Accueil' },
		{ id: 'direct', label: 'En direct' },
		{ id: 'seances', label: 'Séances' },
		{ id: 'scenes', label: 'Scènes' },
		{ id: 'quetes', label: 'Quêtes' },
		{ id: 'pj', label: 'PJ' },
		{ id: 'pnj', label: 'PNJ' },
		{ id: 'lieux', label: 'Lieux' },
		{ id: 'toile', label: 'Toile' },
		{ id: 'outils', label: 'Outils' }
	];

	/** Le nombre de lieux suggérés qui attendent, sur l'onglet Lieux. */
	const tabs = $derived(TABS.map((t) => (t.id === 'lieux' && c?.suggested.length ? { ...t, badge: c.suggested.length } : t)));

	const code = $derived(stableCode(page.url.searchParams.get('table') ?? ''));
	const link = $derived(encodeURIComponent(latestCode(code)));
	const wanted = $derived(page.url.searchParams.get('vue') ?? '');
	const known = (v: string) => TABS.some((t) => t.id === v);
	/** Sans onglet dans l'adresse : « En direct » pendant un combat, sinon le dernier utilisé. */
	let start = $state('accueil');
	const LAST = 'scion-registre-onglet';
	function lastTab(): string {
		try {
			return localStorage.getItem(LAST) ?? '';
		} catch {
			return '';
		}
	}
	const view = $derived(known(wanted) ? wanted : start);
	const id = $derived(page.url.searchParams.get('id') ?? '');
	const me = $derived(auth.user?.id ?? '');
	/** L'élément en cours de modification. */
	let editing = $state('');

	/** L'onglet et l'élément sont dans l'adresse : « Précédent » y revient. */
	function go(to: string, item = '', edit = false) {
		editing = edit ? item : '';
		try {
			localStorage.setItem(LAST, to);
		} catch {
			// Navigation privée : il s'ouvrira sur l'Accueil.
		}
		const url = new URL(page.url.href);
		url.searchParams.set('vue', to);
		if (item) url.searchParams.set('id', item);
		else url.searchParams.delete('id');
		void goto(`${url.pathname}${url.search}`, { reset: false });
	}
	/** Où l'on en était dans chaque liste : sur téléphone, ce qu'on ouvre la remplace, et on y revient ensuite. */
	const left: Record<string, number> = {};
	let before = '';
	beforeNavigate(() => {
		if (renaming.now) return;
		before = id && view;
		if (!id) left[view] = scrollY;
	});
	afterNavigate((nav) => {
		if (renaming.now || nav.from?.route.id !== nav.to?.route.id) return;
		if (!id && before === view && innerWidth <= 760) scrollTo(0, left[view] ?? 0);
		else if ((body?.getBoundingClientRect().top ?? 0) < 0) body!.scrollIntoView();
	});

	let c = $state.raw<Campaign | null>(null);
	setRemover(() => c?.editor);
	let status = $state<'loading' | 'ready' | 'missing' | 'refused' | 'error'>('loading');
	let error = $state('');
	let retry = $state(0);
	$effect(() => {
		const [from, user] = [code, me];
		void retry;
		if (!user) return;
		status = 'loading';
		let opened: Campaign | null = null;
		let left = false;
		connected(async () => {
			const table = from ? await getTableByCode(untrack(() => latestCode(from))) : null;
			if (left) return;
			if (!table) return void (status = 'missing');
			// La base refuse aussi : le registre n'est lisible que par le MJ.
			if (table.created_by !== user) return void (status = 'refused');
			const made = await Campaign.open(table, user, new LiveTrack(table.id, true), go, () => wins.show('initiative'));
			await made.initiative.load();
			if (left) return made.editor.close();
			const last = lastTab();
			start = made.initiative.track ? 'direct' : known(last) ? last : 'accueil';
			c = opened = made;
			status = 'ready';
			loadScionData().then((d) => (made.lists = d.lists), () => {});
		}).catch((e: Error) => {
			if (left) return;
			error = e.message;
			status = 'error';
		});
		return () => {
			left = true;
			toasts.settle();
			c = null;
			opened?.editor.close();
		};
	});
	$effect(() => c?.editor.watch());
	$effect(() => c?.follow());
	$effect(() => c?.group.follow());
	$effect(() => c?.initiative.start());
	const tableId = $derived(c?.table.id);
	$effect(() => {
		if (!tableId) return;
		return watchTableRow(tableId, (row) => {
			const { momentum, collateraux, name, code, archived } = row as Partial<TableRow>;
			if (c) c.table = { ...c.table, momentum: momentum ?? c.table.momentum, collateraux: collateraux ?? c.table.collateraux, name: name ?? c.table.name, code: code ?? c.table.code, archived: archived ?? c.table.archived };
		});
	});
	const feed = $derived(tableId ? rollFeed(tableId) : null);
	$effect(() => feed?.start());

	let strip: HTMLElement | undefined = $state();
	let body: HTMLElement | undefined = $state();
	const wins = new Windows({ des: 420, envois: 480, initiative: 420 }, () => strip);

	const journalHref = $derived(`${resolve('/journal')}?table=${link}`);
	const sheetHref = (char: string) => `${resolve('/fiche')}?table=${link}&char=${encodeURIComponent(char)}`;
	const people = $derived(c ? c.active.map((p) => ({ id: p.id, name: p.name, player: p.player })) : []);
	function rollNpc(character: string, dice: Die[], setup: Setup) {
		void feed?.send({ id: crypto.randomUUID(), character, title: 'Initiative', label: '', audience: 'mj', viewers: [], at: new Date().toISOString(), dice, setup }).catch(() => {});
	}
	/** L'élément affiché est en cours de modification. */
	const open = $derived(!!id && editing === id && !c?.archived);
	const onedit = (on: boolean) => (editing = on ? id : '');
	const tools = $derived([
		{ id: 'initiative' as const, label: `Initiative${c?.initiative.track ? ` · Round ${c.initiative.track.round}` : ''}` },
		{ id: 'envois' as const, label: 'Envoyer' },
		...(feed ? [{ id: 'des' as const, label: 'Lancer des dés' }] : [])
	]);
</script>

<svelte:window
	onbeforeunload={(e) => c?.editor.unsaved && e.preventDefault()}
	onkeydown={(e) => {
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
			e.preventDefault();
			void c?.editor.save();
		}
	}}
/>
<svelte:head>
	<title>Registre · {c?.data.meta.titre || c?.table.name || 'Scion'}</title>
</svelte:head>

<div class="page reg sheet">
	{#if status === 'loading'}
		<p class="info" aria-busy="true">Ouverture du registre…</p>
	{:else if status !== 'ready' || !c}
		<a class="back" href={code ? `${resolve('/table')}?code=${link}` : resolve('/')}>← Retour</a>
		{#if status === 'refused'}<p class="info">Le registre est réservé au MJ de cette table.</p>
		{:else if status === 'missing'}<p class="info">Cette table est introuvable.</p>
		{:else}<LoadError what="Impossible d’ouvrir le registre" {error} retry={() => retry++} />{/if}
	{:else}
		<header>
			<div class="ident">
				<p class="eyebrow">Registre du MJ</p>
				<h1>{c.data.meta.titre || c.table.name}</h1>
			</div>
			<label class="pick field"><span class="sr">Partie du registre</span><select value={view} onchange={(e) => go(e.currentTarget.value)}>{#each tabs as t (t.id)}<option value={t.id}>{t.label}{'badge' in t ? ` · ${t.badge} à voir` : ''}</option>{/each}</select></label>
			{#if c.archived && !c.editor.unsaved}<p class="chip" role="status">Lecture seule</p>{:else}<SavePill status={c.editor.status} />{/if}
			<Search {c} />
		</header>
		{#if c.archived}<p class="info">Cette table est archivée : le registre est en lecture seule. Tu peux la réactiver dans les réglages de la Table.</p>{/if}
		<div bind:this={strip}>
			<Strip {c}>
				{#if !c.archived}
					{#each tools.toReversed() as t (t.id)}<button type="button" class={['btn', { on: wins.has(t.id) || (t.id === 'initiative' && c.initiative.track) }]} aria-expanded={wins.has(t.id)} onclick={() => wins.toggle(t.id)}>{t.label}</button>{/each}
				{/if}
			</Strip>
		</div>
		<div class="tabs"><AnimatedTabs items={tabs} value={view} label="Parties du registre" variant="underline" idPrefix="registre" panel="registre-panel" onchange={(t) => go(t)} /></div>
		{#if c.missing}<p class="info" role="alert">{c.missing} <button type="button" class="go" onclick={() => c?.reload()}>Réessayer</button></p>{/if}

		<div class="body" role="tabpanel" id="registre-panel" aria-labelledby="registre-{view}" bind:this={body}>
			{#if view === 'accueil'}<HomeTab {c} {sheetHref} />
			{:else if view === 'direct'}<DirectTab {c} {sheetHref} />
			{:else if view === 'seances'}<SeancesTab {c} {id} {journalHref} editing={open} {onedit} />
			{:else if view === 'scenes'}<ScenesTab {c} {id} editing={open} {onedit} />
			{:else if view === 'quetes'}<QuetesTab {c} {id} editing={open} {onedit} />
			{:else if view === 'pj'}<PjTab {c} {id} {sheetHref} {journalHref} />
			{:else if view === 'pnj'}<PnjTab {c} {id} editing={open} {onedit} />
			{:else if view === 'lieux'}<LieuxTab {c} {id} editing={open} {onedit} />
			{:else if view === 'toile'}<ToileTab {c} />
			{:else}<OutilsTab {c} {id} />{/if}
		</div>
	{/if}
</div>

{#if c && status === 'ready'}
	<SaveDock editor={c.editor} what="Ce registre" pill={false} />
	{#if !c.archived}
		<RoundMenu label="Dés, envois et initiative" items={tools.map((t) => ({ label: t.label, run: () => wins.show(t.id) }))} />
		{#if wins.has('envois')}
			<FloatPanel title="Envoyer aux joueurs" what="les envois" width={wins.widths.envois} top={wins.top} bottom={16} right={wins.right('envois')} place={tray.prefs.placeEnvois} onplace={(at) => tray.setPref('placeEnvois', at)} onclose={() => wins.close('envois')}>
				<MjSends tableId={c.table.id} characters={people} />
			</FloatPanel>
		{/if}
		{#if wins.has('des') && feed}
			<FloatPanel title="Lanceur de dés" what="le lanceur" top={wins.top} bottom={16} right={wins.right('des')} place={tray.prefs.placeMj} onplace={(at) => tray.setPref('placeMj', at)} onclose={() => wins.close('des')}>
				<MjDice {feed} players={c.members.filter((m) => m.user_id !== me)} nameOf={c.nameOf} />
			</FloatPanel>
		{/if}
		{#if wins.has('initiative')}
			<FloatPanel title="Initiative" what="l’initiative" top={wins.top} bottom={16} right={wins.right('initiative')} place={tray.prefs.placeInitiative} onplace={(at) => tray.setPref('placeInitiative', at)} onclose={() => wins.close('initiative')}>
				<InitiativeMj tableId={c.table.id} track={c.initiative.track} error={c.initiative.error} characters={people} onchange={(t) => c?.setTrack(t)} onroll={rollNpc} waiting={c.waiting} onwaited={(x) => { if (c) c.waiting = c.waiting.filter((w) => w.id !== x); }} />
			</FloatPanel>
		{/if}
	{/if}
{/if}

<style>
	.page {
		--foot: 96px;
		margin: 0 auto;
		padding: clamp(20px, 3vw, 40px) var(--page-pad) var(--foot);
		gap: 20px;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	.ident {
		margin-right: auto;
		min-width: 0;
	}
	h1 {
		font-size: clamp(1.625rem, 4vw, 2.125rem);
		line-height: 1.2;
		overflow-wrap: anywhere;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	.pick {
		display: none;
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	/* Sur téléphone, une seule ligne : la partie ouverte, l'enregistrement et la recherche. */
	@media (max-width: 760px) {
		.page {
			padding-top: 12px;
			gap: 14px;
		}
		header {
			position: relative;
			flex-wrap: nowrap;
		}
		.tabs {
			display: none;
		}
		.ident {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0 0 0 0);
		}
		.pick {
			flex: 1;
			display: flex;
			min-width: 0;
		}
	}
</style>
