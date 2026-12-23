<script lang="ts">
	import type { JournalPreview, Member } from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';

	let { entries, members, href }: { entries: JournalPreview[]; members: Member[]; href: string } = $props();

	function author(e: JournalPreview) {
		const name = members.find((m) => m.user_id === e.author_id)?.display_name ?? 'Joueur';
		return e.signed_as ? `${e.signed_as} (${name})` : name;
	}
</script>

<section class="journal surface">
	<header>
		<h2>Journal</h2>
		<a class="btn" {href}>Ouvrir le Journal</a>
	</header>
	{#if entries.length === 0}
		<p class="info">Aucun article pour l'instant.</p>
	{:else}
		<ul>
			{#each entries as e (e.id)}
				<li>
					<a href="{href}&article={e.id}">
						<span class="title">{e.title || 'Sans titre'}</span>
						<span class="meta">
							{author(e)} · {relativeTime(e.created_at)}{#if e.session_number}{` · séance ${e.session_number}`}{/if}
						</span>
						{#if e.isNew || e.newComments}
							<span class="marks">
								{#if e.isNew}<span class="mark">Nouveau</span>{/if}
								{#if e.newComments}<span class="mark">{e.newComments} {e.newComments > 1 ? 'nouveaux commentaires' : 'nouveau commentaire'}</span>{/if}
							</span>
						{/if}
					</a>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.journal {
		padding: 24px 28px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	header {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
	}
	h2 {
		font-size: 1.75rem;
		color: var(--acc2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	li a {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: 4px 14px;
		padding: 12px 0;
		color: inherit;
		text-decoration: none;
	}
	li a:hover .title {
		color: var(--acc);
	}
	.title {
		font: 400 1.25rem var(--disp);
		color: var(--text);
		transition: color 0.2s;
	}
	.meta {
		font-size: 0.875rem;
		color: var(--muted);
	}
	.marks {
		display: flex;
		gap: 6px;
	}
	.mark {
		padding: 2px 10px;
		border-radius: 999px;
		background: var(--acc);
		color: var(--onacc);
		font-size: 0.75rem;
		font-weight: 600;
	}
</style>
