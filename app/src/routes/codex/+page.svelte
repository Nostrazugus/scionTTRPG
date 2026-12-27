<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { loadScionData } from '#lib/data/scion-data.ts';
	import { buildCodex, type Codex, type Entry, type Tab } from '#lib/codex/catalog.ts';
	import { account } from '#lib/codex/account.svelte.ts';
	import { ownedEntries } from '#lib/codex/owned.ts';
	import AccountBar from '#lib/codex/AccountBar.svelte';
	import { fromHash, makeLinker } from '#lib/codex/links.ts';
	import { makeNames } from '#lib/codex/names.ts';
	import { correct, DEFAULT_OPTIONS, makeMatcher, makeVocabulary, parseQuery, unique, type Query, type Term } from '#lib/codex/search.ts';
	import EntryView from '#lib/codex/EntryView.svelte';
	import EntryList from '#lib/codex/EntryList.svelte';
	import PrintSheet from '#lib/codex/PrintSheet.svelte';
	import SearchBar from '#lib/codex/SearchBar.svelte';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import { fill } from '#lib/ui/fill.ts';
	import LoadError from '#lib/ui/LoadError.svelte';

	let codex = $state.raw<Codex | null>(null);
	let error = $state('');

	function read() {
		error = '';
		loadScionData().then(
			(d) => (codex = buildCodex(d)),
			(e: Error) => (error = e.message)
		);
	}
	read();

	/* ---------- Joueur connecté : favoris, personnage, réglages de sa table ---------- */
	const me = $derived(auth.ready ? (auth.user?.id ?? '') : null);
	$effect(() => {
		if (me === null) return;
		const table = untrack(() => page.url.searchParams.get('table') ?? '');
		untrack(() => account.load(me, table));
	});
	$effect(() => account.follow());
	// Table changée dans la barre.
	const askedTable = $derived(page.url.searchParams.get('table') ?? '');
	$effect(() => {
		if (askedTable) untrack(() => void account.useTable(askedTable));
	});
	let onlyFavorites = $state(false);
	let mine = $state(false);
	const onlyMine = $derived(mine && !!account.character);
	const owned = $derived(codex && account.character ? ownedEntries(codex, account.character.data ?? {}) : new Set<string>());
	const personal = $derived((onlyFavorites && account.installed) || onlyMine);
	/** Masquée par le MJ de la table choisie ; lui la voit encore, grisée. */
	const concealed = (e: Entry) => !account.isMj && account.has('codex_hidden', e.id);
	const wanted = (e: Entry) => !concealed(e) && (!onlyFavorites || account.has('codex_favorites', e.id)) && (!onlyMine || owned.has(e.id));

	const linker = $derived(codex && makeLinker(codex));

	/* ---------- Où on est : #onglet, #onglet/entrée, ou deux entrées comparées #a~b ---------- */
	const address = $derived(fromHash(page.url.hash).split('~'));
	const hash = $derived(address[0]);
	const second = $derived(address[1] === hash ? undefined : codex?.entries.get(address[1]));
	const other = $derived(second && !concealed(second) ? second : undefined);
	const asked = $derived(codex?.entries.get(hash));
	/** L'entrée demandée par l'adresse. */
	const chosen = $derived(asked && !concealed(asked) ? asked : undefined);
	$effect(() => {
		if (chosen) untrack(() => account.visited(chosen));
	});
	const tab = $derived<Tab | undefined>(codex?.tabs.get(hash.split('/')[0]) ?? codex?.tabs.get('pantheons'));
	const group = $derived(codex?.groups.find((g) => g.id === tab?.group));
	const unknown = $derived(!!codex && !!hash && !asked && !codex.tabs.has(hash));

	/** Dernier onglet ouvert dans chaque chapitre, pour y revenir. */
	const lastTab: Record<string, string> = {};
	$effect(() => {
		if (tab) lastTab[tab.group] = tab.id;
	});
	const open = (id: string) => goto(`#${id}`);

	/** Entrée qui attend sa comparaison : la prochaine choisie s'ouvre à côté d'elle. */
	let pick: Entry | null = $state.raw(null);
	const hrefOf = (e: Entry) => (pick && pick !== e ? `#${pick.id}~${e.id}` : `#${e.id}`);
	function compareWith(e: Entry) {
		folded = false;
		pick = e;
		open(e.tab);
	}
	/** L'adresse est figée au clic : une fois l'entrée ouverte, `pick` se vide et le lien change. */
	function choose(event: MouseEvent, e: Entry) {
		if (event.ctrlKey || event.metaKey || event.shiftKey) return;
		folded = true;
		if (!pick) return;
		event.preventDefault();
		goto(hrefOf(e));
	}
	$effect(() => {
		if (chosen) pick = null;
	});

	/* ---------- Recherche ---------- */
	let terms: Term[] = $state([]);
	let mode = $state<Query['mode']>('all');
	let input = $state('');
	let options = $state({ ...DEFAULT_OPTIONS });

	// Le mot en cours de frappe compte déjà, sans attendre Entrée (à partir de 2 lettres).
	const query = $derived.by<Query>(() => {
		const typing = parseQuery(input);
		return { terms: [...terms, ...typing.terms.filter((t) => t.text.length > 1)], mode: typing.mode ?? mode };
	});
	const searching = $derived(query.terms.length > 0);

	const names = $derived(codex && makeNames(codex));
	const suggest = (text: string) => names!(text, concealed).map((entry) => ({ entry, tab: codex!.tabs.get(entry.tab)!.label }));

	/** Relu seulement quand une recherche ne donne rien. */
	const vocabulary = $derived(codex && makeVocabulary([...codex.entries.values()].map((e) => e.name), [...codex.entries.values()].map((e) => e.text)));
	function corrections(): { from: string; to: string }[] {
		if (!vocabulary) return [];
		return query.terms.filter((t) => !t.exclude).flatMap((t) => {
			const to = correct(t.text, vocabulary);
			return to ? [{ from: t.text, to }] : [];
		});
	}
	function applyCorrection(from: string, to: string) {
		mode = query.mode;
		terms = unique(query.terms.map((t) => (t.text === from ? { ...t, text: to } : t)));
		input = '';
	}

	/* ---------- Filtres, gardés pour chaque onglet ---------- */
	let filters: Record<string, Record<string, string>> = $state({});
	const active = $derived((tab && filters[tab.id]) ?? {});

	function setFilter(key: string, value: string) {
		if (tab) filters[tab.id] = { ...active, [key]: value };
	}
	const passes = (e: Entry, f: Record<string, string>) => Object.entries(f).every(([k, v]) => !v || e.filters[k]?.includes(v));

	/** Entrées trouvées, onglet par onglet, filtres de chaque onglet compris. */
	const found = $derived.by(() => {
		const out = new Map<string, Entry[]>();
		if (!codex) return out;
		const match = searching ? makeMatcher(query, options) : null;
		for (const t of codex.tabs.values()) {
			const f = filters[t.id] ?? {};
			out.set(t.id, t.entries.filter((e) => wanted(e) && passes(e, f) && (!match || match(options.nameOnly ? e.name : e.text))));
		}
		return out;
	});
	const list = $derived((tab && found.get(tab.id)) ?? []);
	/**
	 * Entrée affichée. Sur ordinateur, un onglet n'est jamais vide : la dernière ouverte, sinon la première.
	 * Sur téléphone, la liste d'abord.
	 */
	const wide = new MediaQuery('(min-width: 861px)', true);
	const entry = $derived.by(() => {
		if (chosen || asked || !tab || !wide.current) return chosen;
		if (pick) return pick;
		const last = account.last[tab.id];
		return list.find((e) => e.id === last) ?? list[0];
	});

	/** Liste repliée en bandeau dès qu'une entrée est choisie ; un clic sur le bandeau la rouvre. */
	let folded = $state(false);
	$effect(() => {
		folded = !!chosen;
	});
	// Des résultats changent : on les montre, même pendant la lecture d'une entrée.
	$effect(() => {
		void [query, active, personal];
		if (searching || personal || Object.values(active).some(Boolean)) folded = false;
	});
	let aside: HTMLElement | undefined = $state();
	async function unfold() {
		folded = false;
		await tick();
		aside?.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true });
	}

	const total = $derived([...found.values()].reduce((n, l) => n + l.length, 0));
	const hits = $derived((searching || personal) && codex ? [...codex.tabs.values()].filter((t) => found.get(t.id)?.length) : []);

	/** Onglet quitté tout seul faute de résultat, et celui ouvert à sa place. */
	let moved = { from: '', to: '' };
	/* L'onglet ouvert n'a aucun résultat : le premier qui en a s'ouvre. Il se rouvre s'il en retrouve pendant la frappe. */
	$effect(() => {
		void [query, onlyFavorites, onlyMine, owned, { ...options }];
		untrack(() => {
			if (!tab || !hits.length) return;
			const origin = tab.id === moved.to ? moved.from : '';
			const to = origin && found.get(origin)?.length ? origin : list.length ? '' : hits[0].id;
			if (!to) return;
			moved = { from: to === origin ? '' : origin || tab.id, to };
			void goto(`#${to}`, { replaceState: !chosen, reset: false });
		});
	});

	/* ---------- Impression : l'entrée ouverte, ou une sélection ---------- */
	let selection: Entry[] = $state.raw([]);
	let printing: Entry[] | null = $state.raw(null);
	const opened = $derived([entry, other].filter((e): e is Entry => !!e));
	const sheet = $derived(printing ?? opened);
	const toggle = (e: Entry) => (selection = selection.includes(e) ? selection.filter((x) => x !== e) : [...selection, e]);
	async function print(entries: Entry[]) {
		printing = entries;
		await tick();
		window.print();
	}
	// La feuille reste prête (sur iPhone, l'aperçu la relit après coup), jusqu'au changement de page.
	$effect(() => {
		void page.url.hash;
		printing = null;
	});

	const at = $derived(entry ? list.indexOf(entry) : -1);

	/* Une nouvelle entrée se lit depuis son début, même choisie au milieu d'une longue page. */
	let detail: HTMLElement | undefined = $state();
	$effect(() => {
		if (chosen && detail && (!wide.current || detail.getBoundingClientRect().top < 0)) detail.scrollIntoView();
	});

	/* Glisser du doigt sur l'entrée : précédente ou suivante. */
	let touch: { x: number; y: number } | null = null;
	function swipe(e: TouchEvent) {
		if (!touch || at < 0 || other) return;
		const dx = e.changedTouches[0].clientX - touch.x;
		const dy = e.changedTouches[0].clientY - touch.y;
		touch = null;
		if (Math.abs(dx) < 80 || Math.abs(dx) < 2 * Math.abs(dy)) return;
		const to = list[at + (dx < 0 ? 1 : -1)];
		if (to) open(to.id);
	}

	const dateLabel = $derived(codex ? new Date(codex.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
</script>

<svelte:head>
	<title>{entry?.name ?? tab?.label ?? 'Codex'} · Codex Scion</title>
</svelte:head>

<div class="page">
	{#snippet title()}
		<header>
			<h1 class="page-title">Codex</h1>
			{#if tab}<p class="total" role="status">{list.length === tab.entries.length ? '' : `${list.length} sur `}{tab.entries.length} {tab.label}</p>{/if}
		</header>
	{/snippet}
	{#if !codex || !tab || !group}{@render title()}{/if}
	{#if error}
		<LoadError what="Impossible de charger le Codex" {error} retry={read} />
	{:else if !codex || !tab || !group}
		<p class="info" aria-busy="true">Ouverture du Codex…</p>
	{:else}
		<!-- Sur ordinateur, une seule ligne : titre, recherche, boutons. -->
		<div class="head">
		{@render title()}
		<div class="mine"><AccountBar {codex} {entry} bind:onlyFavorites bind:onlyMine={mine} bind:options /></div>
		<div class="find"><SearchBar bind:terms bind:mode bind:input bind:options {suggest} found={total > 0} onopen={(e) => goto(hrefOf(e))} /></div>
		</div>

		{#if searching || personal}
			<nav class="hits" aria-label="Résultats par onglet">
				{#each hits as t (t.id)}
					<a class={['hit', { on: t.id === tab.id }]} href="#{t.id}">{t.label} <b>{found.get(t.id)!.length}</b></a>
				{:else}
					<p class="info">
						{#if searching}Aucun résultat{onlyFavorites ? ' dans tes favoris' : onlyMine ? ` sur ${account.whose ? `la fiche ${account.whose}` : 'ta fiche'}` : ' dans le Codex'}.
						{:else if onlyFavorites && !onlyMine}Pas encore de favori : touche l’étoile d’une entrée pour l’ajouter.
						{:else}Aucune entrée ne correspond.{/if}
						{#each corrections() as c (c.from)}
							<button type="button" class="btn" onclick={() => applyCorrection(c.from, c.to)}>Chercher « {c.to} »</button>
						{/each}
					</p>
				{/each}
			</nav>
		{/if}

		<div class={['tabs', { reading: !!chosen }]}>
			<AnimatedTabs items={codex.groups} value={group.id} label="Chapitres" idPrefix="chapitre" onchange={(id) => open(lastTab[id] ?? codex!.groups.find((g) => g.id === id)!.tabs[0].id)} />
			<AnimatedTabs items={group.tabs} value={tab.id} label="Onglets de {group.label}" variant="underline" idPrefix="onglet" onchange={open} />
			<p class="count" role="status">{list.length === tab.entries.length ? '' : `${list.length} sur `}{tab.entries.length}{searching || personal ? `, ${total} dans tout le Codex` : ''}</p>
		</div>

		{#if asked && !entry}<p class="info">Cette entrée est masquée par le MJ de {account.table?.name}.</p>{/if}
		{#if unknown}<p class="info">Cette adresse ne correspond plus à une entrée du Codex. Voici l’onglet {tab.label}.</p>{/if}

		{#if pick}
			<p class="picking surface" role="status">
				<span>Choisis l’entrée à comparer avec <b>{pick.name}</b>, dans cet onglet ou un autre.</span>
				<a class="btn" href="#{pick.id}">Annuler</a>
			</p>
		{/if}

		{#if tab.filters.length}
		<div class={['filters', { reading: !!chosen }]}>
			{#each tab.filters as f (f.key)}
				<label>
					<span class="sr">{f.label}</span>
					<select value={active[f.key] ?? ''} class={{ on: active[f.key] }} onchange={(e) => setFilter(f.key, e.currentTarget.value)}>
						<option value="">{f.label} : tout</option>
						{#each f.options as o (o)}<option>{o}</option>{/each}
					</select>
				</label>
			{/each}
			{#if Object.values(active).some(Boolean)}<button type="button" onclick={() => (filters[tab.id] = {})}>Retirer les filtres</button>{/if}
		</div>
		{/if}

		<div class={['cols', { reading: !!chosen, comparing: !!other, folded: folded && wide.current }]}>
			<aside class="list" aria-label={tab.label} bind:this={aside} {@attach fill}>
				{#if folded && wide.current}
					<button type="button" class="rail surface" aria-expanded="false" onclick={unfold}><span>☰ {tab.label} ({list.length})</span></button>
				{:else}
					<EntryList label={tab.label} entries={list} current={entry} {owned} {query} {options} href={hrefOf} onchoose={choose} />
				{/if}
			</aside>

			<!-- svelte-ignore a11y_no_static_element_interactions : le glissé double les liens précédent / suivant -->
			<div class="detail" bind:this={detail} ontouchstart={(e) => (touch = { x: e.touches[0].clientX, y: e.touches[0].clientY })} ontouchend={swipe}>
				{#if entry}
					<a class="back to-list" href="#{tab.id}">← {tab.label}</a>
					<div class="views">
						{#each opened as e, i (e.id)}
							<div class="enter">
								{#if other}<a class="back" href="#{opened[1 - i].id}">Fermer {e.name}</a>{/if}
								<EntryView
									codex={codex!}
									linker={linker!}
									entry={e}
									owned={owned.has(e.id)}
									{query}
									{options}
									prev={!other && at > 0 ? list[at - 1] : undefined}
									next={!other && at >= 0 ? list[at + 1] : undefined}
									oncompare={other ? undefined : () => compareWith(e)}
									selected={selection.includes(e)}
									onselect={() => toggle(e)}
									onprint={() => print([e])}
								/>
							</div>
						{/each}
					</div>
				{:else}
					{#if list.length}<p class="info empty">Choisis une entrée dans la liste.</p>{/if}
				{/if}
			</div>
		</div>

		{#if selection.length}
			<section class="selection surface" aria-label="Entrées à imprimer">
				<p>
					{#each selection as e (e.id)}
						<button type="button" title="Retirer de l’impression" aria-label="Retirer {e.name}" onclick={() => toggle(e)}>{e.name} ×</button>
					{/each}
				</p>
				<button type="button" class="btn primary" onclick={() => print(selection)}>Imprimer la sélection ({selection.length})</button>
				<button type="button" class="btn" onclick={() => (selection = [])}>Vider</button>
			</section>
		{/if}

		<p class="date">Data Scion du {dateLabel}</p>
	{/if}
</div>

{#if sheet.length}<PrintSheet entries={sheet} />{/if}

<style>
	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		min-width: 0;
	}
	/* Ses boutons finissent la ligne ; ce qu'ils ouvrent passe dessous, sur toute la largeur. */
	.mine {
		display: contents;
	}
	.mine > :global(*) {
		order: 1;
	}
	.mine > :global(section),
	.mine > :global(p) {
		order: 2;
		flex: 1 0 100%;
	}
	.find {
		flex: 1 1 420px;
		min-width: 0;
	}
	.page-title {
		font-size: 2.25rem;
	}
	.total {
		display: none;
	}
	.hits {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.hit {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		min-height: 40px;
		padding: 0 14px;
		border-radius: 999px;
		background: var(--chip);
		border: 1px solid transparent;
		color: var(--text2);
		font-size: 0.875rem;
		text-decoration: none;
	}
	.hit b {
		color: var(--acc);
	}
	.hit:hover,
	.hit.on {
		border-color: var(--acc);
	}
	/* Sur une ligne si les deux rangées y tiennent. */
	.tabs {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px 20px;
		min-width: 0;
	}
	.cols {
		display: grid;
		grid-template-columns: 280px minmax(0, 1fr);
		gap: 20px;
		align-items: start;
	}
	.list {
		min-width: 0;
	}
	.rail {
		width: 100%;
		height: 100%;
		padding: 0;
		display: flex;
		align-items: flex-start;
		justify-content: center;
		color: var(--acc2);
		font: 500 0.9375rem/1.2 var(--body);
		letter-spacing: 0.02em;
		cursor: pointer;
	}
	/* Le nom suit la lecture le long du bandeau. */
	.rail span {
		position: sticky;
		top: calc(var(--bar-h) + 20px);
		padding: 24px 0;
		writing-mode: vertical-rl;
		transform: rotate(180deg);
	}
	.rail:hover {
		border-color: var(--acc);
	}
	.filters {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	select {
		max-width: 100%;
		min-height: 44px;
		padding: 0 10px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--panel);
		color: var(--sub);
		font: inherit;
		font-size: 0.875rem;
	}
	select.on {
		border-color: var(--acc);
		color: var(--text);
	}
	.count {
		margin: 0 0 0 auto;
		font-variant-numeric: tabular-nums;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.filters button {
		padding: 4px 6px;
		border: 0;
		background: none;
		color: var(--acc2);
		text-decoration: underline;
		cursor: pointer;
	}
	.detail {
		min-width: 0;
		scroll-margin-top: 16px;
	}
	.views {
		display: grid;
		gap: 24px;
		align-items: start;
	}
	.views > div {
		min-width: 0;
	}
	.picking,
	.selection {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 12px;
		padding: 12px 20px;
	}
	.picking span,
	.selection p {
		flex: 1 1 240px;
		margin: 0;
	}
	.picking {
		border-color: var(--acc);
	}
	.selection {
		position: sticky;
		z-index: 10;
		bottom: calc(12px + var(--nav-h));
		background: var(--panel);
	}
	.selection p {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
		max-height: 96px;
		overflow-y: auto;
	}
	.selection p button {
		min-height: 36px;
		padding: 0 12px;
		border: 1px solid var(--line2);
		border-radius: 999px;
		background: none;
		font-size: 0.8125rem;
		cursor: pointer;
	}
	.to-list {
		display: none;
	}
	.empty {
		padding: 60px 20px;
		text-align: center;
	}
	.date {
		margin: 0;
		font-size: 0.8125rem;
		color: var(--muted);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	/* Ordinateur : la liste reste à l'écran pendant la lecture. */
	@media (min-width: 861px) {
		.page {
			gap: 16px;
			padding-top: 24px;
		}
		.cols {
			transition: grid-template-columns 0.35s var(--ease-out);
		}
		.list {
			position: sticky;
			top: calc(var(--bar-h) + 20px);
		}
		.folded {
			grid-template-columns: 52px minmax(0, 1fr);
		}
		/* Le bandeau replié fait toute la hauteur de l'entrée. */
		.folded .list {
			position: static;
			align-self: stretch;
		}
		.comparing {
			grid-template-columns: minmax(0, 1fr);
		}
		.comparing .list {
			display: none;
		}
		.comparing .views {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 1200px) and (max-width: 1500px) {
		.tabs {
			column-gap: 12px;
		}
		.tabs :global(.pill button) {
			padding-inline: 14px;
		}
		.tabs :global(.underline button) {
			padding-inline: 11px;
		}
	}
	@media print {
		.page {
			display: none;
		}
	}
	/* Téléphone : la liste, ou l'entrée, jamais les deux. */
	@media (max-width: 860px) {
		.page {
			gap: 14px;
			padding-top: 14px;
		}
		header {
			display: flex;
			align-items: baseline;
			justify-content: space-between;
			gap: 12px;
		}
		.count {
			display: none;
		}
		.page-title {
			font-size: 1.625rem;
		}
		.total {
			display: block;
			margin: 0;
			font-size: 0.8125rem;
			color: var(--sub);
		}
		.head {
			flex-flow: column;
			align-items: stretch;
			gap: 10px;
		}
		.mine > :global(:is(section, p)) {
			order: 1;
			flex: none;
		}
		.find {
			flex: none;
		}
		.tabs {
			flex-flow: column;
			align-items: stretch;
			gap: 8px;
		}
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
		.tabs.reading,
		.filters.reading,
		.reading .list,
		.cols:not(.reading) .detail {
			display: none;
		}
		.to-list {
			display: inline-flex;
		}
	}
</style>
