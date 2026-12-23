<script lang="ts">
	import { addComment, deleteComment, editComment, type Article, type Comment } from '#lib/supabase/journal.ts';
	import ArticleText from './ArticleText.svelte';
	import { moment } from './journal.ts';
	import type { Journal } from './live.svelte.ts';

	let { j, a, codex }: { j: Journal; a: Article; codex: string } = $props();
	const roots = $derived(a.comments.filter((c) => !c.parent_id));
	const replies = (id: string) => a.comments.filter((c) => c.parent_id === id);

	let text = $state('');
	/** Un seul geste ouvert à la fois. */
	let open = $state<{ what: 'reply' | 'edit' | 'remove'; id: string } | null>(null);
	let words = $state('');
	let busy = $state(false);
	let error = $state('');
	const is = (what: 'reply' | 'edit' | 'remove', id: string) => open?.what === what && open.id === id;
	function start(what: 'reply' | 'edit' | 'remove', c: Comment) {
		open = { what, id: c.id };
		words = what === 'edit' ? c.body : '';
		error = '';
	}
	async function act(job: () => Promise<unknown>) {
		if (busy) return false;
		busy = true;
		error = '';
		try {
			await job();
			open = null;
			await j.reload();
			return true;
		} catch (e) {
			error = `Non enregistré : ${(e as Error).message}.`;
			return false;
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
	async function publish() {
		const body = text.trim();
		if (body && (await act(() => addComment(a.id, j.me, body, null)))) text = '';
	}
	const send = (c: Comment) => {
		const body = words.trim();
		if (body) void act(() => (open?.what === 'edit' ? editComment(c.id, body) : addComment(a.id, j.me, body, c.id)));
	};
	const focus = (el: HTMLElement) => el.focus();
</script>

{#snippet writer(c: Comment, label: string)}
	<form class="write" onsubmit={(e) => { e.preventDefault(); send(c); }}>
		<textarea class="plain" rows="2" aria-label={label} placeholder={label} bind:value={words} onkeydown={keys(() => send(c))} {@attach focus}></textarea>
		<div class="row"><button class="btn" disabled={busy || !words.trim()}>{open?.what === 'edit' ? 'Enregistrer' : 'Répondre'}</button><button type="button" class="btn quiet" onclick={() => (open = null)}>Annuler</button></div>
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
				<div class="row"><button type="button" class="btn primary" disabled={busy} onclick={() => act(() => deleteComment(c.id))}>Confirmer : supprimer</button><button type="button" class="btn quiet" onclick={() => (open = null)}>Garder</button></div>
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
	<form class="write" onsubmit={(e) => { e.preventDefault(); void publish(); }}>
		<textarea class="plain" rows="2" aria-label="Écrire un commentaire" placeholder="Écrire un commentaire…" bind:value={text} onkeydown={keys(() => void publish())}></textarea>
		<button class="btn" disabled={busy || !text.trim()}>Commenter</button>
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
