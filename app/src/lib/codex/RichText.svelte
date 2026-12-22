<script lang="ts">
	import type { Definition, Mark } from './links.ts';
	import { highlight, type Query, type SearchOptions } from './search.ts';

	interface Props {
		text: string;
		marks: Mark[];
		query: Query;
		options: SearchOptions;
		ondefine: (d: Definition, from: HTMLElement) => void;
	}
	let { text, marks, query, options, ondefine }: Props = $props();

	interface Piece {
		mark?: Mark;
		parts: { text: string; hit: boolean }[];
	}
	/** Le surlignage porte sur le texte entier, puis suit la découpe des liens. */
	const pieces = $derived.by(() => {
		const hits: { start: number; end: number; hit: boolean }[] = [];
		for (const p of highlight(text, query, options)) {
			const start = hits.at(-1)?.end ?? 0;
			hits.push({ start, end: start + p.text.length, hit: p.hit });
		}
		const cut = (start: number, end: number, mark?: Mark): Piece => ({
			mark,
			parts: hits.filter((h) => h.end > start && h.start < end).map((h) => ({ text: text.slice(Math.max(start, h.start), Math.min(end, h.end)), hit: h.hit }))
		});
		const out: Piece[] = [];
		let pos = 0;
		for (const m of marks) {
			if (m.start > pos) out.push(cut(pos, m.start));
			out.push(cut(m.start, m.end, m));
			pos = m.end;
		}
		if (pos < text.length) out.push(cut(pos, text.length));
		return out;
	});
</script>

{#snippet body(piece: Piece)}{#each piece.parts as p, i (i)}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}{/snippet}

{#each pieces as p, i (i)}{#if p.mark?.to}<a href="#{p.mark.to}">{@render body(p)}</a>{:else if p.mark?.define}<button type="button" aria-haspopup="dialog" onclick={(e) => ondefine(p.mark!.define!, e.currentTarget)}>{@render body(p)}</button>{:else}{@render body(p)}{/if}{/each}

<style>
	a {
		color: var(--acc2);
		text-underline-offset: 3px;
		text-decoration-thickness: 1px;
	}
	button {
		display: inline;
		padding: 0;
		border: 0;
		background: none;
		text-align: inherit;
		cursor: pointer;
		text-decoration: underline dotted var(--muted);
		text-underline-offset: 4px;
	}
	button:hover {
		text-decoration-color: var(--acc);
	}
	mark {
		border-radius: 4px;
		background: color-mix(in srgb, var(--acc) 32%, transparent);
		color: inherit;
		box-shadow: 0 0 0 2px color-mix(in srgb, var(--acc) 32%, transparent);
	}
</style>
