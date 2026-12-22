<script lang="ts">
	import '#lib/styles/fiche.css';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import ThemePicker from '#lib/ui/ThemePicker.svelte';
	import UserMenu from '#lib/ui/UserMenu.svelte';
	import { loadScionData, type ScionData } from '#lib/data/scion-data.ts';
	import AttributsSection from '#lib/fiche/AttributsSection.svelte';
	import CheminsSection from '#lib/fiche/CheminsSection.svelte';
	import ConditionsSection from '#lib/fiche/ConditionsSection.svelte';
	import FileActions from '#lib/fiche/FileActions.svelte';
	import IdentitySection from '#lib/fiche/IdentitySection.svelte';
	import LegendeSection from '#lib/fiche/LegendeSection.svelte';
	import SaveDock from '#lib/fiche/SaveDock.svelte';
	import { SheetEditor } from '#lib/fiche/editor.svelte.ts';
	import { visibleFamilies } from '#lib/fiche/sections.ts';
	import { levels, parentage, RANG_LABELS } from '#lib/fiche/types.ts';
	import { getCharacter, getOwnerName } from '#lib/supabase/characters.ts';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	let editor = $state.raw<SheetEditor | null>(null);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let error = $state('');
	let ownerName = $state('');

	const charId = $derived(page.url.searchParams.get('char'));
	// L'identifiant seul : une session renouvelée en cours de route ne doit pas recharger la fiche.
	const userId = $derived(auth.user?.id);

	$effect(() => {
		const id = charId;
		const me = userId;
		if (!me) return;
		if (!id) {
			status = 'missing';
			return;
		}
		status = 'loading';
		let opened: SheetEditor | null = null;
		let left = false;
		getCharacter(id)
			.then((row) => {
				if (left) return;
				if (!row) return void (status = 'missing');
				const mine = row.owner_id === me;
				editor = opened = new SheetEditor(row, mine);
				openIdentity = mine && !editor.data.rangTier;
				status = 'ready';
				ownerName = '';
				if (!mine) getOwnerName(row.owner_id).then((n) => (ownerName = n));
			})
			.catch((e: Error) => {
				error = e.message;
				status = 'error';
			});
		return () => {
			left = true;
			opened?.close();
		};
	});
	$effect(() => editor?.watch());

	// Listes du Codex (Panthéons, Talents, rappels de règles). Sans elles, la fiche reste lisible et modifiable.
	let lists = $state.raw<ScionData['lists']>({});
	let listsMissing = $state(false);
	loadScionData()
		.then((r) => (lists = r.lists))
		.catch(() => (listsMissing = true));

	function onvisibility() {
		if (document.visibilityState === 'hidden') void editor?.save();
		else void editor?.refresh();
	}
	function onbeforeunload(e: BeforeUnloadEvent) {
		if (!editor?.editable || !editor.unsaved) return;
		void editor.save();
		e.preventDefault();
	}

	const tableCode = $derived(page.url.searchParams.get('table'));
	const backHref = $derived(tableCode ? `${resolve('/table')}?code=${encodeURIComponent(tableCode)}` : resolve('/'));
	const codexHref = $derived(`${resolve('/codex')}${tableCode ? `?table=${encodeURIComponent(tableCode)}` : ''}`);
	const oldSheet = $derived(new URL(`../fiche.html${page.url.search}`, new URL(resolve('/'), page.url.href)).href);

	const data = $derived(editor?.data);
	const subtitle = $derived(
		data
			? [RANG_LABELS[data.rangTier], data.pantheon, parentage(data), ...levels(data).map((l) => `${l.label} ${l.value}`)].filter(Boolean).join(' · ')
			: ''
	);
	let openIdentity = $state(false);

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
		familyId = families.find((f) => f.sections.some((s) => s.id === id))?.id ?? familyId;
		sectionId = id;
	}

	$effect(() => {
		// Si la section affichée disparaît (ex. Légende qui baisse), on revient à la première de la famille.
		if (section && section.id !== sectionId) sectionId = section.id;
	});
</script>

<svelte:head>
	<title>{data?.personnage || 'Fiche de personnage'} · Scion</title>
</svelte:head>
<svelte:window {onbeforeunload} ononline={() => editor?.refresh()} />
<svelte:document onvisibilitychange={onvisibility} />

