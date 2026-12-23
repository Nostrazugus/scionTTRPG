<script lang="ts">
	import { replyDraft, revealArticle, type Article, type Draft } from '#lib/supabase/journal.ts';
	import { say } from '#lib/ui/toasts.svelte.ts';
	import Leaf from './Leaf.svelte';
	import { KINDS } from './journal.ts';
	import type { Journal } from './live.svelte.ts';
	import { relativeTime } from '#lib/time.ts';

	/** Brouillons de chacun ; pour le MJ, aussi ses textes cachés et ce que les joueurs lui confient. */
	interface Props {
		j: Journal;
		codex: string;
		onopen: (id: string) => void;
		onedit: (a: Article) => void;
		onresume: (d: Draft) => void;
		onprepare: () => void;
	}
	let { j, codex, onopen, onedit, onresume, onprepare }: Props = $props();
	const where = (a: { kind: Article['kind']; session_number: number | null }) => [KINDS[a.kind], a.session_number === null ? 'sans séance' : `séance ${a.session_number}`].join(' · ');
	let error = $state('');
	const notes: Record<string, string> = $state({});
	async function act(what: string, job: () => Promise<unknown>) {
		error = '';
		try {
			await job();
			await j.reload();
		} catch (e) {
			error = `${what} : ${(e as Error).message}.`;
		}
	}
</script>

{#if error}<p role="alert">{error}</p>{/if}
{#if j.isMj}
	<section class="card">
		<div class="head"><h2>Cachés jusqu’à révélation</h2><button type="button" class="btn primary" onclick={onprepare}>Préparer un texte</button></div>
		<p class="sub">Toi seul les vois. Un clic les montre à toute la table, avec la date du moment.</p>
		<ul class="lines">
			{#each j.hidden as a (a.id)}
				<li>
					<div class="stack"><button type="button" class="go name" onclick={() => onopen(a.id)}>{a.title || 'Sans titre'}</button><span class="sub">{where(a)}</span></div>
					<div class="row">
						{#if a.author_id === j.me}
							<button type="button" class="btn" onclick={() => act('Texte non révélé', async () => { await revealArticle(a.id); say('Révélé à toute la table.'); })}>Révéler maintenant</button>
							<button type="button" class="btn quiet" onclick={() => onedit(a)}>Modifier</button>
						{:else}<span class="sub">Préparé par {j.nameOf(a.author_id)}</span>{/if}
					</div>
				</li>
			{/each}
		</ul>
	</section>
	{#if j.toReview.length}
		<section class="card">
			<h2>À relire</h2>
			<p class="sub">Ta réponse va au joueur. Lui seul modifie son texte et le publie.</p>
			{#each j.toReview as d (d.id)}
				<details>
					<summary><span class="stack"><span class="name">{d.content.title || 'Sans titre'}</span><span class="sub">{where(d.content)} · {j.nameOf(d.author_id)} · {relativeTime(d.updated_at)}{d.mj_note ? ' · tu as répondu' : ''}</span></span></summary>
					<div class="review">
						<Leaf a={d.content} {codex} />
						<label class="field">Ta réponse
							<textarea rows="3" value={notes[d.id] ?? d.mj_note ?? ''} oninput={(e) => (notes[d.id] = e.currentTarget.value)}></textarea>
						</label>
						<div class="row"><button type="button" class="btn" disabled={notes[d.id] === undefined} onclick={() => act('Réponse non envoyée', async () => { await replyDraft(d.id, notes[d.id]); delete notes[d.id]; say('Réponse envoyée.'); })}>Envoyer la réponse</button></div>
					</div>
				</details>
			{/each}
		</section>
	{/if}
	{#if j.secrets.length}
		<section class="card">
			<h2>Écrits pour toi seul</h2>
			<ul class="lines">
				{#each j.secrets as a (a.id)}
					<li><div class="stack"><button type="button" class="go name" onclick={() => onopen(a.id)}>{a.title || 'Sans titre'}</button><span class="sub">{j.signature(a)} · {where(a)}</span></div>{#if j.isNew(a)}<span class="chip gold">Nouveau</span>{/if}</li>
				{/each}
			</ul>
		</section>
	{/if}
{/if}
{#if j.myDrafts.length || !j.isMj}
	<section class="card">
		<h2>{j.isMj ? 'Tes brouillons' : 'Mes brouillons'}</h2>
		<p class="sub">Gardés sur ton compte : tu les retrouves sur ton téléphone comme sur ton ordinateur.</p>
		<ul class="lines">
			{#each j.myDrafts as d (d.id)}
				<li>
					<div class="stack"><span class="name">{d.content.title || 'Sans titre'}</span><span class="sub">{where(d.content)} · {relativeTime(d.updated_at)}</span></div>
					<div class="row">
						{#if d.mj_note}<span class="chip gold">Le MJ a répondu</span>{:else if d.shared}<span class="chip">Chez le MJ</span>{/if}
						<button type="button" class="btn" onclick={() => onresume(d)}>Continuer</button>
					</div>
				</li>
			{:else}<li class="sub">Aucun brouillon.</li>{/each}
		</ul>
	</section>
{/if}

<style>
	.name {
		font: 400 1.25rem/1.3 var(--disp);
		color: var(--text);
	}
	.review {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding: 12px 0 20px;
	}
	summary {
		padding: 8px 0;
	}
</style>
