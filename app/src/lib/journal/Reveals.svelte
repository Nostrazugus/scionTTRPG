<script lang="ts">
	import { unreveal, type Reveal, type RevealKind } from '#lib/supabase/journal.ts';
	import Remove from '#lib/registre/Remove.svelte';
	import Lightbox from '#lib/ui/Lightbox.svelte';
	import Picture from '#lib/ui/Picture.svelte';
	import ArticleText from './ArticleText.svelte';
	import { longDate } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	/** Ce que le MJ a révélé : seulement le texte choisi, jamais son registre. */
	let { j, onplace }: { j: Journal; onplace: (id: string) => void } = $props();
	const GROUPS: [RevealKind, string][] = [['pnj', 'PNJ'], ['lieu', 'Lieux'], ['quete', 'Quêtes']];
	let kind = $state<RevealKind | ''>('');
	let text = $state('');
	let shown = $state<{ path: string; name: string } | null>(null);
	const fold = (v: string) => v.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
	const count = (k: RevealKind) => j.reveals.filter((r) => r.kind === k).length;
	/** Le dernier d'un genre vient d'être retiré : son bouton disparaît, on revient à « Tous ». */
	const only = $derived(kind && count(kind) ? kind : '');
	const found = $derived(j.reveals.filter((r) => (!only || r.kind === only) && fold(`${r.title} ${r.subtitle} ${r.body}`).includes(fold(text.trim()))));
	let error = $state('');
	async function drop(r: Reveal) {
		error = '';
		await unreveal(r).then(j.reload, (e: Error) => (error = `Non retiré : ${e.message}.`));
	}
	/** À qui, quand ce n'est pas à tout le monde. La base ne donne les noms qu'au MJ. */
	const reserved = (r: Reveal) => (j.isMj ? `Révélé seulement à ${r.targets.map((t) => j.characterName(t.character_id)).join(', ') || 'personne'}` : 'Pas révélé à toute la table');
</script>

<div class="row">
	<button type="button" class={['btn', { on: !only, quiet: only }]} aria-pressed={!only} onclick={() => (kind = '')}>Tous</button>
	{#each GROUPS as [k, label] (k)}{#if count(k)}<button type="button" class={['btn', { on: only === k, quiet: only !== k }]} aria-pressed={only === k} onclick={() => (kind = k)}>{label} · {count(k)}</button>{/if}{/each}
	<input class="plain" type="search" bind:value={text} placeholder="Rechercher…" aria-label="Rechercher parmi les révélations" />
</div>
{#each GROUPS as [k, label] (k)}
	{const list = $derived(found.filter((r) => r.kind === k))}
	{#if list.length}
		<section>
			<h2>{label}</h2>
			<div class="cards">
				{#each list as r (r.id)}
					<article class="card">
						<div class="top">
							{#if r.image}<button type="button" class="see" aria-label="{r.title}, voir l’image en grand" onclick={() => (shown = { path: r.image!, name: r.title })}><Picture path={r.image} name={r.title} size={76} /></button>{/if}
							<div class="stack"><h3>{r.title}</h3>{#if j.isNewReveal(r)}<span class="chip gold">Nouveau</span>{/if}{#if r.subtitle}<p class="sub">{r.subtitle}</p>{/if}</div>
						</div>
						{#if r.body}<ArticleText text={r.body} />{/if}
						<p class="sub">Révélé le {longDate(r.revealed_at)}{#if j.isMj && r.everyone}{' à toute la table'}{/if}</p>
						{#if !r.everyone}<span class="chip">{reserved(r)}</span>{/if}
						{#if j.placed.includes(r)}<button type="button" class="btn quiet onmap" onclick={() => onplace(r.id)}>Voir sur la carte</button>{/if}
						{#if j.isMj}<Remove label="Retirer du Journal" warn="Les joueurs ne le verront plus. Ton registre ne change pas." onremove={() => drop(r)} />{/if}
					</article>
				{/each}
			</div>
		</section>
	{/if}
{/each}
{#if error}<p role="alert">{error}</p>{/if}
{#if !found.length}<p class="info">Rien ne correspond.</p>{/if}
{#if shown}<Lightbox path={shown.path} name={shown.name} onclose={() => (shown = null)} />{/if}

<style>
	input {
		width: min(280px, 100%);
		margin-left: auto;
	}
	section {
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.cards {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
		align-items: start;
		gap: 16px;
	}
	.card {
		gap: 12px;
		padding: 18px;
		line-height: 1.55;
	}
	.top {
		display: flex;
		align-items: center;
		gap: 14px;
	}
	.top h3 {
		font: 400 1.375rem/1.25 var(--disp);
		color: var(--text);
	}
	.onmap {
		align-self: flex-start;
	}
	.chip {
		align-self: flex-start;
	}
	.see {
		padding: 0;
		border: 0;
		background: none;
		cursor: zoom-in;
	}
</style>
