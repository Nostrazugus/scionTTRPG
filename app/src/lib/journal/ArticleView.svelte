<script lang="ts">
	import Remove from '#lib/registre/Remove.svelte';
	import { pinArticle, revealArticle, type Article } from '#lib/supabase/journal.ts';
	import Picture from '#lib/ui/Picture.svelte';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import ArticlePlaces from './ArticlePlaces.svelte';
	import Comments from './Comments.svelte';
	import Leaf from './Leaf.svelte';
	import { EMOJIS, KINDS, longDate, moment, sessionDate } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	interface Props {
		j: Journal;
		a: Article;
		codex: string;
		sheetHref: (id: string) => string;
		onplace: (id: string) => void;
		onedit: () => void;
		onremoved: () => void;
	}
	let { j, a, codex, sheetHref, onplace, onedit, onremoved }: Props = $props();
	const mine = $derived(a.author_id === j.me);
	const signer = $derived(j.signer(a));
	const date = $derived(longDate(a.session_date ?? sessionDate(j.articles, a.session_number)));
	let error = $state('');
	async function act(what: string, job: () => Promise<unknown>) {
		error = '';
		await job().catch((e: Error) => (error = `${what} : ${e.message}.`));
	}
	const pin = () => act('Épingle non changée', async () => {
		await pinArticle(j.table.id, j.pinned === a.id ? null : a.id);
		await j.reload();
	});
</script>

<article class="card">
	<div class="row">
		<span class="chip">{KINDS[a.kind]}</span>
		{#if a.visibility === 'mj'}<span class="chip secret">MJ seulement</span>{:else if a.visibility === 'cache'}<span class="chip secret">Caché</span>{/if}
		{#if j.pinned === a.id}<span class="chip">Épinglé</span>{/if}
		{#if j.isNew(a)}<span class="chip gold">Nouveau</span>{/if}
		<span class="sub">{[a.session_number !== null && `Séance ${a.session_number}`, date, `${a.visibility === 'cache' ? 'écrit' : 'publié'} le ${moment(a.created_at)}${a.updated_at && a.updated_at !== a.created_at ? ' (modifié)' : ''}`].filter(Boolean).join(' · ')}</span>
	</div>
	<Leaf {a} {codex}>
		{#snippet byline()}
			<div class="who">
				<Picture path={signer?.data?.portrait} name={a.signed_as || j.nameOf(a.author_id)} />
				<p>
					{#if signer}<a href={sheetHref(signer.id)} title="Ouvrir sa fiche">{a.signed_as}</a>{:else}{a.signed_as || j.nameOf(a.author_id)}{/if}
					{#if a.author_id === j.table.created_by}<span class="mj">MJ</span>{/if}
					{#if a.signed_as}<span class="by">écrit par {j.nameOf(a.author_id)}</span>{/if}
				</p>
			</div>
		{/snippet}
	</Leaf>
	{#key a.id}<ArticlePlaces {j} {a} {onplace} />{/key}
	{#if mine || j.isMj}
		<div class="row">
			{#if mine && a.visibility === 'cache'}<button type="button" class="btn" onclick={() => act('Texte non révélé', async () => { await revealArticle(a.id); await j.reload(); say('Révélé à toute la table.'); })}>Révéler maintenant</button>{/if}
			{#if mine}<button type="button" class="btn quiet" onclick={onedit}>Modifier</button>{/if}
			{#if j.isMj && a.visibility === 'tous'}<button type="button" class="btn quiet" onclick={pin}>{j.pinned === a.id ? 'Ne plus épingler' : 'Épingler en haut'}</button>{/if}
			{#key a.id}<Remove label={mine ? 'Supprimer' : 'Retirer l’article'} warn="Ses commentaires et ses images partent aussi." onremove={() => act('Article non supprimé', async () => { await j.remove(a); onremoved(); say('Article supprimé.'); })} />{/key}
		</div>
	{/if}
	{#if error}<p role="alert">{error}</p>{/if}
	<div class="row" role="group" aria-label="Réactions">
		{#each Object.entries(EMOJIS) as [emoji, label] (emoji)}
			{const who = $derived(a.reactions.filter((r) => r.emoji === emoji).map((r) => r.user_id))}
			<button type="button" class={['btn quiet react', { on: who.includes(j.me) }]} aria-pressed={who.includes(j.me)} aria-label="{label} : {who.length}" title={who.length ? who.map(j.nameOf).join(', ') : label} onclick={() => act('Réaction non enregistrée', () => j.toggle(a, emoji))}>{emoji}{#if who.length}<span>{who.length}</span>{/if}</button>
		{/each}
	</div>
	{#key a.id}<Comments {j} {a} {codex} />{/key}
</article>

<style>
	.who {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.who p {
		font-size: 1rem;
		line-height: 1.4;
		color: var(--text);
	}
	.who a {
		color: var(--acc2);
		text-underline-offset: 4px;
	}
	.by {
		display: block;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.mj {
		margin-left: 6px;
		padding: 1px 8px;
		border-radius: 999px;
		background: none;
		box-shadow: inset 0 0 0 1px var(--acc);
		color: var(--acc2);
		font-size: 0.75rem;
		font-weight: 600;
	}
	.react {
		gap: 6px;
		padding: 0 14px;
	}
</style>
