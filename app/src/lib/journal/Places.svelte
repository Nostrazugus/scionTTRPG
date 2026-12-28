<script lang="ts">
	import { tick } from 'svelte';
	import type { Reveal } from '#lib/supabase/journal.ts';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import PinMap from '#lib/ui/PinMap.svelte';
	import PlaceLegend from '#lib/ui/PlaceLegend.svelte';
	import { shownType } from '#lib/ui/places.ts';
	import ArticleText from './ArticleText.svelte';
	import { KINDS, longDate, plural } from './journal.ts';
	import type { Journal } from './live.svelte.ts';
	import SuggestPlace from './SuggestPlace.svelte';

	/** La carte des lieux révélés, et ce qui s'y est passé. */
	interface Props {
		j: Journal;
		/** Le lieu choisi, dans l'adresse. */
		asked: string;
		onplace: (id: string) => void;
		onarticle: (id: string) => void;
		onwrite: (r: Reveal) => void;
	}
	let { j, asked, onplace, onarticle, onwrite }: Props = $props();
	const chosen = $derived(j.places.find((r) => r.id === asked));
	/** Sans choix, les derniers révélés se proposent. */
	const latest = $derived(j.reveals.filter((r) => j.placed.includes(r)).slice(0, 6));
	const unplaced = $derived(j.places.filter((r) => !j.placed.includes(r)));
	let wide = $state(true);
	$effect(() => {
		const q = matchMedia('(min-width: 861px)');
		const read = () => (wide = q.matches);
		read();
		q.addEventListener('change', read);
		return () => q.removeEventListener('change', read);
	});
	/** Types masqués depuis la légende. */
	let off = $state<string[]>([]);
	const types = $derived([...new Set(j.placed.map((r) => shownType(r.subtitle)))]);
	const pins = $derived(j.pins(off, asked));
	/** Toutes les frontières montrées, pas seulement celle du lieu choisi. */
	let every = $state(false);
	const areas = $derived(j.areas(asked, every, off));
	let map: PinMap | undefined = $state();
	/** Toucher de nouveau le lieu choisi le referme. */
	const pick = (id: string) => onplace(id === asked ? '' : id);
	async function all() {
		every = !every;
		await tick();
		if (every) map?.seek();
	}
	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'Escape' && asked && !document.querySelector('dialog[open]') && !(e.target as Element).closest?.('input, textarea, select')) onplace('');
	}
	const rings = $derived(j.pins().some((p) => p.ring));
	const articles = $derived(chosen ? j.articlesAt(chosen) : []);
	let suggesting = $state(false);
	let picture = $state<{ path: string; name: string } | null>(null);
</script>

