<script lang="ts">
	import { MediaQuery } from 'svelte/reactivity';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import { getRemover } from '#lib/undoing.svelte.ts';
	import Chooser from './Chooser.svelte';
	import EditHead from './EditHead.svelte';
	import Images from './Images.svelte';
	import Links from './Links.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import PlacesMap from './PlacesMap.svelte';
	import RevealTo from './RevealTo.svelte';
	import Rich from './Rich.svelte';
	import SuggestedPlace from './SuggestedPlace.svelte';
	import Split from './Split.svelte';
	import Tags from './Tags.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { moment } from '#lib/journal/journal.ts';
	import { TYPES_LIEU } from '#lib/ui/places.ts';
	import { above, settleZone, within, zonesOf } from './registre.ts';

	let { c, id, editing, onedit }: { c: Campaign; id: string; editing: boolean; onedit: (on: boolean) => void } = $props();
	const l = $derived(c.get('lieux', id));
	const remove = getRemover();
	const items = $derived(c.of('lieux').sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true })));
	const suggestion = $derived(l ? undefined : c.suggested.find((s) => s.id === id));
	const zones = $derived(c.archived ? [] : zonesOf(c.data.lieux));
	const path = $derived(l ? above(c.data.lieux, l.id) : []);
	const inside = $derived(l ? items.flatMap((i) => c.get('lieux', i.id) ?? []).filter((x) => x.dans === l.id) : []);

	/** Sur téléphone, la carte est au-dessus de la liste, et la fiche ouverte la montre à la demande. */
	const phone = new MediaQuery('max-width: 760px');
	let peek = $state(false);
</script>

