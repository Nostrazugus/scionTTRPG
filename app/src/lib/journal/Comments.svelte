<script lang="ts">
	import { keep } from '#lib/kept.svelte.ts';
	import { addComment, deleteComment, editComment, type Article, type Comment } from '#lib/supabase/journal.ts';
	import ArticleText from './ArticleText.svelte';
	import { moment } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	let { j, a, codex }: { j: Journal; a: Article; codex: string } = $props();
	const roots = $derived(a.comments.filter((c) => !c.parent_id));
	const replies = (id: string) => a.comments.filter((c) => c.parent_id === id);

	/** Commentaire, réponse ou correction en cours ; un seul geste ouvert à la fois. */
	type Open = { what: 'reply' | 'edit' | 'remove'; id: string } | null;
	// svelte-ignore state_referenced_locally
	const mine = keep(`commentaire ${j.me} ${a.id}`, { text: '', open: null as Open, words: '' });
	if (mine.open?.what === 'remove') mine.open = null;
	/** Le champ prend le curseur quand on vient de l'ouvrir, pas quand on le retrouve. */
	let asked = false;
	let busy = $state(false);
	let error = $state('');
	const is = (what: 'reply' | 'edit' | 'remove', id: string) => mine.open?.what === what && mine.open.id === id;
	function start(what: 'reply' | 'edit' | 'remove', c: Comment) {
		asked = true;
		mine.open = { what, id: c.id };
		mine.words = what === 'edit' ? c.body : '';
		error = '';
	}
	function shut() {
		mine.open = null;
		mine.words = '';
	}
	async function act(job: () => Promise<unknown>, done = shut) {
		if (busy) return;
		busy = true;
		error = '';
		try {
			await job();
			done();
			await j.reload();
		} catch (e) {
			error = `Non enregistré : ${(e as Error).message}.`;
		} finally {
			busy = false;
		}
	}
	const keys = (send: () => void) => (e: KeyboardEvent) => {
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			send();
		}
	};
	function publish() {
		const body = mine.text.trim();
		// Une réponse commencée ailleurs reste ouverte.
		if (body) void act(() => addComment(a.id, j.me, body, null), () => void (mine.text = ''));
	}
	const send = (c: Comment) => {
		const body = mine.words.trim();
		if (body) void act(() => (mine.open?.what === 'edit' ? editComment(c.id, body) : addComment(a.id, j.me, body, c.id)));
	};
	const focus = (el: HTMLElement) => {
		if (asked) el.focus();
	};
</script>

{#snippet writer(c: Comment, label: string)}
	<form class="write" onsubmit={(e) => { e.preventDefault(); send(c); }}>
		<textarea class="plain" rows="2" aria-label={label} placeholder={label} bind:value={mine.words} onkeydown={keys(() => send(c))} {@attach focus}></textarea>
		<div class="row"><button class="btn" disabled={busy || !mine.words.trim()}>{mine.open?.what === 'edit' ? 'Enregistrer' : 'Répondre'}</button><button type="button" class="btn quiet" onclick={shut}>Annuler</button></div>
	</form>
{/snippet}

{#snippet one(c: Comment)}
	{const own = $derived(c.author_id === j.me)}
	<div class="comment">
		<p class="meta"><b>{j.nameOf(c.author_id)}</b>{#if c.author_id === j.table.created_by}<span class="chip gold">MJ</span>{/if}<span class="sub">{moment(c.created_at)}{c.updated_at ? ' (modifié)' : ''}</span>{#if j.isNewComment(c)}<span class="chip gold">Nouveau</span>{/if}</p>
		{#if is('edit', c.id)}{@render writer(c, 'Modifier ton commentaire')}
		{:else}
			<ArticleText text={c.body} {codex} short />
			{#if is('remove', c.id)}
				<div class="row"><button type="button" class="btn primary" disabled={busy} onclick={() => act(() => deleteComment(c.id))}>Confirmer : supprimer</button><button type="button" class="btn quiet" onclick={shut}>Garder</button></div>
			{:else}
				<div class="acts">
					<button type="button" class="go" onclick={() => start('reply', c)}>Répondre</button>
					{#if own}<button type="button" class="go" onclick={() => start('edit', c)}>Modifier</button>{/if}
					{#if own || j.isMj}<button type="button" class="go" onclick={() => start('remove', c)}>{own ? 'Supprimer' : 'Retirer'}</button>{/if}
				</div>
			{/if}
		{/if}
		{#if is('reply', c.id)}{@render writer(c, `Répondre à ${j.nameOf(c.author_id)}`)}{/if}
	</div>
{/snippet}

<section>
	<h2>Commentaires{a.comments.length ? ` · ${a.comments.length}` : ''}</h2>
	{#each roots as c (c.id)}
		{@render one(c)}
		{const list = $derived(replies(c.id))}
		{#if list.length}<div class="replies">{#each list as r (r.id)}{@render one(r)}{/each}</div>{/if}
	{/each}
	<form class="write" onsubmit={(e) => { e.preventDefault(); publish(); }}>
		<textarea class="plain" rows="2" aria-label="Écrire un commentaire" placeholder="Écrire un commentaire…" bind:value={mine.text} onkeydown={keys(publish)}></textarea>
		<button class="btn" disabled={busy || !mine.text.trim()}>Commenter</button>
	</form>
	{#if error}<p role="alert">{error}</p>{/if}
</section>

<style>
	section {
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding-top: 20px;
		border-top: 1px solid var(--line);
	}
	.comment {
		display: flex;
		flex-direction: column;
		gap: 4px;
		font-size: 1rem;
		line-height: 1.55;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px 10px;
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		gap: 0 20px;
		font-size: 0.875rem;
	}
	.acts .go {
		min-height: 36px;
		color: var(--sub);
	}
	.replies {
		display: flex;
		flex-direction: column;
		gap: 18px;
		margin-left: clamp(12px, 3vw, 32px);
		padding-left: clamp(12px, 2vw, 20px);
		border-left: 1px solid var(--line);
	}
	.write {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 8px;
	}
</style>
