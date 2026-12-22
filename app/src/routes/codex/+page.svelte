<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { loadScionData } from '#lib/data/scion-data.ts';
	import { buildCodex, levelRank, type Codex, type Entry, type Tab } from '#lib/codex/catalog.ts';
	import { account } from '#lib/codex/account.svelte.ts';
	import { ownedEntries } from '#lib/codex/owned.ts';
	import AccountBar from '#lib/codex/AccountBar.svelte';
	import { makeLinker } from '#lib/codex/links.ts';
	import { correct, DEFAULT_OPTIONS, fold, makeMatcher, makeVocabulary, parseQuery, unique, type Query, type Term } from '#lib/codex/search.ts';
	import EntryView from '#lib/codex/EntryView.svelte';
	import Highlight from '#lib/codex/Highlight.svelte';
	import PrintSheet from '#lib/codex/PrintSheet.svelte';
	import SearchBar from '#lib/codex/SearchBar.svelte';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import ThemePicker from '#lib/ui/ThemePicker.svelte';
	import UserMenu from '#lib/ui/UserMenu.svelte';

	let codex = $state.raw<Codex | null>(null);
	let error = $state('');

	$effect(() => {
		auth.init();
		loadScionData().then(
			(d) => (codex = buildCodex(d)),
			(e: Error) => (error = e.message)
		);
	});

	/* ---------- Joueur connecté : favoris, personnage, réglages de sa table ---------- */
	const me = $derived(auth.ready ? (auth.user?.id ?? '') : null);
	$effect(() => {
		if (me === null) return;
		const table = untrack(() => page.url.searchParams.get('table') ?? '');
		untrack(() => account.load(me, table));
	});
	let onlyFavorites = $state(false);
	let onlyMine = $state(false);
	const owned = $derived(codex && account.character ? ownedEntries(codex, account.character.data ?? {}) : new Set<string>());
	const personal = $derived((onlyFavorites && account.installed) || onlyMine);
	/** Masquée par le MJ de la table choisie ; lui la voit encore, grisée. */
	const concealed = (e: Entry) => !account.isMj && account.has('codex_hidden', e.id);
	const wanted = (e: Entry) => !concealed(e) && (!onlyFavorites || account.has('codex_favorites', e.id)) && (!onlyMine || owned.has(e.id));

	const linker = $derived(codex && makeLinker(codex));

	/* ---------- Où on est : #onglet, #onglet/entrée, ou deux entrées comparées #a~b ---------- */
	const address = $derived(decodeURIComponent(page.url.hash.slice(1)).split('~'));
	const hash = $derived(address[0]);
	const second = $derived(address[1] === hash ? undefined : codex?.entries.get(address[1]));
	const other = $derived(second && !concealed(second) ? second : undefined);
	const asked = $derived(codex?.entries.get(hash));
	const entry = $derived(asked && !concealed(asked) ? asked : undefined);
	$effect(() => {
		if (entry) untrack(() => account.visited(entry));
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
		pick = e;
		open(e.tab);
	}
	/** L'adresse est figée au clic : une fois l'entrée ouverte, `pick` se vide et le lien change. */
	function choose(event: MouseEvent, e: Entry) {
		if (!pick || event.ctrlKey || event.metaKey || event.shiftKey) return;
		event.preventDefault();
		goto(hrefOf(e));
	}
	$effect(() => {
		if (entry) pick = null;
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

	/** Noms qui commencent par le texte, puis dont un mot commence ainsi, puis qui le contiennent. */
	const names = $derived(codex ? [...codex.entries.values()].map((e) => ({ entry: e, name: fold(e.name, DEFAULT_OPTIONS) })) : []);
	function suggest(text: string) {
		const t = fold(text, DEFAULT_OPTIONS);
		const rank = (n: string) => (n.startsWith(t) ? 0 : n.includes(` ${t}`) || n.includes(`'${t}`) ? 1 : n.includes(t) ? 2 : 3);
		return names
			.map(({ entry, name }) => ({ entry, r: rank(name), length: name.length }))
			.filter((x) => x.r < 3 && !concealed(x.entry))
			.sort((a, b) => a.r - b.r || a.length - b.length)
			.slice(0, 8)
			.map(({ entry }) => ({ entry, tab: codex!.tabs.get(entry.tab)!.label }));
	}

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

	/* ---------- Filtres et tri, gardés pour chaque onglet ---------- */
	let filters: Record<string, Record<string, string>> = $state({});
	const active = $derived((tab && filters[tab.id]) ?? {});
	let sort = $state<'sheet' | 'name' | 'level' | 'book'>('sheet');

	function setFilter(key: string, value: string) {
		if (tab) filters[tab.id] = { ...active, [key]: value };
	}
	const passes = (e: Entry, f: Record<string, string>) => Object.entries(f).every(([k, v]) => !v || e.filters[k]?.includes(v));

	const compare: Record<typeof sort, ((a: Entry, b: Entry) => number) | null> = {
		sheet: null,
		name: (a, b) => a.name.localeCompare(b.name, 'fr'),
		level: (a, b) => levelRank(a.level) - levelRank(b.level) || a.name.localeCompare(b.name, 'fr'),
		book: (a, b) => a.book.localeCompare(b.book, 'fr') || a.ref.localeCompare(b.ref, 'fr', { numeric: true })
	};

	/** Entrées trouvées, onglet par onglet, filtres de chaque onglet compris. */
	const found = $derived.by(() => {
		const out = new Map<string, Entry[]>();
		if (!codex) return out;
		const match = searching ? makeMatcher(query, options) : null;
		const by = compare[sort];
		for (const t of codex.tabs.values()) {
			const f = filters[t.id] ?? {};
			const list = t.entries.filter((e) => wanted(e) && passes(e, f) && (!match || match(options.nameOnly ? e.name : e.text)));
			out.set(t.id, by ? list.sort(by) : list);
		}
		return out;
	});
	const list = $derived((tab && found.get(tab.id)) ?? []);
	const total = $derived([...found.values()].reduce((n, l) => n + l.length, 0));
	const hits = $derived((searching || personal) && codex ? [...codex.tabs.values()].filter((t) => found.get(t.id)?.length) : []);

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

	/* Liste longue : affichée par paquets, pour rester fluide sur téléphone. */
	const PAGE = 80;
	let shown = $state(PAGE);
	$effect(() => {
		void list;
		shown = PAGE;
	});
	const visible = $derived(list.slice(0, Math.max(shown, at + 1)));

	/* Téléphone : l'entrée remplace la liste, on la montre depuis son début. */
	let detail: HTMLElement | undefined = $state();
	$effect(() => {
		if (entry && matchMedia('(max-width: 860px)').matches) detail?.scrollIntoView();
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
	<header class="page-head">
		<div class="ident">
			<p class="eyebrow">Scion</p>
			<h1 class="page-title">Codex</h1>
		</div>
		<div class="tools">
			{#if auth.user}<UserMenu />{:else if auth.ready}<a class="login" href={resolve('/')}>Se connecter</a>{/if}
			<ThemePicker />
		</div>
	</header>

	{#if error}
		<p class="info">Impossible de charger le Codex : {error}. Vérifie ta connexion, puis recharge la page.</p>
	{:else if !codex || !tab || !group}
		<p class="info" aria-busy="true">Ouverture du Codex…</p>
	{:else}
		<AccountBar {codex} {entry} bind:onlyFavorites bind:onlyMine />
		<SearchBar bind:terms bind:mode bind:input bind:options {suggest} found={total > 0} onopen={(e) => goto(hrefOf(e))} />

		{#if searching || personal}
			<nav class="hits" aria-label="Résultats par onglet">
				{#each hits as t (t.id)}
					<a class={['hit', { on: t.id === tab.id }]} href="#{t.id}">{t.label} <b>{found.get(t.id)!.length}</b></a>
				{:else}
					<p class="info">
						{#if searching}Aucun résultat{onlyFavorites ? ' dans tes favoris' : onlyMine ? ' sur ta fiche' : ' dans le Codex'}.
						{:else if onlyFavorites && !onlyMine}Pas encore de favori : touche l’étoile d’une entrée pour l’ajouter.
						{:else}Aucune entrée ne correspond.{/if}
						{#each corrections() as c (c.from)}
							<button type="button" class="btn" onclick={() => applyCorrection(c.from, c.to)}>Chercher « {c.to} »</button>
						{/each}
					</p>
				{/each}
			</nav>
		{/if}

		<div class={['tabs', { reading: !!entry }]}>
			<AnimatedTabs items={codex.groups} value={group.id} label="Chapitres" idPrefix="chapitre" onchange={(id) => open(lastTab[id] ?? codex!.groups.find((g) => g.id === id)!.tabs[0].id)} />
			<AnimatedTabs items={group.tabs} value={tab.id} label="Onglets de {group.label}" variant="underline" idPrefix="onglet" onchange={open} />
		</div>

		{#if asked && !entry}<p class="info">Cette entrée est masquée par le MJ de {account.table?.name}.</p>{/if}
		{#if unknown}<p class="info">Cette adresse ne correspond plus à une entrée du Codex. Voici l’onglet {tab.label}.</p>{/if}

		{#if pick}
			<p class="picking surface" role="status">
				<span>Choisis l’entrée à comparer avec <b>{pick.name}</b>, dans cet onglet ou un autre.</span>
				<a class="btn" href="#{pick.id}">Annuler</a>
			</p>
		{/if}

		<div class={['cols', { reading: !!entry, comparing: !!other }]}>
			<section class="list" aria-label={tab.label}>
				<div class="filters">
					{#each tab.filters as f (f.key)}
						<label>
							<span class="sr">{f.label}</span>
							<select value={active[f.key] ?? ''} class={{ on: active[f.key] }} onchange={(e) => setFilter(f.key, e.currentTarget.value)}>
								<option value="">{f.label} : tout</option>
								{#each f.options as o (o)}<option>{o}</option>{/each}
							</select>
						</label>
					{/each}
					<label>
						<span class="sr">Trier</span>
						<select bind:value={sort}>
							<option value="sheet">Tri : ordre du Sheet</option>
							<option value="name">Tri : alphabétique</option>
							{#if tab.hasLevels}<option value="level">Tri : par niveau</option>{/if}
							<option value="book">Tri : par livre</option>
						</select>
					</label>
				</div>
				<p class="count" role="status">
					{list.length} sur {tab.entries.length} dans {tab.label}{searching || personal ? `, ${total} dans tout le Codex` : ''}
					{#if Object.values(active).some(Boolean)}<button type="button" onclick={() => (filters[tab.id] = {})}>Retirer les filtres</button>{/if}
				</p>
				<ul>
					{#each visible as e (e.id)}
						<li>
							<a href={hrefOf(e)} onclick={(event) => choose(event, e)} class={{ on: e.id === entry?.id, dim: account.has('codex_hidden', e.id) }} aria-current={e.id === entry?.id ? 'true' : undefined}>
								<span class="name"><Highlight text={e.name} {query} {options} />{#if owned.has(e.id)}<span class="mark" title="Sur ma fiche">✓</span>{/if}{#if account.has('codex_favorites', e.id)}<span class="mark" title="Favori">★</span>{/if}</span>
								{#if e.sub}<span class="sub">{e.sub}</span>{/if}
							</a>
						</li>
					{/each}
				</ul>
				{#if visible.length < list.length}
					<button type="button" class="btn" onclick={() => (shown += PAGE)}>Afficher la suite ({list.length - visible.length})</button>
				{/if}
			</section>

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
					<p class="info empty">Choisis une entrée dans la liste.</p>
				{/if}
			</div>
		</div>

		{#if selection.length}
			<section class="selection surface" aria-label="Sélection à imprimer">
				<p>
					{#each selection as e (e.id)}
						<button type="button" title="Retirer de la sélection" aria-label="Retirer {e.name}" onclick={() => toggle(e)}>{e.name} ×</button>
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
	.login {
		min-height: 44px;
		display: inline-flex;
		align-items: center;
		color: var(--sub);
		font-size: 14px;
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
		font-size: 14px;
		text-decoration: none;
	}
	.hit b {
		color: var(--acc);
	}
	.hit:hover,
	.hit.on {
		border-color: var(--acc);
	}
	.tabs {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}
	.cols {
		display: grid;
		grid-template-columns: minmax(280px, 380px) minmax(0, 1fr);
		gap: 28px;
		align-items: start;
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}
	.filters {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
		gap: 8px;
	}
	select {
		width: 100%;
		min-height: 44px;
		padding: 0 10px;
		border-radius: 12px;
		border: 1px solid var(--line);
		background: var(--panel);
		color: var(--sub);
		font: inherit;
		font-size: 14px;
	}
	select.on {
		border-color: var(--acc);
		color: var(--text);
	}
	.count {
		margin: 0;
		font-size: 13px;
		color: var(--muted);
	}
	.count button {
		padding: 4px 6px;
		border: 0;
		background: none;
		color: var(--acc2);
		text-decoration: underline;
		cursor: pointer;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	li a {
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 2px;
		min-height: 52px;
		padding: 8px 14px;
		border-radius: 12px;
		color: inherit;
		text-decoration: none;
		transition: background-color 0.2s;
	}
	li a:hover {
		background: var(--chip);
	}
	li a.on {
		background: color-mix(in srgb, var(--acc) 16%, transparent);
	}
	li a.dim {
		opacity: 0.5;
	}
	.mark {
		margin-left: 8px;
		color: var(--acc);
		font-size: 13px;
	}
	li .name {
		color: var(--text);
	}
	li .sub {
		font-size: 13px;
		color: var(--muted);
	}
	.detail {
		min-width: 0;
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
		bottom: 12px;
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
		font-size: 13px;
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
		font-size: 13px;
		color: var(--muted);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
	/* La liste défile seule à côté de l'entrée sur ordinateur. */
	@media (min-width: 861px) {
		ul {
			max-height: 75vh;
			overflow-y: auto;
		}
		.detail {
			position: sticky;
			top: 20px;
		}
		.comparing {
			grid-template-columns: minmax(0, 1fr);
		}
		.comparing .list {
			display: none;
		}
		.comparing .detail {
			position: static;
		}
		.comparing .views {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media print {
		.page {
			display: none;
		}
	}
	/* Téléphone : la liste, ou l'entrée, jamais les deux. */
	@media (max-width: 860px) {
		.cols {
			grid-template-columns: minmax(0, 1fr);
		}
		.tabs.reading,
		.reading .list,
		.cols:not(.reading) .detail {
			display: none;
		}
		.to-list {
			display: inline-flex;
		}
	}
</style>
