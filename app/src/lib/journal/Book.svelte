<script lang="ts">
	import { pictures } from '#lib/ui/pictures.svelte.ts';
	import ArticleText from './ArticleText.svelte';
	import { KINDS, longDate, moment, type Session } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	/** Le Journal en livre de campagne : aperçu à l'écran, pages du PDF à l'impression. */
	let { j, parts, images, comments }: { j: Journal; parts: Session[]; images: boolean; comments: boolean } = $props();
	const paths = $derived(images ? parts.flatMap((p) => p.articles.flatMap((a) => a.images.map((i) => i.url))) : []);
	$effect(() => paths.forEach((p) => pictures.want(p)));
	/** Le premier récit donne son titre à la séance. */
	const title = (p: Session) => (p.number === null ? undefined : p.articles.find((a) => a.kind === 'recit' && a.title)?.title);
	const dates = $derived(parts.flatMap((p) => p.date ?? []).sort());
	const span = $derived(dates.length > 1 && dates[0] !== dates.at(-1) ? `${longDate(dates[0])} – ${longDate(dates.at(-1)!)}` : longDate(dates[0] ?? null));
</script>

<div class="book">
	{#if parts.length > 1}<section class="cover"><p>Journal de campagne</p><h1>{j.table.name}</h1>{#if span}<p>{span}</p>{/if}</section>{/if}
	{#each parts as p (p.number)}
		<section class="part">
			<header>
				{#if p.number === null}<h2>Hors séance</h2>
				{:else}
					{const first = $derived(title(p))}
					{#if first}<p class="nth">Séance {p.number}</p><h2>{first}</h2>{:else}<h2>Séance {p.number}</h2>{/if}
					{#if p.date}<p>{longDate(p.date)}</p>{/if}
				{/if}
			</header>
			{#each p.articles as a (a.id)}
				<article class={a.kind}>
					{#if a !== p.articles[0] || !a.title || a.title !== title(p)}<h3>{a.title || KINDS[a.kind]}</h3>{/if}
					<p class="by">{a.title ? `${KINDS[a.kind]}, ` : ''}{j.signature(a)}</p>
					<ArticleText text={a.body} cap={a.kind === 'recit'} />
					{#if images}{#each a.images as im, i (i)}{const url = $derived(pictures.url(im.url))}{#if url}<img src={url} alt="" referrerpolicy="no-referrer" />{/if}{/each}{/if}
					{#if comments && a.comments.length}
						<div class="comments"><h4>Commentaires</h4>{#each a.comments as c (c.id)}<p class="by">{j.nameOf(c.author_id)}, {moment(c.created_at)}</p><ArticleText text={c.body} short />{/each}</div>
					{/if}
				</article>
			{/each}
		</section>
	{/each}
</div>

<style>
	.book {
		--bg: #ece4d4;
		--text: #1d1a16;
		--text2: #2e2a24;
		--sub: #5a5043;
		--acc: #a8321c;
		--acc2: #7a2a18;
		color: var(--text);
		font: 400 0.9375rem/1.6 Georgia, 'Times New Roman', serif;
	}
	section {
		padding: clamp(24px, 6vw, 64px);
		background: #fbf8f1;
	}
	section + section {
		margin-top: 12px;
	}
	.cover {
		min-height: 420px;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 12px;
		text-align: center;
	}
	h1 {
		font: 400 2.5rem/1.15 var(--disp);
	}
	header {
		margin-bottom: 36px;
		text-align: center;
	}
	.nth {
		letter-spacing: 0.14em;
		text-transform: uppercase;
		font-size: 0.8125rem;
		color: var(--acc2);
	}
	h2 {
		font: 400 2rem/1.2 var(--disp);
		color: var(--text);
	}
	h3 {
		font: 400 1.375rem/1.3 var(--disp);
		color: var(--text);
	}
	h4 {
		margin: 0;
		font: 600 0.875rem var(--body);
	}
	.by {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	article > .by {
		margin-bottom: 12px;
	}
	article + article {
		margin-top: 36px;
	}
	.intime,
	.lettre {
		padding-inline: 28px;
	}
	.intime :global(.text) {
		font-style: italic;
	}
	img {
		display: block;
		max-width: 100%;
		max-height: 420px;
		margin: 16px auto 0;
		break-inside: avoid;
	}
	.comments {
		margin-top: 18px;
		padding-top: 12px;
		border-top: 1px solid #cfc5b0;
		font-size: 0.875rem;
	}
	.comments > .by {
		margin-top: 8px;
	}
	@media print {
		.book {
			font-size: 10.5pt;
			line-height: 1.5;
			print-color-adjust: exact;
		}
		section {
			padding: 0;
			background: none;
		}
		section + section {
			margin: 0;
			break-before: page;
		}
		.cover {
			min-height: 160mm;
		}
		header {
			padding-top: 18mm;
			margin-bottom: 12mm;
		}
		h3,
		h4,
		.by {
			break-after: avoid;
		}
		img {
			max-height: 110mm;
		}
	}
</style>
