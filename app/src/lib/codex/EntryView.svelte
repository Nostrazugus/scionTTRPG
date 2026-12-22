<script lang="ts">
	import type { Codex, Entry } from './catalog.ts';
	import type { Query, SearchOptions } from './search.ts';
	import Highlight from './Highlight.svelte';

	interface Props {
		codex: Codex;
		entry: Entry;
		query: Query;
		options: SearchOptions;
		prev?: Entry;
		next?: Entry;
	}
	let { codex, entry, query, options, prev, next }: Props = $props();

	const tab = $derived(codex.tabs.get(entry.tab)!);
	const group = $derived(codex.groups.find((g) => g.id === tab.group)!);

	let copied = $state(false);
	async function copyLink() {
		try {
			await navigator.clipboard.writeText(new URL(`#${entry.id}`, location.href).href);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			// Presse-papiers refusé : l'adresse reste visible dans le navigateur.
		}
	}
</script>

<article class="entry surface" aria-labelledby="entry-title">
	<nav class="crumbs" aria-label="Fil d’Ariane">
		<a href="#{group.tabs[0].id}">{group.label}</a> › <a href="#{tab.id}">{tab.label}</a> › <span aria-current="page">{entry.name}</span>
	</nav>
	<header>
		<h2 id="entry-title"><Highlight text={entry.name} {query} {options} /></h2>
		{#if entry.sub}<p class="sub"><Highlight text={entry.sub} {query} {options} /></p>{/if}
	</header>

	{#if entry.facts.length}
		<dl>
			{#each entry.facts as f, i (i)}
				<div><dt>{f.label}</dt><dd><Highlight text={f.value} {query} {options} /></dd></div>
			{/each}
		</dl>
	{/if}

	{#each entry.sections as x, i (i)}
		<section>
			{#if x.label}<h3>{x.label}</h3>{/if}
			{#if x.links}
				<p class="links">
					{#each x.links as l, j (j)}
						{#if l.to}<a class="chip" href="#{l.to}"><Highlight text={l.label} {query} {options} /></a>
						{:else}<span class="chip flat"><Highlight text={l.label} {query} {options} /></span>{/if}
					{/each}
				</p>
			{/if}
			{#if x.text}<p class="text"><Highlight text={x.text} {query} {options} /></p>{/if}
			{#if x.items}
				<ul class="items">
					{#each x.items as it, j (j)}
						<li>
							{#if it.title}<strong><Highlight text={it.title} {query} {options} /></strong>{/if}
							{#if it.note}<span class="note"><Highlight text={it.note} {query} {options} /></span>{/if}
							<span class="text"><Highlight text={it.text} {query} {options} /></span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}

	{#each entry.citedBy as c (c.tab)}
		<details open={c.entries.length <= 12}>
			<summary>{c.label} ({c.entries.length})</summary>
			<p class="links">
				{#each c.entries as e (e.id)}<a class="chip" href="#{e.id}">{e.name}</a>{/each}
			</p>
		</details>
	{/each}

	<footer>
		<span class="ref">{entry.ref || 'Sans référence'}</span>
		<button type="button" class="btn small" onclick={copyLink}>{copied ? 'Adresse copiée' : 'Copier l’adresse'}</button>
	</footer>
	<nav class="around" aria-label="Entrées voisines">
		{#if prev}<a href="#{prev.id}">← {prev.name}</a>{/if}
		{#if next}<a class="next" href="#{next.id}">{next.name} →</a>{/if}
	</nav>
</article>

<style>
	.entry {
		padding: clamp(20px, 3vw, 36px);
		display: flex;
		flex-direction: column;
		gap: 22px;
		overflow-wrap: anywhere;
	}
	.crumbs {
		font-size: 13px;
		color: var(--muted);
	}
	.crumbs a {
		color: var(--sub);
	}
	h2 {
		font-size: clamp(30px, 4vw, 42px);
		line-height: 1.1;
		color: var(--text);
	}
	.sub {
		margin: 6px 0 0;
		color: var(--acc2);
	}
	h3 {
		margin: 0 0 8px;
		font: 600 13px/1.4 var(--body);
		letter-spacing: 0.06em;
		color: var(--acc);
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
		gap: 14px 20px;
	}
	dt {
		font-size: 13px;
		color: var(--muted);
	}
	dd {
		margin: 2px 0 0;
		color: var(--text2);
	}
	.text {
		margin: 0;
		max-width: 72ch;
		white-space: pre-line;
		line-height: 1.65;
		color: var(--text2);
	}
	.links {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		min-height: 36px;
		padding: 0 14px;
		border-radius: 999px;
		border: 1px solid var(--line2);
		color: var(--text);
		font-size: 14px;
		text-decoration: none;
		transition: border-color 0.2s;
	}
	a.chip:hover {
		border-color: var(--acc);
	}
	.chip.flat {
		border-style: dashed;
		color: var(--sub);
	}
	.items {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 14px;
	}
	.items strong {
		font-weight: 600;
	}
	.items .note {
		color: var(--acc2);
		font-size: 14px;
	}
	.items .text {
		display: block;
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		cursor: pointer;
		color: var(--sub);
		font-weight: 500;
	}
	footer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding-top: 16px;
		border-top: 1px solid var(--line);
	}
	.ref {
		color: var(--sub);
		font-size: 14px;
	}
	.btn.small {
		min-height: 40px;
		padding: 0 14px;
		font-size: 13px;
	}
	.around {
		display: flex;
		justify-content: space-between;
		gap: 16px;
	}
	.around a {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		color: var(--sub);
		text-decoration: none;
	}
	.around a:hover {
		color: var(--text);
	}
	.next {
		margin-left: auto;
		text-align: right;
	}
</style>