{#if status !== 'ready' || !editor || !data}
	<div class="page">
		<a class="back" href={backHref}>← {tableCode ? 'Retour à la table' : 'Mes tables'}</a>
		<p class="info" aria-busy={status === 'loading'}>
			{#if status === 'loading'}Chargement de la fiche…{:else if status === 'error'}Impossible de charger la fiche : {error}{:else}Ce personnage est introuvable, ou tu n'y as pas accès.{/if}
		</p>
	</div>
{:else}
	{const locked = $derived(!editor.editable)}
	<div class="page">
		<div class="top">
			<a class="back" href={backHref}>← {tableCode ? 'Retour à la table' : 'Mes tables'}</a>
			<div class="tools">
				<UserMenu />
				<ThemePicker />
			</div>
		</div>
		<header class="hero">
			<div class="legend-ring" aria-hidden="true">
				<span>{data.legendTotal}</span>
			</div>
			<div class="ident">
				<p class="eyebrow">{locked ? `Lecture seule${ownerName ? ` · ${ownerName}` : ''}` : 'Ma fiche'}</p>
				<h1>{data.personnage || 'Sans nom'}</h1>
				<p class="sub">{subtitle}</p>
			</div>
			<div class="actions">
				<a class="btn" href={codexHref}>Codex</a>
				<FileActions {editor} />
			</div>
		</header>

		{#if listsMissing}
			<p class="info" role="alert">Les listes du Codex n’ont pas pu être chargées : les menus (Panthéons, Talents…) sont vides, mais tes choix sont conservés. Recharge la page pour réessayer.</p>
		{/if}

		<details class="identity" bind:open={openIdentity}>
			<summary>Identité et lignées</summary>
			<fieldset class="sheet" disabled={locked}>
				<IdentitySection {editor} {lists} />
			</fieldset>
		</details>

		<nav class="nav" aria-label="Sections de la fiche">
			<AnimatedTabs items={families} value={family.id} label="Familles de sections" idPrefix="famille" onchange={onFamily} />
			<AnimatedTabs items={family.sections} bind:value={sectionId} label="Sections de {family.label}" variant="underline" idPrefix="section" />
		</nav>

		<div id="section-panel" role="tabpanel" aria-labelledby="section-{section.id}">
			{#key section.id}
				<fieldset class="sheet panel" disabled={locked}>
					{#if section.id === 'legende'}
						<LegendeSection {editor} {lists} />
					{:else if section.id === 'chemins-vocations'}
						<CheminsSection {editor} {lists} />
					{:else if section.id === 'attributs-competences'}
						<AttributsSection {editor} />
					{:else if section.id === 'conditions'}
						<ConditionsSection {editor} ongoto={goto} />
					{:else}
						<section class="card">
							<h2>{section.label}</h2>
							<p class="later">
								Pas encore repris ici. Tout ce que contient cette partie est conservé : tu la retrouves dans <a href={oldSheet}>la fiche actuelle</a>.
							</p>
						</section>
					{/if}
				</fieldset>
			{/key}
		</div>
	</div>
	<SaveDock {editor} />
{/if}

<style>
	.page {
		gap: 28px;
		/* La pastille d'enregistrement ne recouvre jamais le dernier champ. */
		padding-bottom: 110px;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		justify-content: space-between;
		gap: 8px 16px;
	}
	.actions {
		margin-left: auto;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.identity {
		border-block: 1px solid var(--line);
	}
	.identity summary {
		min-height: 56px;
		display: flex;
		align-items: center;
		gap: 10px;
		width: fit-content;
		cursor: pointer;
		list-style: none;
		font: 400 20px var(--disp);
		color: var(--acc2);
	}
	.identity summary::-webkit-details-marker {
		display: none;
	}
	.identity summary::before {
		content: '›';
		transition: transform 0.25s;
	}
	.identity[open] summary::before {
		transform: rotate(90deg);
	}
	.identity fieldset {
		padding: 4px 0 24px;
	}
	.hero {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 24px 32px;
	}
	.legend-ring {
		position: relative;
		width: 120px;
		height: 120px;
		flex-shrink: 0;
		border-radius: 50%;
		border: 1px solid var(--dotoff);
		display: grid;
		place-items: center;
	}
	.legend-ring::after {
		content: '';
		position: absolute;
		inset: 14px;
		border-radius: 50%;
		border: 1px dashed var(--line2);
	}
	.legend-ring span {
		font: 400 48px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
	}
	.ident {
		display: flex;
		flex-direction: column;
		gap: 6px;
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
		align-items: flex-end;
		gap: 8px;
	}
	.nav {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	.panel {
		animation: focus 0.6s var(--ease-out) both;
	}
	.later {
		margin: 0;
		max-width: 65ch;
		font-size: 17px;
		line-height: 1.6;
		color: var(--text2);
	}
	.later a {
		color: var(--acc2);
	}
</style>
