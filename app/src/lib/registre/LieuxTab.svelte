<script lang="ts">
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import { getRemover } from '#lib/undoing.svelte.ts';
	import Images from './Images.svelte';
	import Links from './Links.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import PlacesMap from './PlacesMap.svelte';
	import Remove from './Remove.svelte';
	import RevealTo from './RevealTo.svelte';
	import Rich from './Rich.svelte';
	import SuggestedPlace from './SuggestedPlace.svelte';
	import Split from './Split.svelte';
	import Tags from './Tags.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { moment } from '#lib/journal/journal.ts';
	import { place, TYPES_LIEU } from './registre.ts';

	let { c, id, editing, onedit }: { c: Campaign; id: string; editing: boolean; onedit: (on: boolean) => void } = $props();
	const l = $derived(c.get('lieux', id));
	const remove = getRemover();
	const items = $derived(c.of('lieux').sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true })));
	const suggestion = $derived(l ? undefined : c.suggested.find((s) => s.id === id));
	const zones = $derived([...new Set(c.data.lieux.map((x) => x.zone).filter(Boolean))]);
</script>

{#snippet suggested()}
	<h3>Suggérés par les joueurs · {c.suggested.length}</h3>
	<ul>
		{#each c.suggested as s (s.id)}
			<li><button type="button" class={['suggestion', { on: s.id === id }]} aria-current={s.id === id || undefined} onclick={() => c.go('lieux', s.id)}><span>{s.name}</span><span class="sub">{c.nameOf(s.author_id)} · {moment(s.created_at)}</span></button></li>
		{/each}
	</ul>
{/snippet}

<Split open={!!l || !!suggestion} back="Les lieux" onback={() => c.go('lieux')}>
	{#snippet list()}
		<Listing
			title="Lieux" {items} selected={id} action="Nouveau" empty="Aucun lieu. Crée le premier." onaction={() => c.add('lieux')} onopen={(x) => c.go('lieux', x)}
			picture={(x) => c.portrait(x)}
			first={c.suggested.length ? suggested : undefined}
			modes={[{ label: 'Tous' }, { label: 'Type', group: (i) => c.get('lieux', i.id)?.type || '—' }, { label: 'Zone', group: (i) => c.get('lieux', i.id)?.zone || 'Sans zone' }]}
		/>
	{/snippet}
	{#snippet top()}
		{#if suggestion}<!-- La suggestion montre sa propre carte. -->
		{:else if tray.prefs.sansCarte}
			<button type="button" class="btn quiet" onclick={() => tray.setPref('sansCarte', false)}>Afficher la carte</button>
		{:else}<PlacesMap {c} selected={id} onhide={() => tray.setPref('sansCarte', true)} />{/if}
	{/snippet}
	{#if l}
		{#key l.id}
			{#if editing}
				<section class="card">
					<div class="head"><h2>Lieu</h2><button type="button" class="btn primary" onclick={() => onedit(false)}>Terminé</button></div>
					<div class="two"><Txt label="Nom" bind:value={l.nom} /><Txt label="Zone ou ville" bind:value={l.zone} hints={zones} /></div>
					<Txt label="Type" bind:value={l.type} options={TYPES_LIEU} />
					<Txt label="Description" bind:value={l.description} area />
					<div class="two">
						<Txt label="Ambiance : sons, odeurs, détails" bind:value={l.ambiance} area />
						<Txt label="Résonance mythique" bind:value={l.mythique} area />
						<Txt label="Champ de scène : zones, couverture, dangers" bind:value={l.champ} area />
						<Txt label="Atmosphère" bind:value={l.atmosphere} ph="+1, oppressante" />
					</div>
					<div class="stack"><h3>Images</h3><Images {c} kind="lieux" e={l} editing size={88} /></div>
					<Tags e={l} />
				</section>
				<Remove label="Supprimer le lieu" warn="Les liens qui mènent à lui partent aussi." onremove={() => c.remove('lieux', l.id)} />
			{:else}
				<section class="card">
					<h2 class="title">{l.nom || 'Sans nom'}</h2>
					<div class="row">
						<span class="chip">{l.type}</span>
						{#if l.zone}<span class="chip">{l.zone}</span>{/if}
						{#if l.cache}<span class="chip secret">Inconnu des PJ</span>{/if}
						{#each l.tags as t (t)}<span class="chip">#{t}</span>{/each}
					</div>
					<div class="row">
						<button type="button" class="btn primary" onclick={() => onedit(true)}>Modifier</button>
						{#if !c.archived}<RevealTo {c} kind="lieux" e={l} />{/if}
						<button type="button" class="btn quiet" onclick={() => c.copy('lieux', l.id)}>Copier</button>
						{#if place(l)}<button type="button" class="btn quiet" onclick={() => remove(`la place de « ${l.nom || 'ce lieu'} » sur la carte`, () => (l.lat = l.lng = ''))}>Retirer de la carte</button>{/if}
					</div>
					<Rich {c} text={l.description} />
					<div class="two">
						<Rich {c} label="Ambiance" text={l.ambiance} />
						<Rich {c} label="Résonance mythique" text={l.mythique} />
						<Rich {c} label="Champ de scène" text={l.champ} />
						<Rich {c} label="Atmosphère" text={l.atmosphere} />
					</div>
					<Images {c} kind="lieux" e={l} />
				</section>
				<div class="two"><Links {c} id={l.id} /><MjNotes {c} e={l} onwrite={(patch) => Object.assign(l, patch)} /></div>
			{/if}
		{/key}
	{:else if suggestion}
		{#key suggestion.id}<SuggestedPlace {c} s={suggestion} />{/key}
	{:else}
		<p class="info">Choisis un lieu dans la liste ou sur la carte.</p>
	{/if}
</Split>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0 0 8px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.suggestion {
		width: 100%;
		min-height: 44px;
		padding: 10px 12px;
		border: 1px solid var(--line2);
		border-radius: 14px;
		background: none;
		display: flex;
		flex-direction: column;
		gap: 2px;
		text-align: left;
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.suggestion:hover,
	.suggestion.on {
		background: var(--chip);
	}
	.suggestion.on {
		border-color: var(--acc);
	}
	.suggestion .sub {
		font-size: 0.8125rem;
	}
</style>
