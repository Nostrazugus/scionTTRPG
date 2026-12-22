<script lang="ts">
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { loadScionData } from '#lib/data/scion-data.ts';
	import { buildCodex, levelRank, type Codex, type Entry, type Tab } from '#lib/codex/catalog.ts';
	import { DEFAULT_OPTIONS, makeMatcher, parseQuery, type Query, type Term } from '#lib/codex/search.ts';
	import EntryView from '#lib/codex/EntryView.svelte';
	import Highlight from '#lib/codex/Highlight.svelte';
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

	/* ---------- Où on est : #onglet ou #onglet/entrée ---------- */
	const hash = $derived(decodeURIComponent(page.url.hash.slice(1)));
	const entry = $derived(codex?.entries.get(hash));
	const tab = $derived<Tab | undefined>(codex?.tabs.get(hash.split('/')[0]) ?? codex?.tabs.get('pantheons'));
	const group = $derived(codex?.groups.find((g) => g.id === tab?.group));
	const unknown = $derived(!!codex && !!hash && !entry && !codex.tabs.has(hash));

	/** Dernier onglet ouvert dans chaque chapitre, pour y revenir. */
	const lastTab: Record<string, string> = {};
	$effect(() => {
		if (tab) lastTab[tab.group] = tab.id;
	});
	const open = (id: string) => goto(`#${id}`);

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
			const list = t.entries.filter((e) => passes(e, f) && (!match || match(options.nameOnly ? e.name : e.text)));
			out.set(t.id, by ? list.sort(by) : list);
		}
		return out;
	});
	const list = $derived((tab && found.get(tab.id)) ?? []);
	const total = $derived([...found.values()].reduce((n, l) => n + l.length, 0));
	const hits = $derived(searching && codex ? [...codex.tabs.values()].filter((t) => found.get(t.id)?.length) : []);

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
		if (!touch || at < 0) return;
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
		<SearchBar bind:terms bind:mode bind:input bind:options />

		{#if searching}
			<nav class="hits" aria-label="Résultats par onglet">
				{#each hits as t (t.id)}
					<a class={['hit', { on: t.id === tab.id }]} href="#{t.id}">{t.label} <b>{found.get(t.id)!.length}</b></a>
				{:else}
					<p class="info">Aucun résultat dans le Codex.</p>
				{/each}
			</nav>
		{/if}

		<div class={['tabs', { reading: !!entry }]}>
			<AnimatedTabs items={codex.groups} value={group.id} label="Chapitres" idPrefix="chapitre" onchange={(id) => open(lastTab[id] ?? codex!.groups.find((g) => g.id === id)!.tabs[0].id)} />
			<AnimatedTabs items={group.tabs} value={tab.id} label="Onglets de {group.label}" variant="underline" idPrefix="onglet" onchange={open} />
		</div>

		{#if unknown}<p class="info">Cette adresse ne correspond plus à une entrée du Codex. Voici l’onglet {tab.label}.</p>{/if}

		<div class={['cols', { reading: !!entry }]}>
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
					{list.length} sur {tab.entries.length} dans {tab.label}{searching ? `, ${total} dans tout le Codex` : ''}
					{#if Object.values(active).some(Boolean)}<button type="button" onclick={() => (filters[tab.id] = {})}>Retirer les filtres</button>{/if}
				</p>
				<ul>
					{#each visible as e (e.id)}
						<li>
							<a href="#{e.id}" class={{ on: e.id === entry?.id }} aria-current={e.id === entry?.id ? 'true' : undefined}>
								<span class="name"><Highlight text={e.name} {query} {options} /></span>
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
					{#key entry.id}
						<div class="enter">
							<EntryView {codex} {entry} {query} {options} prev={at > 0 ? list[at - 1] : undefined} next={at >= 0 ? list[at + 1] : undefined} />
						</div>
					{/key}
				{:else}
					<p class="info empty">Choisis une entrée dans la liste.</p>
				{/if}
			</div>
		</div>

		<p class="date">Data Scion du {dateLabel}</p>
	{/if}
</div>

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
