<script lang="ts">
	import type { Reveal } from '#lib/supabase/journal.ts';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import PinMap from '#lib/ui/PinMap.svelte';
	import PlaceLegend from '#lib/ui/PlaceLegend.svelte';
	import { placeColor, shownType } from '#lib/ui/places.ts';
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
	/** Sans choix, l'écran large montre le lieu révélé le plus récent. */
	const shown = $derived(chosen ?? j.reveals.find((r) => r.kind === 'lieu' && r.lat !== null));
	const unplaced = $derived(j.places.filter((r) => r.lat === null));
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
	const placed = $derived(j.placed.map((r) => ({ r, type: shownType(r.subtitle) })));
	const types = $derived([...new Set(placed.map((p) => p.type))]);
	const at = $derived(wide ? shown?.id : asked);
	const pins = $derived(placed.filter((p) => !off.includes(p.type) || p.r.id === at).map(({ r, type }) => ({ id: r.id, name: r.title, at: { lat: r.lat!, lng: r.lng! }, color: placeColor(type), hint: type })));
	const articles = $derived(shown ? j.articlesAt(shown) : []);
	let suggesting = $state(false);
	let picture = $state<{ path: string; name: string } | null>(null);
</script>

<div class="cols">
	<div class="left">
		<PinMap look={j.mapStyle} label="Carte des lieux révélés" height="clamp(340px, 62vh, 620px)" {pins} selected={at} lift={!wide && !!chosen} onpick={onplace} />
		{#if types.some(Boolean)}<PlaceLegend {types} bind:off />{/if}
		{#if !j.isMj}<div class="row"><button type="button" class="btn" onclick={() => (suggesting = true)}>Suggérer un lieu au MJ</button></div>{/if}
	</div>
	{#if shown}
		<aside class={['card', { open: chosen }]} aria-label={shown.title}>
			<div class="row shut"><span class="sub">Lieu révélé</span><button type="button" class="btn quiet" onclick={() => onplace('')}>Fermer</button></div>
			<div class="top">
				{#if shown.image}<button type="button" class="see" aria-label="{shown.title}, voir l’image en grand" onclick={() => (picture = { path: shown.image!, name: shown.title })}><Picture path={shown.image} name={shown.title} size={84} /></button>{/if}
				<div class="stack"><h2>{shown.title}</h2>{#if shown.subtitle}<p class="sub">{shown.subtitle}</p>{/if}</div>
			</div>
			{#if shown.body}<ArticleText text={shown.body} />{/if}
			<p class="sub">Révélé le {longDate(shown.revealed_at)}{#if !shown.everyone}, pas à toute la table{/if}{#if shown.lat === null}. Sa place n’est pas connue.{/if}</p>
			<h3>{articles.length ? `Ce qui s’y est passé · ${plural(articles.length, 'article')}` : 'Aucun article n’en parle encore'}</h3>
			{#each articles as a (a.id)}
				<button type="button" class="article" onclick={() => onarticle(a.id)}><span>{a.title || KINDS[a.kind]}</span><span class="sub">{[KINDS[a.kind], j.signature(a), a.session_number !== null && `séance ${a.session_number}`].filter(Boolean).join(' · ')}</span></button>
			{/each}
			<div class="row"><button type="button" class="btn" onclick={() => onwrite(shown)}>Raconter ce lieu</button></div>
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
