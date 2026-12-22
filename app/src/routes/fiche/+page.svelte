<script lang="ts">
	import { untrack } from 'svelte';
	import '#lib/styles/fiche.css';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import { loadScionData, type ScionData } from '#lib/data/scion-data.ts';
	import AttributsSection from '#lib/fiche/AttributsSection.svelte';
	import CheminsSection from '#lib/fiche/CheminsSection.svelte';
	import ConditionsSection from '#lib/fiche/ConditionsSection.svelte';
	import FileActions from '#lib/fiche/FileActions.svelte';
	import IdentitySection from '#lib/fiche/IdentitySection.svelte';
	import LegendeSection from '#lib/fiche/LegendeSection.svelte';
	import TableReserves from '#lib/fiche/TableReserves.svelte';
	import Checks from '#lib/fiche/Checks.svelte';
	import { checks } from '#lib/fiche/checks.ts';
	import CodexFloat from '#lib/codex/CodexFloat.svelte';
	import { codexFloat, toFloat } from '#lib/codex/float.svelte.ts';
	import { codexLinks } from '#lib/fiche/codexLinks.svelte.ts';
	import Portrait from '#lib/fiche/Portrait.svelte';
	import SaveDock from '#lib/fiche/SaveDock.svelte';
	import CascadesSection from '#lib/fiche/CascadesSection.svelte';
	import DomainesSection from '#lib/fiche/DomainesSection.svelte';
	import DominionSection from '#lib/fiche/DominionSection.svelte';
	import MagiesSection from '#lib/fiche/MagiesSection.svelte';
	import MiraclesSection from '#lib/fiche/MiraclesSection.svelte';
	import CombatSection from '#lib/fiche/CombatSection.svelte';
	import LoreSection from '#lib/fiche/LoreSection.svelte';
	import PrivilegesSection from '#lib/fiche/PrivilegesSection.svelte';
	import { PRIVILEGES } from '#lib/fiche/privileges.ts';
	import type { PrivilegeKind } from '#lib/fiche/sheet.ts';
	import RituelsSection from '#lib/fiche/RituelsSection.svelte';
	import SpheresSection from '#lib/fiche/SpheresSection.svelte';
	import TalentsSection from '#lib/fiche/TalentsSection.svelte';
	import TechniquesSection from '#lib/fiche/TechniquesSection.svelte';
	import TransformationsSection from '#lib/fiche/TransformationsSection.svelte';
	import DicePanel from '#lib/fiche/DicePanel.svelte';
	import InitiativePlayer from '#lib/initiative/InitiativePlayer.svelte';
	import InitiativeTab from '#lib/initiative/InitiativeTab.svelte';
	import { LiveTrack } from '#lib/initiative/live.svelte.ts';
	import SessionView from '#lib/fiche/SessionView.svelte';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import { SheetEditor } from '#lib/fiche/editor.svelte.ts';
	import { Inbox } from '#lib/fiche/inbox.svelte.ts';
	import InboxAlerts from '#lib/fiche/InboxAlerts.svelte';
	import { keepCopy, readCopy } from '#lib/fiche/offline.ts';
	import { relativeTime } from '#lib/time.ts';
	import { blocs, folds } from '#lib/fiche/folds.svelte.ts';
	import { visibleFamilies } from '#lib/fiche/sections.ts';
	import { levels, parentage, RANG_LABELS, type CharacterRow, type FicheData } from '#lib/fiche/types.ts';
	import { getCharacter, getOwnerName } from '#lib/supabase/characters.ts';
	import { watchTableRow } from '#lib/supabase/live.ts';
	import { getCharacterTable, type TableRow } from '#lib/supabase/tables.ts';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	let editor = $state.raw<SheetEditor | null>(null);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let error = $state('');
	let ownerName = $state('');
	/** Sans réseau : date de la copie affichée, en lecture seule. */
	let copied = $state('');
	/** Relance l'ouverture au retour du réseau. */
	let retry = $state(0);

	const charId = $derived(page.url.searchParams.get('char'));
	// L'identifiant seul : une session renouvelée en cours de route ne doit pas recharger la fiche.
	const userId = $derived(auth.user?.id);

	$effect(() => {
		const id = charId;
		const me = userId;
		void retry;
		if (!me) return;
		if (!id) {
			status = 'missing';
			return;
		}
		// La copie reste affichée pendant qu'on rouvre la vraie fiche.
		if (untrack(() => !copied || editor?.id !== id)) status = 'loading';
		let opened: SheetEditor | null = null;
		let left = false;
		const copy = () => {
			const saved = readCopy(id, me);
			if (!saved) return false;
			editor = opened = new SheetEditor(saved.row, false);
			copied = saved.at;
			ownerName = '';
			status = 'ready';
			return true;
		};
		if (!navigator.onLine && copy()) return () => (left = true);
		getCharacter(id)
			.then((row) => {
				if (left) return;
				if (!row) return void (status = 'missing');
				const mine = row.owner_id === me;
				opened?.close();
				copied = '';
				editor = opened = new SheetEditor(row, mine);
				original = mine ? row : null;
				status = 'ready';
				ownerName = '';
				if (!mine) getOwnerName(row.owner_id).then((n) => (ownerName = n));
			})
			.catch((e: Error) => {
				if (left || copy()) return;
				error = e.message;
				status = 'error';
			});
		return () => {
			left = true;
			opened?.close();
		};
	});
	$effect(() => editor?.watch());
	/** Ma fiche telle que lue en base, sans son contenu à jour. */
	let original: CharacterRow | null = null;
	$effect(() => {
		if (!editor?.editable || editor.status !== 'saved' || original?.id !== editor.id) return;
		keepCopy({ ...original, data: $state.snapshot(editor.data) as FicheData });
	});

	/* Conditions et XP envoyées par le MJ. */
	const inbox = $derived(editor?.editable ? new Inbox(editor) : null);
	$effect(() => inbox?.start());

	// Listes du Codex (Panthéons, Talents, rappels de règles). Sans elles, la fiche reste lisible et modifiable.
	let lists = $state.raw<ScionData['lists']>({});
	let listsMissing = $state(false);
	loadScionData()
		.then((r) => {
			lists = r.lists;
			codexLinks.load(r);
		})
		.catch(() => (listsMissing = true));

	/* Momentum et Dés Collatéraux de la table, en direct. Sans table, la fiche garde les siens. */
	let table = $state<TableRow | null>(null);
	const tableId = $derived(table?.id);
	/* Piste d'initiative de la table. Sur un petit écran, elle et le lanceur ne s'ouvrent pas ensemble. */
	const initiative = $derived(tableId ? new LiveTrack(tableId, false) : null);
	$effect(() => initiative?.start());
	let fighting = $state(false);
	$effect(() => {
		if (!tray.open || innerWidth >= 960) return;
		fighting = false;
		codexFloat.open = false;
	});
	$effect(() => {
		if (!codexFloat.open) return;
		if (innerWidth < 960) tray.open = false;
		if (innerWidth < 1400) fighting = false;
	});
	function openInitiative() {
		fighting = !fighting;
		if (!fighting) return;
		if (innerWidth < 960) tray.open = false;
		if (innerWidth < 1400) codexFloat.open = false;
	}
	$effect(() => () => (codexFloat.open = false));
	/** Côte à côte depuis la droite : le lanceur, l'initiative, le Codex. */
	const beside = $derived((tray.open && editor?.editable ? 436 : 0) + 16);
	const tableCode = $derived(page.url.searchParams.get('table'));
	async function readTable(id: string, code: string | null) {
		const t = await getCharacterTable(id, code).catch(() => undefined);
		// Hors connexion, on garde les dernières valeurs connues.
		if (t !== undefined && editor?.id === id) table = t;
	}
	$effect(() => {
		if (editor) void readTable(editor.id, tableCode);
		return () => (table = null);
	});
	$effect(() => {
		if (!tableId) return;
		return watchTableRow(tableId, (row) => {
			const { momentum, collateraux, name } = row as Partial<TableRow>;
			if (table) table = { ...table, momentum: momentum ?? table.momentum, collateraux: collateraux ?? table.collateraux, name: name ?? table.name };
		});
	});

	function onvisibility() {
		if (document.visibilityState === 'hidden') void editor?.save();
		else {
			void editor?.refresh();
			if (editor) void readTable(editor.id, tableCode);
		}
	}
	function onbeforeunload(e: BeforeUnloadEvent) {
		if (!editor?.editable || !editor.unsaved) return;
		void editor.save();
		e.preventDefault();
	}

	const codexHref = $derived(`${resolve('/codex')}${tableCode ? `?table=${encodeURIComponent(tableCode)}` : ''}`);
	$effect(() => codexLinks.setBase(codexHref));

	const data = $derived(editor?.data);
	const subtitle = $derived(
		data
			? [RANG_LABELS[data.rangTier], data.pantheon, parentage(data), ...levels(data).map((l) => `${l.label} ${l.value}`)].filter(Boolean).join(' · ')
			: ''
	);

	const families = $derived(visibleFamilies(data ?? { legendTotal: 0, heritierDraconique: false, rangTier: '' }));
	let familyId = $state('personnage');
	let sectionId = $state('legende');

	const family = $derived(families.find((f) => f.id === familyId) ?? families[0]);
	const section = $derived(family.sections.find((s) => s.id === sectionId) ?? family.sections[0]);

	function onFamily(id: string) {
		familyId = id;
		sectionId = families.find((f) => f.id === id)!.sections[0].id;
	}
	function goto(id: string) {
		// Les onglets n'existent pas en Mode séance.
		if (tray.prefs.session) tray.setPref('session', false);
		familyId = families.find((f) => f.sections.some((s) => s.id === id))?.id ?? familyId;
		sectionId = id;
	}

	/** Pastille sur l'onglet Conditions, et sur sa famille. */
	const withBadge = <T extends { id: string }>(items: T[], id: string) => items.map((i) => (i.id === id ? { ...i, badge: inbox?.fresh.length } : i));

	/** Onglets dont les lignes se déplient. */
	const FOLDABLE = new Set(['talents', 'cascades', 'sphere-dons', 'dominion', 'miracles', 'magie-draconique', 'transformations-draconiques', 'domaines', 'techniques', 'royaumes', 'combat']);

	$effect(() => {
		// Si la section affichée disparaît (ex. Légende qui baisse), on revient à la première de la famille.
		if (section && section.id !== sectionId) sectionId = section.id;
	});
