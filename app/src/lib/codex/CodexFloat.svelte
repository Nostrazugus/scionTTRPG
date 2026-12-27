<script lang="ts">
	import { untrack } from 'svelte';
	import type { FicheData } from '#lib/fiche/types.ts';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import { auth } from '#lib/supabase/auth.svelte.ts';
	import FloatPanel from '#lib/ui/FloatPanel.svelte';
	import { account } from './account.svelte.ts';
	import type { Codex, Entry } from './catalog.ts';
	import EntryView from './EntryView.svelte';
	import { codexFloat } from './float.svelte.ts';
	import { fromHash, makeLinker } from './links.ts';
	import { makeNames } from './names.ts';
	import { ownedEntries } from './owned.ts';
	import { DEFAULT_OPTIONS, makeMatcher, parseQuery, type Query } from './search.ts';

	/** Chercher et lire le Codex sans quitter la fiche. */
	interface Props {
		codex: Codex | null;
		/** Fiche affichée derrière. */
		data: FicheData;
		/** Code de la table de la fiche. */
		table: string;
		/** Adresse de la page Codex. */
		href: string;
		right: number;
	}
	let { codex, data, table, href, right }: Props = $props();
	const MAX = 40;

	$effect(() => {
		const me = auth.user?.id ?? '';
		const asked = table;
		untrack(() => void (account.userId === me ? asked && account.useTable(asked) : account.load(me, asked)));
	});

	$effect(() => account.follow());

	let text = $state('');
	let panel: HTMLElement | undefined = $state();
	const linker = $derived(codex && makeLinker(codex));
	const names = $derived(codex && makeNames(codex));
	const owned = $derived(codex ? ownedEntries(codex, data) : new Set<string>());
	const concealed = (e: Entry) => !account.isMj && account.has('codex_hidden', e.id);

	const asked = $derived(codex?.entries.get(codexFloat.at));
	const entry = $derived(asked && !concealed(asked) ? asked : undefined);
	const tab = $derived(codex?.tabs.get(codexFloat.at));
	const recent = $derived(codex ? account.recent.map((r) => codex.entries.get(r.id)).filter((e): e is Entry => !!e && !concealed(e)).slice(0, 8) : []);
	const query = $derived<Query>({ mode: 'all', ...parseQuery(text) });
	const searching = $derived(text.trim().length > 1);
	/** Par le nom d'abord, puis dans le texte des entrées. */
	const found = $derived.by(() => {
		if (!codex || !names || !searching) return { byName: [], byText: [], more: 0 };
		const byName = names(text.trim(), concealed, MAX);
		const match = makeMatcher(query, DEFAULT_OPTIONS);
		const rest = query.terms.length ? [...codex.entries.values()].filter((e) => !concealed(e) && !byName.includes(e) && match(e.text)) : [];
		return { byName, byText: rest.slice(0, MAX), more: Math.max(0, rest.length - MAX) };
	});

	$effect(() => {
		if (entry) untrack(() => account.visited(entry));
	});
	// Chaque entrée se lit depuis son début.
	$effect(() => {
		void codexFloat.at;
		if (panel) panel.scrollTop = 0;
	});

	/** Les liens du Codex restent dans la fenêtre ; Ctrl ou ⌘ les ouvre en grand. */
	function onclickcapture(e: MouseEvent) {
		const link = (e.target as Element).closest<HTMLAnchorElement>('a[href^="#"]');
		if (!link) return;
		e.preventDefault();
		const id = fromHash(link.getAttribute('href')!);
		if (e.ctrlKey || e.metaKey || e.shiftKey) return void window.open(`${href}#${id}`, '_blank', 'noopener');
		text = '';
		codexFloat.show(id);
	}
	const where = (e: Entry) => [codex!.tabs.get(e.tab)!.label, e.sub].filter(Boolean).join(' · ');
</script>