{#snippet map()}
	{#if tray.prefs.sansCarte}<button type="button" class="btn quiet show" onclick={() => tray.setPref('sansCarte', false)}>Afficher la carte</button>
	{:else}<PlacesMap {c} selected={id} onhide={() => tray.setPref('sansCarte', true)} />{/if}
{/snippet}

{#snippet first()}
	{#if zones.length}
		<div class="zones">
			<h3>Zones à ranger · {zones.length}</h3>
			<p class="sub">« Fait partie de » remplace « Zone ou ville ». Chaque zone devient le lieu qui contient les siens.</p>
			<ul>
				{#each zones as z (z.name)}
					<li class="zone"><span class="stack"><span>{z.name}</span><span class="sub">{z.places.length} {z.places.length > 1 ? 'lieux' : 'lieu'} · {z.into ? 'ce lieu existe déjà' : z.places.some((x) => !x.dans) ? 'lieu à créer' : 'deviendra une étiquette'}</span></span><button type="button" class="btn" aria-label="Ranger la zone {z.name}" onclick={() => remove(`la zone « ${z.name} »`, () => settleZone(c.data, z.name), 'Rangé')}>Ranger</button></li>
				{/each}
			</ul>
		</div>
	{/if}
	{#if c.suggested.length}{@render suggested()}{/if}
{/snippet}

{#snippet suggested()}
	<h3>Suggérés par les joueurs · {c.suggested.length}</h3>
	<ul>
		{#each c.suggested as s (s.id)}
			<li><button type="button" class={['suggestion', { on: s.id === id }]} aria-current={s.id === id || undefined} onclick={() => c.go('lieux', s.id)}><span>{s.name}</span><span class="sub">{c.nameOf(s.author_id)} · {moment(s.created_at)}</span></button></li>
		{/each}
	</ul>
{/snippet}

<Split open={!!l || !!suggestion} back="Les lieux" onback={() => c.go('lieux')}>
	{#snippet beside()}
		{#if l && (c.placeOf(l) || !c.archived)}<button type="button" class="btn quiet" aria-expanded={peek} onclick={() => (peek = !peek)}>{peek ? 'Masquer la carte' : c.placeOf(l) ? 'Voir sur la carte' : 'Placer sur la carte'}</button>{/if}
	{/snippet}
	{#snippet list()}
		{#if phone.current && !l && !suggestion}{@render map()}{/if}
		<Listing
			title="Lieux" {items} selected={id} action={!c.archived && 'Nouveau'} empty="Aucun lieu.{c.archived ? '' : ' Crée le premier.'}" onaction={() => c.add('lieux')} onopen={(x) => c.go('lieux', x)}
			picture={(x) => c.portrait(x)}
			first={c.suggested.length || zones.length ? first : undefined}
			reveal={{ c, kind: 'lieux' }}
			modes={[{ label: 'Tous', parent: (i) => c.get('lieux', i.id)?.dans }, { label: 'Type', group: (i) => c.get('lieux', i.id)?.type || '—' }]}
		/>
	{/snippet}
	{#if phone.current && l && peek}<PlacesMap {c} selected={id} />{/if}
	{#if l}
		{#key l.id}
			{#if editing}
				<section class="card">
					<EditHead title="Lieu" what="le lieu" warn="Les liens qui mènent à lui partent aussi.{inside.length ? ' Les lieux qu’il contient restent.' : ''}" onremove={() => c.remove('lieux', l.id)} ondone={() => onedit(false)} />
					<div class="two">
						<Txt label="Nom" bind:value={l.nom} />
						<Txt label="Type" bind:value={l.type} options={TYPES_LIEU} />
						<Chooser {c} kinds={['lieux']} label="Fait partie de" value={l.dans} none="Aucun autre lieu" without={within(c.data.lieux, l.id)} onpick={(x) => (l.dans = x)} />
					</div>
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
			{:else}
				<section class="card">
					<div class="head">
						<div class="stack">
							{#if path.length}<nav class="path" aria-label="Fait partie de">{#each path as x (x.id)}<button type="button" class="go" onclick={() => c.go('lieux', x.id)}>{x.nom || 'Sans nom'}</button><span aria-hidden="true">›</span>{/each}<span>{l.nom || 'Sans nom'}</span></nav>{/if}
							<h2 class="title">{l.nom || 'Sans nom'}</h2>
							<div class="row">
								<span class="chip">{l.type}</span>
								{#if l.zone}<span class="chip">{l.zone}</span>{/if}
								{#if l.cache}<span class="chip secret">Inconnu des PJ</span>{/if}
								{#each l.tags as t (t)}<span class="chip">#{t}</span>{/each}
							</div>
						</div>
						{#if !c.archived}<div class="row"><button type="button" class="btn primary" onclick={() => onedit(true)}>Modifier</button><RevealTo {c} kind="lieux" e={l} /></div>{/if}
					</div>
					<Rich {c} text={l.description} />
					{#if [l.ambiance, l.mythique, l.champ, l.atmosphere].some((x) => x.trim())}
						<div class="two">
							<Rich {c} label="Ambiance" text={l.ambiance} />
							<Rich {c} label="Résonance mythique" text={l.mythique} />
							<Rich {c} label="Champ de scène" text={l.champ} />
							<Rich {c} label="Atmosphère" text={l.atmosphere} />
						</div>
					{/if}
					<Images {c} kind="lieux" e={l} />
					{#if !c.archived}<div class="row">
						<button type="button" class="btn quiet" onclick={() => c.copy('lieux', l.id)}>Copier</button>
						{#if c.placeOf(l)}<button type="button" class="btn quiet" onclick={() => remove(`la place de « ${l.nom || 'ce lieu'} » sur la carte`, () => Object.assign(l, c.at(null)))}>Retirer de la carte</button>{/if}
					</div>{/if}
				</section>
				{#if inside.length}
					<section class="card">
						<h2>Dans ce lieu</h2>
						<ul class="lines">
							{#each inside as x (x.id)}
								<li><button type="button" class="child" onclick={() => c.go('lieux', x.id)}><span class="stack"><span>{x.nom || 'Sans nom'}</span><span class="sub">{x.type}</span></span><span aria-hidden="true">›</span></button></li>
							{/each}
						</ul>
					</section>
				{/if}
			{/if}
		{/key}
	{:else if suggestion}
		{#key suggestion.id}<SuggestedPlace {c} s={suggestion} />{/key}
	{:else if items.length}
		<p class="info">Choisis un lieu dans la liste ou sur la carte.</p>
	{/if}
	<!-- Une seule carte pour tous les lieux : elle garde sa vue en passant de l'un à l'autre. Une suggestion montre la sienne. -->
	{#if !phone.current && !suggestion}{@render map()}{/if}
	{#if l && !editing}
		{#key l.id}<div class="two"><Links {c} id={l.id} /><MjNotes {c} e={l} onwrite={(patch) => Object.assign(l, patch)} /></div>{/key}
	{/if}
</Split>

<style>
	.head {
		align-items: flex-start;
	}
	.head > .stack {
		flex: 1 1 280px;
		gap: 10px;
	}
	.path {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		color: var(--sub);
		overflow-wrap: anywhere;
	}
	.zones {
		padding-bottom: 8px;
	}
	.zone {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		overflow-wrap: anywhere;
	}
	.zone .stack {
		gap: 2px;
		min-width: 0;
	}
	.zone .btn {
		flex: none;
	}
	.zone .sub {
		font-size: 0.8125rem;
	}
	.show {
		align-self: flex-start;
	}
	ul:not(.lines) {
		list-style: none;
		margin: 0;
		padding: 0 0 8px;
		display: flex;
		flex-direction: column;
		gap: 4px;
	}
	.lines > li {
		padding: 0;
	}
	.child {
		flex: 1;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		min-height: 44px;
		padding: 10px 0;
		border: 0;
		background: none;
		text-align: left;
		cursor: pointer;
	}
	.child .stack {
		gap: 2px;
	}
	.child:hover {
		color: var(--acc2);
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