</script>

<svelte:head>
	<title>{data?.personnage || 'Fiche de personnage'} · Scion</title>
</svelte:head>
<svelte:window {onbeforeunload} ononline={() => (copied ? retry++ : editor?.refresh())} />
<svelte:document onvisibilitychange={onvisibility} />

{#if status !== 'ready' || !editor || !data}
	<div class="page">
		<p class="info" aria-busy={status === 'loading'}>
			{#if status === 'loading'}Chargement de la fiche…{:else if status === 'error'}Impossible de charger la fiche : {error}{:else}Ce personnage est introuvable, ou tu n'y as pas accès.{/if}
		</p>
	</div>
{:else}
	{const locked = $derived(!editor.editable)}
	{const session = $derived(tray.prefs.session)}
	<div class="page">
		{#if copied}<p class="info offline" role="status"><b>Pas de réseau.</b> Voici la copie de ta fiche gardée sur cet appareil ({relativeTime(copied)}), en lecture seule. Elle redeviendra modifiable au retour de la connexion.</p>{/if}
		{#if session}
			<div class="brief">
				<h1>{data.personnage || 'Sans nom'}</h1>
				<p class="sub">{subtitle}</p>
			</div>
			{#if inbox}<InboxAlerts {inbox} ongoto={goto} />{/if}
			<fieldset class="sheet" disabled={locked}><SessionView {editor} {table} /></fieldset>
		{:else}
		<div class="top">
			<header class="hero">
				{#key editor}<Portrait {editor} />{/key}
				<div class="ident">
					<p class="eyebrow">{locked ? `Lecture seule${ownerName ? ` · ${ownerName}` : ''}` : 'Ma fiche'}</p>
					<h1>{data.personnage || 'Sans nom'}</h1>
					<p class="sub">{subtitle}</p>
				</div>
				{#if table}<TableReserves {table} />{/if}
			</header>
			<div class="tools">
				<a class="btn" href={codexHref} onclick={toFloat}>Codex</a>
				<FileActions {editor} />
			</div>
		</div>

		{#if listsMissing}
			<p class="info" role="alert">Les listes du Codex n’ont pas pu être chargées : les menus (Panthéons, Talents…) sont vides, mais tes choix sont conservés. Recharge la page pour réessayer.</p>
		{/if}

		{#if inbox}<InboxAlerts {inbox} ongoto={goto} />{/if}

		<fieldset class="sheet identity" disabled={locked}>
			{#key editor}<IdentitySection {editor} {lists} />{/key}
		</fieldset>

		<nav class="nav" aria-label="Sections de la fiche">
			<AnimatedTabs items={withBadge(families, 'personnage')} value={family.id} label="Familles de sections" idPrefix="famille" onchange={onFamily} />
			<AnimatedTabs items={withBadge(family.sections, 'conditions')} bind:value={sectionId} label="Sections de {family.label}" variant="underline" idPrefix="section" />
		</nav>

		<Checks charId={editor.id} checks={checks(data, lists)} ongoto={goto} />

		<div class="folds">
			{#if FOLDABLE.has(section.id)}
				<button type="button" onclick={() => (folds.all = folds.all === false)}>{folds.all === false ? 'Déplier' : 'Replier'} les descriptions</button>
			{/if}
			<button type="button" onclick={() => blocs.setAll(blocs.allClosed)}>{blocs.allClosed ? 'Tout déplier' : 'Tout replier'}</button>
		</div>

		<div id="section-panel" role="tabpanel" aria-labelledby="section-{section.id}">
			{#key section.id}
				<fieldset class="sheet panel" disabled={locked}>
					{#if section.id === 'legende'}
						<LegendeSection {editor} {lists} {table} />
					{:else if section.id === 'chemins-vocations'}
						<CheminsSection {editor} {lists} />
					{:else if section.id === 'attributs-competences'}
						<AttributsSection {editor} {lists} />
					{:else if section.id === 'conditions'}
						<ConditionsSection {editor} {inbox} ongoto={goto} />
					{:else if section.id === 'cascades'}
						<CascadesSection {editor} {lists} ongoto={goto} />
					{:else if section.id === 'domaines'}
						<DomainesSection {editor} {lists} />
					{:else if section.id === 'dominion'}
						<DominionSection {editor} {lists} ongoto={goto} />
					{:else if section.id === 'magie-draconique'}
						<MagiesSection {editor} {lists} />
					{:else if section.id === 'miracles'}
						<MiraclesSection {editor} {lists} ongoto={goto} />
					{:else if section.id === 'rituels'}
						<RituelsSection {editor} />
					{:else if section.id === 'sphere-dons'}
						<SpheresSection {editor} {lists} ongoto={goto} />
					{:else if section.id === 'talents'}
						<TalentsSection {editor} {lists} ongoto={goto} />
					{:else if section.id === 'techniques'}
						<TechniquesSection {editor} {lists} ongoto={goto} />
					{:else if section.id === 'transformations-draconiques'}
						<TransformationsSection {editor} {lists} />
					{:else if section.id === 'combat'}
						<CombatSection {editor} {lists} codex={codexHref} ongoto={goto} />
					{:else if section.id === 'lore'}
						<LoreSection {editor} />
					{:else if section.id in PRIVILEGES}
						<PrivilegesSection {editor} {lists} kind={section.id as PrivilegeKind} codex={codexHref} ongoto={goto} />
					{/if}
				</fieldset>
			{/key}
		</div>
		{/if}
	</div>
	<div class="bar">
		{#if !locked}<button type="button" class="btn primary" aria-expanded={tray.open} onclick={() => (tray.open = !tray.open)}>Lancer les dés</button>{/if}
		<button type="button" class="btn" onclick={() => { tray.setPref('session', !session); scrollTo({ top: 0 }); }}>{session ? 'Fiche complète' : 'Mode séance'}</button>
		{#if initiative?.track}<InitiativeTab track={initiative.track} mine={[editor.id]} open={fighting} onclick={openInitiative} />{/if}
	</div>
	{#if tray.open && !locked}{#key editor}<DicePanel {editor} {table} />{/key}{/if}
	{#if fighting && initiative?.track}<InitiativePlayer track={initiative.track} mine={[editor.id]} right={beside} onclose={() => (fighting = false)} />{/if}
	{#if codexFloat.open}<CodexFloat codex={codexLinks.codex} {data} table={tableCode ?? ''} href={codexHref} right={beside + (fighting && initiative?.track ? 436 : 0)} />{/if}
	{#snippet imported()}
		<p>Fiche importée.</p>
		<div class="actions">
			<button type="button" class="btn" onclick={() => editor!.undoImport()}>Annuler l’import</button>
			<button type="button" class="btn" onclick={() => (editor!.beforeImport = null)}>D’accord</button>
		</div>
	{/snippet}
	<SaveDock {editor} message={!!editor.beforeImport && imported} />
{/if}

<style>
	.page {
		gap: 28px;
		/* La pastille d'enregistrement ne recouvre jamais le dernier champ. */
		padding-bottom: 110px;
	}
	.top {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 8px 32px;
	}
	.offline {
		padding: 14px 18px;
		border: 1px solid var(--acc);
		border-radius: 14px;
		font-size: 15px;
		line-height: 1.5;
		color: var(--text2);
	}
	.brief {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.brief h1 {
		font-size: clamp(30px, 5vw, 40px);
	}
	.bar {
		position: fixed;
		z-index: 21;
		left: max(16px, env(safe-area-inset-left));
		bottom: calc(max(16px, env(safe-area-inset-bottom)) + var(--nav-h));
		display: flex;
		flex-wrap: wrap-reverse;
		gap: 8px;
		max-width: calc(100vw - 32px);
	}
	.bar :global(.btn) {
		box-shadow: 0 8px 28px rgb(0 0 0 / 0.4);
	}
	.identity {
		gap: 0;
		border-bottom: 1px solid var(--line);
	}
	.hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 24px 32px;
	}
	.ident {
		display: flex;
		flex-direction: column;
		gap: 6px;
		flex: 1 1 260px;
		min-width: 0;
	}
	h1 {
		font-size: clamp(36px, 6vw, 58px);
		line-height: 1.05;
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.sub {
		margin: 0;
		font-size: 17px;
		color: var(--sub);
	}
	.tools {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.nav {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	.folds {
		display: flex;
		flex-wrap: wrap;
		justify-content: flex-end;
		gap: 0 24px;
		margin-block: -16px;
	}
	.folds button {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 14px;
		color: var(--sub);
		cursor: pointer;
	}
	.folds button:hover {
		color: var(--text);
	}
	.panel {
		animation: focus 0.6s var(--ease-out) both;
	}
	@media (max-width: 760px) {
		.top {
			grid-template-columns: minmax(0, 1fr);
		}
		.tools {
			flex-direction: row;
		}
		.tools > :global(.btn) {
			flex: 1;
			padding-inline: 8px;
		}
	}
</style>
