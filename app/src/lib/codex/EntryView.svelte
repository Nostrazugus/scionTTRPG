<script lang="ts">
	import { paragraphs } from './paragraphs.ts';
	import type { Codex, Entry } from './catalog.ts';
	import type { Query, SearchOptions } from './search.ts';
	import type { Definition, Linker } from './links.ts';
	import Highlight from './Highlight.svelte';
	import RichText from './RichText.svelte';
	import { account } from './account.svelte.ts';
	import EntryAccount from './EntryAccount.svelte';

	interface Props {
		linker: Linker;
		codex: Codex;
		entry: Entry;
		/** Déjà sur la fiche du personnage choisi. */
		owned: boolean;
		query: Query;
		options: SearchOptions;
		prev?: Entry;
		next?: Entry;
		oncompare?: () => void;
		/** Déjà dans la sélection à imprimer. */
		selected?: boolean;
		onselect?: () => void;
		onprint?: () => void;
		/** Dans la fenêtre flottante : sans fil d'Ariane, ni impression, ni cadre. */
		compact?: boolean;
	}
	let { codex, linker, entry, owned, query, options, prev, next, oncompare, selected = false, onselect, onprint, compact = false }: Props = $props();
	const uid = $props.id();

	const tab = $derived(codex.tabs.get(entry.tab)!);
	const group = $derived(codex.groups.find((g) => g.id === tab.group)!);

	/* ---------- Bulle des termes de règles ---------- */
	let definition: Definition | null = $state.raw(null);
	let bubble: HTMLElement | undefined = $state();
	let place = $state('');
	function define(d: Definition, from: HTMLElement) {
		definition = d;
		const r = from.getBoundingClientRect();
		const width = Math.min(420, innerWidth - 32);
		const left = Math.max(16, Math.min(r.left, innerWidth - width - 16));
		// Sous le mot, ou au-dessus s'il est dans la moitié basse de l'écran.
		place =
			r.top > innerHeight / 2
				? `left:${left}px; bottom:${innerHeight - r.top + 8}px; max-height:${r.top - 24}px`
				: `left:${left}px; top:${r.bottom + 8}px; max-height:${innerHeight - r.bottom - 24}px`;
		bubble?.showPopover();
	}

	const favorite = $derived(account.has('codex_favorites', entry.id));
	let starError = $state('');
	async function star() {
		starError = '';
		try {
			await account.toggle('codex_favorites', entry);
		} catch (e) {
			starError = `Favori non enregistré : ${(e as Error).message}.`;
		}
	}
	/** Entrées masquées par le MJ : les joueurs de la table ne les voient pas citées. */
	const cited = $derived(
		entry.citedBy
			.map((c) => ({ ...c, entries: account.isMj ? c.entries : c.entries.filter((e) => !account.has('codex_hidden', e.id)) }))
			.filter((c) => c.entries.length)
	);

	/** Paragraphes d'un texte, chacun avec ses propres liens. */
	const blocks = (text: string) => {
		const marks = linker(text, entry);
		return paragraphs(text).map((p) => ({
			text: p.text,
			marks: marks.filter((m) => m.start >= p.start && m.end <= p.start + p.text.length).map((m) => ({ ...m, start: m.start - p.start, end: m.end - p.start }))
		}));
	};

	let copied = $state(false);
	async function copyLink() {
		try {
			await navigator.clipboard.writeText(`${location.origin}${location.pathname}#${entry.id}`);
			copied = true;
			setTimeout(() => (copied = false), 2000);
		} catch {
			// Presse-papiers refusé : l'adresse reste visible dans le navigateur.
		}
	}
</script>