<svelte:window {onkeydown} />
<div class="cols">
	<div class="left">
		<PinMap bind:this={map} look={j.mapStyle} label="Carte des lieux révélés" height="clamp(340px, 62vh, 620px)" {pins} {areas} selected={asked} lift={!wide && !!chosen} onpick={pick} onspot={asked ? () => onplace('') : undefined} />
		{#if rings || types.some(Boolean)}<PlaceLegend {types} bind:off {rings} />{/if}
		{#if j.hasBorders || !j.isMj}
			<div class="row">
				{#if j.hasBorders}<button type="button" class={['btn', every ? 'on' : 'quiet']} aria-pressed={every} onclick={all}>Toutes les frontières</button>{/if}
				{#if !j.isMj}<button type="button" class="btn" onclick={() => (suggesting = true)}>Suggérer un lieu au MJ</button>{/if}
			</div>
		{/if}
	</div>
	{#if chosen}
		<aside class={['card', 'open']} aria-label={chosen.title}>
			<div class="row shut"><span class="sub">Lieu révélé</span><button type="button" class="btn quiet" onclick={() => onplace('')}>Fermer</button></div>
			<div class="top">
				{#if chosen.image}<button type="button" class="see" aria-label="{chosen.title}, voir l’image en grand" onclick={() => (picture = { path: chosen.image!, name: chosen.title })}><Picture path={chosen.image} name={chosen.title} size={84} /></button>{/if}
				<div class="stack"><h2>{chosen.title}</h2>{#if chosen.subtitle}<p class="sub">{chosen.subtitle}</p>{/if}</div>
			</div>
			{#if chosen.body}<ArticleText text={chosen.body} />{/if}
			<p class="sub">Révélé le {longDate(chosen.revealed_at)}{#if !chosen.everyone}, pas à toute la table{/if}{#if !j.placed.includes(chosen)}. Sa place n’est pas connue.{/if}</p>
			<h3>{articles.length ? `Ce qui s’y est passé · ${plural(articles.length, 'article')}` : 'Aucun article n’en parle encore'}</h3>
			{#each articles as a (a.id)}
				<button type="button" class="article" onclick={() => onarticle(a.id)}><span>{a.title || KINDS[a.kind]}</span><span class="sub">{[KINDS[a.kind], j.signature(a), a.session_number !== null && `séance ${a.session_number}`].filter(Boolean).join(' · ')}</span></button>
			{/each}
			<div class="row"><button type="button" class="btn" onclick={() => onwrite(chosen)}>Raconter ce lieu</button></div>
		</aside>
	{:else if latest.length}
		<aside class="card" aria-label="Aucun lieu choisi">
			<p class="sub">Touche un lieu sur la carte pour lire ce que tu en sais. Le toucher de nouveau, ou toucher la carte à côté, le referme.</p>
			<h3>Derniers lieux révélés</h3>
			{#each latest as r (r.id)}<button type="button" class="article" onclick={() => onplace(r.id)}><span>{r.title}</span>{#if r.subtitle}<span class="sub">{r.subtitle}</span>{/if}</button>{/each}
		</aside>
	{/if}
</div>
{#if unplaced.length}
	<section class="card">
		<h3>Révélés, mais sans place sur la carte</h3>
		<div class="row">{#each unplaced as r (r.id)}<button type="button" class={['btn', { on: r.id === asked, quiet: r.id !== asked }]} aria-pressed={r.id === asked} onclick={() => onplace(r.id)}>{[r.title, r.subtitle].filter(Boolean).join(' · ')}</button>{/each}</div>
	</section>
{/if}
{#if suggesting}<SuggestPlace {j} onclose={() => (suggesting = false)} />{/if}
{#if picture}<Lightbox path={picture.path} name={picture.name} onclose={() => (picture = null)} />{/if}

<style>
	.cols {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(300px, 380px);
		align-items: start;
		gap: 20px;
	}
	.left {
		display: flex;
		flex-direction: column;
		gap: 14px;
		min-width: 0;
	}
	aside {
		gap: 14px;
		line-height: 1.55;
	}
	.shut {
		display: none;
		justify-content: space-between;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.top h2 {
		font: 400 1.625rem/1.2 var(--disp);
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.see {
		flex-shrink: 0;
		padding: 0;
		border: 0;
		border-radius: 14px;
		background: none;
		cursor: zoom-in;
	}
	.article {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 10px 14px;
		border: 1px solid transparent;
		border-radius: 12px;
		background: var(--bg);
		text-align: left;
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.article:hover {
		border-color: var(--line2);
	}
	.article .sub {
		font-size: 0.8125rem;
	}
	.btn {
		max-width: 100%;
		white-space: normal;
		text-align: left;
	}
	@media (max-width: 860px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
		/* Le lieu touché s'ouvre en bas de l'écran, sous son épingle. */
		aside:not(.open) {
			display: none;
		}
		aside.open {
			display: flex;
			position: fixed;
			z-index: 30;
			left: 0;
			right: 0;
			bottom: var(--nav-h);
			max-height: 50dvh;
			padding: 16px 16px 20px;
			overflow-y: auto;
			background: var(--panel);
			border-radius: 22px 22px 0 0;
			box-shadow: 0 -12px 32px rgb(0 0 0 / 0.45);
		}
		.shut {
			display: flex;
		}
	}
</style>
