<script lang="ts">
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import ThemePicker from '#lib/ui/ThemePicker.svelte';
	import UserMenu from '#lib/ui/UserMenu.svelte';
	import { visibleFamilies, type FicheSummary } from '#lib/fiche/sections.ts';
	import { characterName, levels, parentage, RANG_LABELS, type CharacterRow } from '#lib/fiche/types.ts';
	import { getCharacter } from '#lib/supabase/characters.ts';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';

	let row = $state<CharacterRow | null>(null);
	let status = $state<'loading' | 'ready' | 'missing' | 'error'>('loading');
	let error = $state('');

	$effect(() => {
		const id = page.url.searchParams.get('char');
		if (!auth.user) return;
		if (!id) {
			status = 'missing';
			return;
		}
		status = 'loading';
		getCharacter(id)
			.then((r) => {
				row = r;
				status = r ? 'ready' : 'missing';
			})
			.catch((e: Error) => {
				error = e.message;
				status = 'error';
			});
	});

	const tableCode = $derived(page.url.searchParams.get('table'));
	const backHref = $derived(tableCode ? `${resolve('/table')}?code=${encodeURIComponent(tableCode)}` : resolve('/'));
	const data = $derived(row?.data ?? {});
	const mine = $derived(!!row && row.owner_id === auth.user?.id);
	const summary: FicheSummary = $derived({
		legendTotal: Number(data.legendTotal) || 0,
		heritierDraconique: !!data.heritierDraconique,
		rangTier: data.rangTier ?? ''
	});
	const subtitle = $derived(
		[RANG_LABELS[summary.rangTier], data.pantheon, parentage(data), ...levels(data).map((l) => `${l.label} ${l.value}`)]
			.filter(Boolean)
			.join(' · ')
	);

	const families = $derived(visibleFamilies(summary));
	let familyId = $state('personnage');
	let sectionId = $state('legende');
	let direction = $state(1);

	const family = $derived(families.find((f) => f.id === familyId) ?? families[0]);
	const section = $derived(family.sections.find((s) => s.id === sectionId) ?? family.sections[0]);

	function onFamily(id: string) {
		const before = families.findIndex((f) => f.id === familyId);
		const after = families.findIndex((f) => f.id === id);
		direction = after >= before ? 1 : -1;
		familyId = id;
		sectionId = families[after].sections[0].id;
	}

	$effect(() => {
		// Si la section affichée disparaît (ex. Légende qui baisse), on revient à la première de la famille.
		if (section && section.id !== sectionId) sectionId = section.id;
	});
</script>

<svelte:head>
	<title>Fiche de personnage · Scion</title>
</svelte:head>

{#if status !== 'ready' || !row}
	<div class="page">
		<a class="back" href={backHref}>← {tableCode ? 'Retour à la table' : 'Mes tables'}</a>
		<p class="info" aria-busy={status === 'loading'}>
			{#if status === 'loading'}Chargement de la fiche…{:else if status === 'error'}Impossible de charger la fiche : {error}{:else}Ce personnage est introuvable, ou tu n'y as pas accès.{/if}
		</p>
	</div>
{:else}
<div class="page">
	<a class="back" href={backHref}>← {tableCode ? 'Retour à la table' : 'Mes tables'}</a>
	<header class="hero">
		<div class="legend-ring" aria-hidden="true">
			<span>{summary.legendTotal}</span>
		</div>
		<div class="ident">
			<p class="eyebrow">{mine ? 'Ma fiche · lecture seule pour l’instant' : 'Consultation'}</p>
			<h1>{characterName(row)}</h1>
			<p class="sub">{subtitle}</p>
		</div>
		<div class="tools">
			<UserMenu />
			<ThemePicker />
		</div>
	</header>

	<nav class="nav" aria-label="Sections de la fiche">
		<AnimatedTabs items={families} value={familyId} label="Familles de sections" idPrefix="famille" onchange={onFamily} />
		<AnimatedTabs
			items={family.sections}
			bind:value={sectionId}
			label="Sections de {family.label}"
			variant="underline"
			idPrefix="section"
		/>
	</nav>

	<div id="section-panel" role="tabpanel" aria-labelledby="section-{section.id}">
		{#key section.id}
			<section class="panel">
				<h2>{section.label}</h2>
				<p>Cette section sera reprise de la fiche actuelle, avec les mêmes champs et calculs.</p>
			</section>
		{/key}
	</div>
</div>
{/if}

<style>
	.page {
		max-width: 1280px;
		margin: 0 auto;
		padding: clamp(24px, 5vw, 56px) clamp(16px, 5vw, 72px);
		display: flex;
		flex-direction: column;
		gap: 32px;
	}
	.back {
		align-self: flex-start;
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--sub);
		text-decoration: none;
		font-size: 14px;
	}
	.back:hover {
		color: var(--text);
	}
	.info {
		margin: 0;
		color: var(--sub);
		font-size: 17px;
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
	.eyebrow {
		margin: 0;
		font-size: 13px;
		font-weight: 500;
		letter-spacing: 0.18em;
		text-transform: uppercase;
		color: var(--acc);
	}
	h1 {
		font-size: clamp(36px, 6vw, 58px);
		line-height: 1.05;
		color: var(--text);
	}
	.sub {
		margin: 0;
		font-size: 17px;
		color: var(--sub);
	}
	.tools {
		margin-left: auto;
		align-self: flex-start;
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
		background: color-mix(in srgb, var(--panel) 85%, transparent);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		padding: 32px;
		display: flex;
		flex-direction: column;
		gap: 14px;
		animation: focus 0.6s var(--ease-out) both;
	}
	.panel h2 {
		font-size: 26px;
		color: var(--acc2);
	}
	.panel p {
		margin: 0;
		font-size: 17px;
		line-height: 1.6;
		color: var(--text2);
	}
	@keyframes focus {
		from {
			opacity: 0;
			filter: blur(10px);
			transform: scale(0.96);
		}
	}
</style>
