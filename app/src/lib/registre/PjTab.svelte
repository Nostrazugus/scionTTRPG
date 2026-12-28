<script lang="ts">
	import { resolve } from '$app/paths';
	import ArticleText from '#lib/journal/ArticleText.svelte';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import Links from './Links.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import PjSheet from './PjSheet.svelte';
	import Split from './Split.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { describe } from './pj.ts';
	import { plain, xpFor } from './registre.ts';
	import { relativeTime } from '#lib/time.ts';

	let { c, id, sheetHref, journalHref }: { c: Campaign; id: string; sheetHref: (id: string) => string; journalHref: string } = $props();
	const codexHref = $derived(`${resolve('/codex')}?table=${c.table.id}`);
	const p = $derived(c.pjs.find((x) => x.id === id));
	const active = $derived(new Set(c.active.map((x) => x.id)));
	/** Ses articles : signés de son nom, écrits par son joueur, ou qui parlent de lui. */
	const articles = $derived(p ? c.articles.filter((a) => a.author_id === (p.row.former_owner ?? p.owner) || plain(a.signed_as) === plain(p.name) || plain(`${a.title} ${a.body}`).includes(plain(p.name))) : []);
	const earned = $derived(p ? c.data.seances.reduce((n, s) => n + xpFor(s, p.id), 0) : 0);
	const portrait = $derived(p?.sheet.portrait);
	let shown = $state(false);
	let reloading = $state(false);
	async function reload() {
		reloading = true;
		await c.reload();
		reloading = false;
	}
</script>

<Split open={!!p} back="Les PJ" onback={() => c.go('pj')}>
	{#snippet list()}
		<Listing
			title="PJ" items={c.of('pj')} selected={id} onopen={(x) => c.go('pj', x)} action={reloading ? 'Lecture…' : 'Recharger les fiches'} onaction={reload} icon={reloading ? '…' : '↻'} empty="Aucun personnage à cette table."
			picture={(x) => c.portrait(x)}
			modes={[{ label: 'Actifs', keep: (i) => active.has(i.id) }, { label: 'Inactifs', keep: (i) => !active.has(i.id) }]}
		/>
	{/snippet}
	{#if p}
		<section class="card">
			<div class="head"><div class="row">{#if portrait}<button type="button" class="photo" aria-label="Portrait de {p.name}, voir en grand" onclick={() => (shown = true)}><Picture path={portrait} name={p.name} size={72} /></button>{/if}<h2 class="title">{p.name}</h2></div><div class="row">{#if p.owner === c.me && !c.archived}<button type="button" class="btn quiet" onclick={() => void c.npcOf(p.id)}>En faire un PNJ</button>{/if}<a class="btn" href={sheetHref(p.id)} target="_blank" rel="noopener">Ouvrir la fiche complète</a></div></div>
			<p class="sub">{[describe(p), `${p.row.former_owner ? 'Joué avant par' : 'Joué par'} ${p.player}`, p.row.updated_at && `fiche modifiée ${relativeTime(p.row.updated_at)}`].filter(Boolean).join(' · ')}</p>
			<PjSheet {c} {p} />
			<p class="sub">XP donnée dans les séances du registre : {earned}. Total sur la fiche : {p.sheet.xpTotale}.</p>
		</section>
		{#if shown && portrait}<Lightbox path={portrait} name="Portrait de {p.name}" onclose={() => (shown = false)} />{/if}
		<MjNotes {c} e={c.pjNote(p.id)} onwrite={(patch) => c.writePjNote(p.id, patch)} />
		<div class="two">
			{#key p.id}<Links {c} id={p.id} />{/key}
			<section class="card">
				<div class="head"><h2>Dans le Journal</h2><span class="sub">Lecture seule</span></div>
				{#if articles.length}
					<ul class="lines">
						{#each articles as a (a.id)}
							<li>
								<details>
									<summary>{a.title || 'Sans titre'}<span class="sub">{[a.signed_as || c.nameOf(a.author_id), a.session_number && `séance ${a.session_number}`].filter(Boolean).join(' · ')}</span></summary>
									<ArticleText text={a.body ?? ''} codex={codexHref} />
								</details>
							</li>
						{/each}
					</ul>
				{:else}<p class="sub">Aucun article de lui ou sur lui.</p>{/if}
				<a class="btn quiet" href={journalHref} target="_blank" rel="noopener">Ouvrir le Journal</a>
			</section>
		</div>
	{:else}
		<p class="info">Choisis un personnage. Le registre lit sa fiche, sans jamais la modifier.</p>
	{/if}
</Split>

<style>
	.photo {
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
	details {
		flex: 1;
	}
	summary {
		flex-wrap: wrap;
	}
</style>
