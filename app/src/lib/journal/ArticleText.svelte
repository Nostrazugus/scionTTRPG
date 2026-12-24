<script lang="ts">
	import { blocks, dropCap, spans, type Span } from './text.ts';

	/** Le texte d'un article ou d'un commentaire. Les mots liés ouvrent le Codex. */
	interface Props {
		text: string;
		/** Adresse de la page Codex ; sans elle (impression), les liens restent du texte. */
		codex?: string;
		/** Lettrine sur un long premier paragraphe. */
		cap?: boolean;
		/** Commentaire : seulement gras, italique et liens. */
		short?: boolean;
	}
	let { text, codex = '', cap = false, short = false }: Props = $props();
	const list = $derived(short ? [] : blocks(text));
	const big = $derived(cap && dropCap(list));
</script>

{#snippet line(parts: Span[])}{#each parts as s, i (i)}{#if s.to && codex}<a href="{codex}#{s.to}" target="_blank" rel="noopener" class={{ b: s.bold, i: s.italic }}>{s.text}</a>{:else if s.bold || s.italic}<span class={{ b: s.bold, i: s.italic }}>{s.text}</span>{:else}{s.text}{/if}{/each}{/snippet}

{#if short}<p class="text">{@render line(spans(text))}</p>
{:else}
	<div class="text">
		{#each list as b, i (i)}
			{#if b.kind === 'sep'}<p class="sep" role="separator">✦ ✦ ✦</p>
			{:else if b.kind === 'h'}<h3>{@render line(b.spans)}</h3>
			{:else if b.kind === 'list'}<ul>{#each b.items as item, k (k)}<li>{@render line(item)}</li>{/each}</ul>
			{:else if b.kind === 'quote'}<figure><blockquote>{@render line(b.spans)}</blockquote>{#if b.who}<figcaption>{b.who}</figcaption>{/if}</figure>
			{:else}<p class={{ big: big && i === 0 }}>{@render line(b.spans)}</p>{/if}
		{/each}
	</div>
{/if}

<style>
	.text {
		margin: 0;
		overflow-wrap: anywhere;
	}
	div.text {
		display: flow-root;
	}
	div.text > * + * {
		margin-top: 1em;
	}
	p {
		margin: 0;
		line-height: inherit;
		white-space: pre-wrap;
	}
	.b {
		font-weight: 600;
	}
	.i {
		font-style: italic;
	}
	a {
		color: var(--acc2);
		text-underline-offset: 4px;
	}
	.big::first-letter {
		float: left;
		padding: 0.06em 0.12em 0 0;
		font: 400 3.5em/0.82 var(--disp);
		color: var(--acc);
	}
	.text h3 {
		font: 400 1.35em/1.3 var(--disp);
		color: var(--acc2);
	}
	ul {
		margin-bottom: 0;
		padding-left: 1.3em;
	}
	li::marker {
		color: var(--acc);
	}
	.sep {
		text-align: center;
		color: var(--acc);
		letter-spacing: 0.4em;
	}
	figure {
		margin: 0;
		padding: 14px 20px;
		border-radius: 14px;
		background: var(--bg);
		break-inside: avoid;
	}
	blockquote {
		margin: 0;
		font: 400 1.1em/1.55 var(--read, var(--disp));
		white-space: pre-wrap;
		color: var(--text);
	}
	figcaption {
		margin-top: 4px;
		font-size: 0.875rem;
		color: var(--sub);
	}
</style>