{#snippet row(e: Entry)}
	<li>
		<a href="#{e.id}">
			<span class="what"><b>{e.name}</b><small>{where(e)}</small></span>
			{#if owned.has(e.id)}<span class="mine">Sur {account.whose ? `la fiche ${account.whose}` : 'ta fiche'}</span>{/if}
		</a>
	</li>
{/snippet}
{#snippet tools()}<a class="big" href="{href}{codexFloat.at && `#${codexFloat.at}`}" target="_blank" rel="noopener">Ouvrir en grand</a>{/snippet}

<FloatPanel title="Codex" what="le Codex" width={460} {right} place={tray.prefs.placeCodex} onplace={(p) => tray.setPref('placeCodex', p)} onclose={() => (codexFloat.open = false)} bind:panel {tools}>
	<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events : seuls les liens, déjà accessibles au clavier, réagissent -->
	<div class="codex" {onclickcapture}>
		<input type="search" bind:value={text} placeholder="Chercher dans le Codex…" aria-label="Chercher dans le Codex" autocomplete="off" enterkeyhint="search" />
		{#if !codex}
			<p class="note" aria-busy="true">Ouverture du Codex…</p>
		{:else if searching}
			{const names = $derived(found.byName.length)}
			<p class="note" role="status">{names ? `${names === MAX ? `Les ${MAX} premiers noms` : names > 1 ? `${names} noms trouvés` : '1 nom trouvé'}, tous onglets confondus` : found.byText.length ? 'Aucun nom ne correspond' : 'Aucun résultat dans le Codex'}</p>
			{#if names}<ul>{#each found.byName as e (e.id)}{@render row(e)}{/each}</ul>{/if}
			{#if found.byText.length}
				<h3>Dans le texte</h3>
				<ul>{#each found.byText as e (e.id)}{@render row(e)}{/each}</ul>
				{#if found.more}<p class="note">Et {found.more} de plus : précise ta recherche.</p>{/if}
			{/if}
		{:else if codexFloat.at}
			<button type="button" class="btn back" onclick={() => codexFloat.back()}>← Retour</button>
			{#if entry}
				{#key entry.id}<EntryView {codex} linker={linker!} {entry} owned={owned.has(entry.id)} {query} options={DEFAULT_OPTIONS} compact />{/key}
			{:else if tab}
				<h3>{tab.label}</h3>
				<ul>{#each tab.entries.filter((e) => !concealed(e)) as e (e.id)}{@render row(e)}{/each}</ul>
			{:else}<p class="note">{asked ? 'Cette entrée est masquée par le MJ.' : 'Cette entrée n’existe plus dans le Codex.'}</p>{/if}
		{:else if recent.length}
			<h3>Ouverts récemment</h3>
			<ul>{#each recent as e (e.id)}{@render row(e)}{/each}</ul>
		{:else}<p class="note">Cherche un Talent, un Don, une règle… par son nom ou par un mot de son texte.</p>{/if}
	</div>
</FloatPanel>

<style>
	.codex {
		display: flex;
		flex-direction: column;
		gap: 16px;
		min-width: 0;
	}
	input {
		min-height: 48px;
		padding: 0 14px;
		border: 1px solid var(--line2);
		border-radius: 12px;
		background: var(--bg);
		color: var(--text);
		font: inherit;
		font-size: 1rem;
	}
	.big {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		padding: 0 10px;
		color: var(--acc2);
		font-size: 0.875rem;
		text-underline-offset: 3px;
	}
	.back {
		align-self: flex-start;
	}
	h3 {
		font: 600 0.8125rem/1.4 var(--body);
		color: var(--acc2);
	}
	.note {
		margin: 0;
		font-size: 0.875rem;
		line-height: 1.5;
		color: var(--sub);
	}
	ul {
		margin: 0 -12px;
		padding: 0;
		list-style: none;
	}
	li a {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 56px;
		padding: 6px 12px;
		border-radius: 12px;
		color: var(--text);
		text-decoration: none;
	}
	li a:hover {
		background: var(--chip);
	}
	.what {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		overflow-wrap: anywhere;
	}
	b {
		font-weight: 500;
		font-size: 0.9375rem;
		line-height: 1.4;
	}
	small {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.mine {
		flex-shrink: 0;
		padding: 3px 10px;
		border-radius: 999px;
		background: color-mix(in srgb, var(--acc) 18%, transparent);
		color: var(--acc2);
		font-size: 0.8125rem;
	}
</style>
