<script lang="ts">
	import type { Article } from '#lib/supabase/journal.ts';
	import Picture from '#lib/ui/Picture.svelte';
	import { filterArticles, KINDS, longDate, plural, timeline, type Filters } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	/** Recherche, filtres, article épinglé, puis les séances en frise. */
	let { j, selected, onopen }: { j: Journal; selected: string; onopen: (id: string) => void } = $props();
	const f = $state<Filters>({ text: '', session: '', kind: '', who: '' });
	const active = $derived(!!(f.text.trim() || f.session || f.kind || f.who));
	const found = $derived(filterArticles(j.shown, f));
	const pinned = $derived(active ? undefined : j.shown.find((a) => a.id === j.pinned));
	const sessions = $derived(timeline(found.filter((a) => a !== pinned)));
	const all = $derived(timeline(j.shown));
	const byName = (a: string, b: string) => a.localeCompare(b, 'fr');
	const authors = $derived([...new Set(j.shown.map((a) => a.author_id))].map((id) => ({ id, name: j.nameOf(id) })).sort((a, b) => byName(a.name, b.name)));
	const characters = $derived([...new Set(j.shown.flatMap((a) => a.signed_as ?? []))].sort(byName));
	let rows: HTMLElement | undefined = $state();
	// L'article ouvert reste visible dans la liste qui défile à part.
	$effect(() => {
		if (!selected || !rows || rows.scrollHeight <= rows.clientHeight) return;
		const on = rows.querySelector('[aria-current]')?.getBoundingClientRect();
		const box = rows.getBoundingClientRect();
		if (on && (on.top < box.top || on.bottom > box.bottom)) rows.scrollTop += on.top - box.top - box.height / 3;
	});
	/** Sur téléphone, les filtres se déplient. */
	let more = $state(false);
	const chosen = $derived([f.session, f.kind, f.who].filter(Boolean).length);
</script>

{#snippet card(a: Article)}
	{const news = $derived(j.newComments(a))}
	<button type="button" class={['item', { on: a.id === selected }]} aria-current={a.id === selected || undefined} onclick={() => onopen(a.id)}>
		{#if a.images[0]}<Picture path={a.images[0].url} name="" size={64} />{/if}
		<span class="words">
			<span class="top">{KINDS[a.kind]}{#if a.visibility === 'mj'}<span class="chip secret">MJ seulement</span>{/if}{#if j.isNew(a)}<span class="chip gold">Nouveau</span>{/if}</span>
			<span class="name">{a.title || 'Sans titre'}</span>
			<span class="sub">{[j.signature(a), a.comments.length && plural(a.comments.length, 'commentaire')].filter(Boolean).join(' · ')}</span>
			{#if news}<span class="news">{plural(news, 'nouveau commentaire', 'nouveaux commentaires')}</span>{/if}
		</span>
	</button>
{/snippet}

<div class="list">
	<input class="plain" type="search" bind:value={f.text} placeholder="Rechercher dans les articles…" aria-label="Rechercher dans les articles" />
	<button type="button" class={['btn quiet more', { on: chosen }]} aria-expanded={more} onclick={() => (more = !more)}>Filtrer{chosen ? ` · ${chosen}` : ''}</button>
	<div class={['filters', { more }]}>
		<label class="field">Séance
			<select bind:value={f.session}><option value="">Toutes</option>{#each all as s (s.number)}<option value={String(s.number ?? 'sans')}>{s.number === null ? 'Sans séance' : s.number}</option>{/each}</select>
		</label>
		<label class="field">Genre
			<select bind:value={f.kind}><option value="">Tous</option>{#each Object.entries(KINDS) as [k, label] (k)}<option value={k}>{label}</option>{/each}</select>
		</label>
		<label class="field">Auteur
			<select bind:value={f.who}>
				<option value="">Tous</option>
				<optgroup label="Joueurs">{#each authors as a (a.id)}<option value="j:{a.id}">{a.name}</option>{/each}</optgroup>
				{#if characters.length}<optgroup label="Personnages">{#each characters as c (c)}<option value="p:{c}">{c}</option>{/each}</optgroup>{/if}
			</select>
		</label>
	</div>
	<p class="sub" role="status">{active ? `${found.length} sur ${plural(j.shown.length, 'article')}` : plural(j.shown.length, 'article')}</p>
	<div class="rows" bind:this={rows}>
		{#if pinned}
			<section><h2>Épinglé par le MJ</h2>{@render card(pinned)}</section>
		{/if}
		{#each sessions as s (s.number)}
			<section>
				<h2>{s.number === null ? 'Sans séance' : `Séance ${s.number}`}<span class="sub">{longDate(s.date)}</span></h2>
				{#each s.articles as a (a.id)}{@render card(a)}{/each}
			</section>
		{:else}
			{#if active}<p class="info">Aucun article ne correspond.</p>{:else if !pinned}<p class="info">Aucun article pour l’instant. Écris le premier !</p>{/if}
		{/each}
	</div>
</div>

<style>
	.list,
	.rows,
	section {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
	}
	section {
		margin-top: 8px;
	}
	section h2 {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: 10px;
		padding: 0 4px;
		font: 600 0.9375rem/1.4 var(--body);
	}
	h2 .sub {
		font-weight: 400;
	}
	.filters {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 8px;
	}
	.filters select {
		padding: 0 8px;
		font-size: 0.9375rem;
	}
	.more:not(.filters) {
		display: none;
	}
	.item {
		display: flex;
		align-items: center;
		gap: 14px;
		width: 100%;
		padding: 12px;
		border: 1px solid var(--line);
		border-radius: 16px;
		background: color-mix(in srgb, var(--panel) 85%, transparent);
		text-align: left;
		cursor: pointer;
		transition:
			border-color 0.3s,
			transform 0.35s var(--ease-out);
	}
	.item:hover {
		border-color: color-mix(in srgb, var(--acc) 50%, transparent);
		transform: translateY(-2px);
	}
	.item.on {
		border-color: var(--acc);
		background: var(--chip);
	}
	.words {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 8px;
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.name {
		font: 400 1.25rem/1.2 var(--disp);
		color: var(--text);
	}
	.news {
		font-size: 0.8125rem;
		color: var(--acc2);
	}
	@media (min-width: 861px) {
		.list {
			max-height: max(320px, calc(var(--room, 100vh) - 16px));
		}
		.rows {
			min-height: 0;
			margin: -4px -12px -8px -4px;
			padding: 4px 12px 8px 4px;
			overflow-y: auto;
			overscroll-behavior: contain;
			scrollbar-width: thin;
			scrollbar-color: var(--line2) transparent;
		}
	}
	@media (max-width: 860px) {
		.more:not(.filters) {
			display: inline-flex;
			align-self: flex-start;
		}
		.filters:not(.more) {
			display: none;
		}
		.filters {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