<article class={['entry', compact ? 'compact' : 'surface']} aria-labelledby="{uid}-title">
	{#if !compact}<nav class="crumbs" aria-label="Fil d’Ariane">
		<a href="#{group.tabs[0].id}">{group.label}</a> › <a href="#{tab.id}">{tab.label}</a> › <span aria-current="page">{entry.name}</span>
	</nav>{/if}
	<header>
		{#if account.userId && account.installed}
			<button type="button" class={['star', { on: favorite }]} aria-pressed={favorite} aria-label={favorite ? 'Retirer de mes favoris' : 'Ajouter à mes favoris'} title={favorite ? 'Retirer de mes favoris' : 'Ajouter à mes favoris'} onclick={star}>{favorite ? '★' : '☆'}</button>
		{/if}
		<h2 class="title" id="{uid}-title"><Highlight text={entry.name} {query} {options} /></h2>
		{#if entry.subParts.length}
			<p class="sub">
				{#each entry.subParts as x, i (i)}{i ? ' · ' : ''}{#if x.to}<a href="#{x.to}"><Highlight text={x.label} {query} {options} /></a>{:else}<Highlight text={x.label} {query} {options} />{/if}{/each}
			</p>
		{/if}
		{#if owned || account.has('codex_hidden', entry.id)}
			<p class="tags">
				{#if owned}<span>✓ sur {account.whose ? `la fiche ${account.whose}` : 'ma fiche'}</span>{/if}
				{#if account.has('codex_hidden', entry.id)}<span>Masquée aux joueurs</span>{/if}
			</p>
		{/if}
		{#if starError}<p class="sub" role="alert">{starError}</p>{/if}
	</header>

	{#if entry.facts.length}
		<dl>
			{#each entry.facts as f, i (i)}
				<div class={{ wide: f.value.length > 40 || f.value.includes(' · ') }}><dt>{f.label}</dt><dd><Highlight text={f.value} {query} {options} /></dd></div>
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
			{#if x.text}
				{#each blocks(x.text) as b, j (j)}<p class="text bar"><RichText text={b.text} marks={b.marks} {query} {options} ondefine={define} /></p>{/each}
			{/if}
			{#if x.items}
				<ul class="items">
					{#each x.items as it, j (j)}
						<li class="bar">
							{#if it.title}<strong><Highlight text={it.title} {query} {options} /></strong>{/if}
							{#if it.note}<span class="note"><Highlight text={it.note} {query} {options} /></span>{/if}
							<span class="text"><RichText text={it.text} marks={linker(it.text, entry)} {query} {options} ondefine={define} /></span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/each}

	{#each cited as c (c.tab)}
		<details open>
			<summary>{c.label} ({c.entries.length})</summary>
			<p class="links">
				{#each c.entries as e (e.id)}<a class="chip" href="#{e.id}">{e.name}</a>{/each}
			</p>
		</details>
	{/each}

	<EntryAccount {entry} />

	<footer>
		<span class="ref">{entry.ref || 'Sans référence'}</span>
		{#if !compact}<div class="actions">
			<button type="button" class="btn small" onclick={copyLink}>{copied ? 'Adresse copiée' : 'Copier l’adresse'}</button>
			{#if oncompare}<button type="button" class="btn small" onclick={oncompare}>Comparer</button>{/if}
			<button type="button" class="btn small" aria-pressed={selected} onclick={onselect}>{selected ? '✓ Ajouté à l’impression' : 'Ajouter à l’impression'}</button>
			<button type="button" class="btn small" onclick={onprint}>Imprimer</button>
		</div>{/if}
	</footer>
	<nav class="around" aria-label="Entrées voisines">
		{#if prev}<a href="#{prev.id}">← {prev.name}</a>{/if}
		{#if next}<a class="next" href="#{next.id}">{next.name} →</a>{/if}
	</nav>

	<div class="bubble" popover="auto" bind:this={bubble} style={place} role="dialog" aria-label={definition?.term}>
		{#if definition}
			{#if definition.tab}
				<h3>{definition.tab.label}</h3>
				<ul>
					{#each definition.entries as e (e.id)}
						<li><a href="#{e.id}">{e.name}</a>{#if e.sub}<span class="note">{e.sub}</span>{/if}</li>
					{/each}
				</ul>
				<a class="more" href="#{definition.tab.id}">Ouvrir l’onglet {definition.tab.label}</a>
			{:else}
				{#each definition.entries as e (e.id)}
					<h3>{e.name}{#if e.sub}<span class="note">{e.sub}</span>{/if}</h3>
					{#each e.sections as x, i (i)}{#if x.text}<p class="text">{x.text}</p>{/if}{/each}
					<a class="more" href="#{e.id}">Ouvrir l’entrée</a>
				{/each}
			{/if}
		{/if}
	</div>
</article>

<style>
	.entry {
		padding: clamp(20px, 3vw, 36px);
		display: flex;
		flex-direction: column;
		gap: 22px;
		overflow-wrap: anywhere;
	}
	.compact {
		padding: 0;
		gap: 18px;
	}
	.compact h2 {
		font-size: 1.75rem;
	}
	.crumbs {
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.crumbs a {
		color: var(--sub);
	}
	h2 {
		font-size: clamp(1.875rem, 4vw, 2.625rem);
		line-height: 1.1;
		color: var(--text);
	}
	.star {
		float: right;
		width: 44px;
		height: 44px;
		border: 0;
		background: none;
		color: var(--sub);
		font-size: 1.625rem;
		line-height: 1;
		cursor: pointer;
	}
	.star.on {
		color: var(--acc);
	}
	.tags {
		margin: 10px 0 0;
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.tags span {
		padding: 3px 12px;
		border-radius: 999px;
		background: var(--chip);
		color: var(--acc2);
		font-size: 0.8125rem;
	}
	.sub {
		margin: 6px 0 0;
		color: var(--acc2);
	}
	.sub a {
		color: inherit;
		text-underline-offset: 3px;
		text-decoration-thickness: 1px;
	}
	h3 {
		margin: 0 0 8px;
		font: 600 0.8125rem/1.4 var(--body);
		letter-spacing: 0.06em;
		color: var(--acc);
	}
	dl {
		margin: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
		gap: 14px 20px;
	}
	dl .wide {
		grid-column: 1 / -1;
	}
	dt {
		font-size: 0.8125rem;
		color: var(--muted);
	}
	dd {
		margin: 2px 0 0;
		color: var(--text2);
	}
	.text {
		margin: 0;
		max-width: 95ch;
		white-space: pre-line;
		line-height: 1.65;
		color: var(--text2);
	}
	/* Un paragraphe, une barre de sa hauteur. */
	.bar {
		padding-left: 16px;
		border-left: 2px solid var(--acc);
	}
	.bar + .bar {
		margin-top: 18px;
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
		font-size: 0.875rem;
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
	}
	.items strong {
		font-weight: 600;
	}
	.items .note {
		color: var(--acc2);
		font-size: 0.875rem;
	}
	.items .text {
		display: block;
	}
	summary {
		min-height: 44px;
		display: flex;
		align-items: center;
		gap: 10px;
		cursor: pointer;
		list-style: none;
		color: var(--sub);
		font-weight: 500;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	summary::before {
		content: '▸';
		color: var(--acc);
		transition: transform 0.2s;
	}
	details[open] > summary::before {
		transform: rotate(90deg);
	}
	summary:hover {
		color: var(--text);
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
		font-size: 0.875rem;
	}
	.btn.small {
		min-height: 40px;
		padding: 0 14px;
		font-size: 0.8125rem;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.bubble {
		position: fixed;
		inset: auto;
		width: min(420px, calc(100vw - 32px));
		margin: 0;
		padding: 18px 20px;
		overflow-y: auto;
		border: 1px solid var(--line2);
		border-radius: 16px;
		background: var(--panel);
		color: var(--text2);
		box-shadow: 0 20px 60px rgb(0 0 0 / 0.45);
		animation: focus 0.3s var(--ease-out);
	}
	.bubble:not(:popover-open) {
		display: none;
	}
	.bubble h3 {
		font-size: 0.9375rem;
		letter-spacing: 0;
	}
	.bubble .text {
		font-size: 0.9375rem;
		line-height: 1.55;
	}
	.bubble ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.bubble li {
		padding: 6px 0;
		font-size: 0.9375rem;
	}
	.bubble li a {
		color: var(--text);
	}
	.bubble .note {
		margin-left: 8px;
		font-weight: 400;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.more {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		color: var(--acc2);
		font-size: 0.875rem;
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
