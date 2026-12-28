<script lang="ts">
	import { untrack } from 'svelte';
	import '#lib/styles/fiche.css';
	import '#lib/styles/registre.css';
	import { afterNavigate, beforeNavigate, goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import ArticleList from '#lib/journal/ArticleList.svelte';
	import ArticleView from '#lib/journal/ArticleView.svelte';
	import Editor from '#lib/journal/Editor.svelte';
	import { farewell } from '#lib/journal/journal.ts';
	import Export from '#lib/journal/Export.svelte';
	import { Journal } from '#lib/journal/live.svelte.ts';
	import Places from '#lib/journal/Places.svelte';
	import Preparation from '#lib/journal/Preparation.svelte';
	import Reveals from '#lib/journal/Reveals.svelte';
	import { Writing } from '#lib/journal/writing.svelte.ts';
	import { characterName } from '#lib/fiche/types.ts';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import { connected } from '#lib/supabase/failure.ts';
	import { MissingScript } from '#lib/supabase/journal.ts';
	import { getTableByCode } from '#lib/supabase/tables.ts';
	import { latestCode, renaming, stableCode } from '#lib/table/codes.svelte.ts';
	import AnimatedTabs from '#lib/ui/AnimatedTabs.svelte';
	import LoadError from '#lib/ui/LoadError.svelte';
	import { fill } from '#lib/ui/fill.ts';
	import { complain, say } from '#lib/ui/toasts.svelte.ts';

	const code = $derived(stableCode(page.url.searchParams.get('table') ?? ''));
	const link = $derived(encodeURIComponent(latestCode(code)));
	const me = $derived(auth.user?.id ?? '');
	const wanted = $derived(page.url.searchParams.get('vue') ?? '');
	const asked = $derived(page.url.searchParams.get('article') ?? '');

	const place = $derived(page.url.searchParams.get('lieu') ?? '');

	let j = $state.raw<Journal | null>(null);
	let status = $state<'loading' | 'ready' | 'missing' | 'refused' | 'script' | 'error'>('loading');
	let error = $state('');
	let retry = $state(0);
	$effect(() => {
		const [from, user] = [code, me];
		void retry;
		if (!user) return;
		status = 'loading';
		let left = false;
		connected(async () => {
			const table = from ? await getTableByCode(untrack(() => latestCode(from))) : null;
			if (left) return;
			if (!table) return void (status = 'missing');
			const opened = await Journal.open(table, user);
			if (left) return;
			j = opened;
			status = opened ? 'ready' : 'refused';
			const gone = untrack(() => page.url.searchParams.get('adieu'));
			const character = opened?.isMj && opened.characters.find((x) => x.id === gone);
			if (!character) return;
			// L'adresse d'abord : recharger la page ne rouvre pas le modèle.
			const url = new URL(page.url.href);
			url.searchParams.delete('adieu');
			await goto(`${url.pathname}${url.search}`, { replaceState: true, reset: false });
			if (!left) write({ text: farewell(characterName(character)) });
		}).catch((e: Error) => {
			if (left) return;
			error = e.message;
			status = e instanceof MissingScript ? 'script' : 'error';
		});
		return () => {
			left = true;
			j = null;
		};
	});
	$effect(() => j?.start());

	const toPrepare = $derived(j ? j.hidden.length + j.toReview.length + j.myDrafts.length : 0);
	const count = (label: string, n: number) => (n ? `${label} · ${n}` : label);
	const tabs = $derived(
		j
			? [
					{ id: 'articles', label: 'Articles' },
					...(j.reveals.length ? [{ id: 'reveles', label: count('Révélés', j.reveals.length) }] : []),
					...(j.placed.length ? [{ id: 'carte', label: count('Carte', j.placed.length) }] : []),
					{ id: 'preparation', label: count(j.isMj ? 'En préparation' : 'Mes brouillons', toPrepare) }
				]
			: []
	);
	const view = $derived(tabs.some((t) => t.id === wanted) ? wanted : 'articles');
	/** Sans choix, l'écran large montre l'article épinglé ou le plus récent. */
	const article = $derived(j?.articles.find((a) => a.id === asked));
	const first = $derived(j?.shown.find((a) => a.id === j!.pinned) ?? j?.shown[0]);
	const read = $derived(article ?? (asked ? undefined : first));

	let body: HTMLElement | undefined = $state();
	/** L'onglet et l'article sont dans l'adresse : « Précédent » y revient. */
	function go(to: string, id = '', lieu = '') {
		const url = new URL(page.url.href);
		if (to === 'articles') url.searchParams.delete('vue');
		else url.searchParams.set('vue', to);
		if (id) url.searchParams.set('article', id);
		else url.searchParams.delete('article');
		if (lieu) url.searchParams.set('lieu', lieu);
		else url.searchParams.delete('lieu');
		void goto(`${url.pathname}${url.search}`, { reset: false });
	}
	/** Sur téléphone, l'article remplace la liste : au retour, elle reprend où on l'a laissée. */
	let left = 0;
	afterNavigate((nav) => {
		if (renaming.now || nav.from?.route.id !== nav.to?.route.id) return;
		if (view === 'articles' && !asked && nav.from?.url.searchParams.get('article') && innerWidth <= 860) scrollTo(0, left);
		else if ((body?.getBoundingClientRect().top ?? 0) < 0) body!.scrollIntoView();
	});

	/** Le lieu sur la carte ; dans « Révélés » si aucun lieu n'y a sa place. */
	const goPlace = (id: string) => go(j?.placed.length ? 'carte' : 'reveles', '', id);

	let writing = $state.raw<Writing | null>(null);
	let exporting = $state(false);
	function write(from: ConstructorParameters<typeof Writing>[1] = {}) {
		writing = new Writing(j!, from);
		scrollTo({ top: 0 });
	}
	function written(id?: string) {
		const made = writing;
		writing = null;
		scrollTo({ top: 0 });
		if (id && made) say(made.entry ? 'Article enregistré.' : { tous: 'Article publié.', mj: 'Envoyé au MJ.', cache: 'Texte gardé, caché aux joueurs.' }[made.content.visibility]);
		if (id) go(made?.content.visibility === 'cache' ? 'preparation' : 'articles', made?.content.visibility === 'cache' ? '' : id);
	}
	beforeNavigate((nav) => {
		if (renaming.now) return;
		if (view === 'articles' && !asked) left = scrollY;
		if (!writing || nav.willUnload) return;
		if (!writing.unsaved) return void (writing = null);
		nav.cancel();
		if (writing.entry) return complain('Enregistre ou annule tes modifications avant de quitter cette page.');
		// Le brouillon part d'abord, puis la page demandée s'ouvre. S'il ne part pas, on reste, et l'erreur s'affiche.
		const { to } = nav;
		const delta = nav.type === 'popstate' ? nav.delta : 0;
		void writing.save().then(() => {
			say('Brouillon enregistré.');
			if (delta) history.go(delta);
			else if (to) void goto(to.url);
		}, () => {});
	});

	const back = $derived(code ? `${resolve('/table')}?code=${link}` : resolve('/'));
	const codex = $derived(`${resolve('/codex')}?table=${j?.table.id ?? ''}`);
	const sheetHref = (id: string) => `${resolve('/fiche')}?table=${link}&char=${encodeURIComponent(id)}`;
	const MESSAGES = {
		missing: 'Cette table est introuvable.',
		refused: 'Le Journal est réservé aux membres de cette table.',
		script: 'Le nouveau Journal attend encore son script Supabase.'
	};
</script>

<svelte:window onbeforeunload={(e) => writing?.unsaved && e.preventDefault()} />
<svelte:head>
	<title>Journal · {j?.table.name ?? 'Scion'}</title>
</svelte:head>

<div class="page reg sheet">
	{#if status === 'loading'}
		<p class="info" aria-busy="true">Ouverture du Journal…</p>
	{:else if status !== 'ready' || !j}
		<a class="back" href={back}>← Retour</a>
		{#if status in MESSAGES}<p class="info">{MESSAGES[status as keyof typeof MESSAGES]}</p>
		{:else}<LoadError what="Impossible d’ouvrir le Journal" {error} retry={() => retry++} />{/if}
	{:else}
		{#if writing}
			{#key writing}<Editor w={writing} {codex} onclose={written} />{/key}
		{:else if exporting}
			<Export {j} onclose={() => (exporting = false)} />
		{:else}
			<header>
				<div class="ident">
					<p class="eyebrow">Journal de campagne</p>
					<h1>{j.table.name}</h1>
				</div>
				<button type="button" class="btn quiet" onclick={() => (exporting = true)}>Exporter</button>
				<button type="button" class="btn primary" onclick={() => write()}>Nouvel article</button>
			</header>
			<AnimatedTabs items={tabs} value={view} label="Parties du Journal" variant="underline" idPrefix="journal" panel="journal-panel" onchange={(t) => go(t)} />
			{#if j.stale}<p class="info" role="alert">Mise à jour impossible : {j.stale}. <button type="button" class="go" onclick={() => j?.reload()}>Réessayer</button></p>{/if}
			<div class="body" role="tabpanel" id="journal-panel" aria-labelledby="journal-{view}" bind:this={body}>
				{#if view === 'articles'}
					<div class={['split', { open: asked }]}>
						<div class="left" {@attach fill}><ArticleList {j} selected={read?.id ?? ''} onopen={(id) => go('articles', id)} /></div>
						<div class="right">
							<button type="button" class="btn quiet return" onclick={() => go('articles')}>← Les articles</button>
							{#if read}
								{#key read.id}<div class="enter"><ArticleView {j} a={read} {codex} {sheetHref} onplace={goPlace} onedit={() => write({ entry: read })} onremoved={() => go(read.visibility === 'cache' ? 'preparation' : 'articles')} /></div>{/key}
							{:else if asked}<p class="info">Cet article n’existe plus, ou il ne t’est pas destiné.</p>{/if}
						</div>
					</div>
				{:else if view === 'reveles'}<Reveals {j} onplace={goPlace} />
				{:else if view === 'carte'}<Places {j} asked={place} onplace={(id) => go('carte', '', id)} onarticle={(id) => go('articles', id)} onwrite={(r) => write({ places: [r.id] })} />
				{:else}<Preparation {j} {codex} onopen={(id) => go('articles', id)} onedit={(entry) => write({ entry })} onresume={(draft) => write({ draft })} onprepare={() => write({ visibility: 'cache' })} />{/if}
			</div>
		{/if}
	{/if}
</div>

<style>
	.page {
		margin: 0 auto;
		padding: clamp(20px, 3vw, 40px) var(--page-pad) 96px;
		gap: 20px;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 10px;
	}
	.ident {
		flex: 1 1 260px;
		min-width: 0;
	}
	h1 {
		font-size: clamp(1.75rem, 4vw, 2.5rem);
		line-height: 1.15;
		overflow-wrap: anywhere;
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	.split {
		display: grid;
		grid-template-columns: minmax(0, 400px) minmax(0, 1fr);
		align-items: start;
		gap: 28px;
	}
	.right {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	.return {
		display: none;
	}
	/* La liste défile à part et reste à l'écran ; la marge du bas de la page passe sous l'article. */
	@media (min-width: 861px) {
		.split {
			margin-bottom: -80px;
		}
		.left {
			position: sticky;
			top: calc(var(--bar-h) + 16px);
			min-width: 0;
		}
		.right {
			padding-bottom: 80px;
		}
	}
	@media (max-width: 1080px) {
		.split {
			grid-template-columns: minmax(0, 320px) minmax(0, 1fr);
			gap: 20px;
		}
	}
	@media (max-width: 860px) {
		.split {
			grid-template-columns: minmax(0, 1fr);
		}
		.split.open .left,
		.split:not(.open) .right {
			display: none;
		}
		.return {
			display: inline-flex;
			align-self: flex-start;
		}
	}
	@media print {
		:global(html),
		:global(body) {
			background: #fff !important;
			color-scheme: light !important;
		}
		.page {
			padding: 0;
			max-width: none;
		}
	}
</style>
