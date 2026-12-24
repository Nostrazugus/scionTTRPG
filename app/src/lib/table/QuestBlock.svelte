<script lang="ts">
	import { keep } from '#lib/kept.svelte.ts';
	import {
		addQuestStep,
		deleteQuestStep,
		restoreQuestStep,
		saveQuest,
		setQuestStepValidated,
		type Quest,
		type QuestStep
	} from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';
	import { toasts } from '#lib/ui/toasts.svelte.ts';

	interface Props {
		tableId: string;
		me: string;
		isMj: boolean;
		readonly: boolean;
		quest: Quest;
		steps: QuestStep[];
		nameOf: (id: string) => string;
		/** Après chaque modification : prévient les autres joueurs. */
		onchanged: () => void;
	}
	let { tableId, me, isMj, readonly, quest = $bindable(), steps = $bindable(), nameOf, onchanged }: Props = $props();

	/** Ce que j'écris, et la version du texte d'où je suis parti. */
	// svelte-ignore state_referenced_locally
	const mine = keep(`quete ${tableId} ${me}`, { editing: false, text: '', from: null as string | null, step: '' });
	const editing = $derived(mine.editing && !readonly);
	/** Quelqu'un a enregistré un autre texte pendant ce temps. */
	const crossed = $derived(editing && quest.updated_at !== mine.from && quest.body !== mine.text);
	let leaving = $state(false);
	let busy = $state(false);
	let error = $state('');

	async function run(fn: () => Promise<void>) {
		busy = true;
		error = '';
		try {
			await fn();
			onchanged();
		} catch (e) {
			error = (e as Error).message;
		}
		busy = false;
	}

	function startEdit() {
		mine.text = quest.body;
		mine.from = quest.updated_at;
		mine.editing = true;
	}
	function close() {
		mine.editing = leaving = false;
		mine.text = '';
		mine.from = null;
	}
	function save(e: SubmitEvent) {
		e.preventDefault();
		if (mine.text === quest.body) return close();
		// L'autre texte est à l'écran : le mien le remplace en connaissance de cause.
		if (crossed) mine.from = quest.updated_at;
		run(async () => {
			const now = await saveQuest(tableId, me, mine.text, mine.from);
			quest = now.quest;
			if (now.saved || quest.body === mine.text) close();
		});
	}
	function addStep(e: SubmitEvent) {
		e.preventDefault();
		if (!mine.step.trim()) return;
		run(async () => {
			const s = await addQuestStep(tableId, mine.step, Math.max(-1, ...steps.map((x) => x.position)) + 1);
			steps = [...steps, s];
			mine.step = '';
		});
	}
	function toggle(s: QuestStep) {
		run(async () => {
			await setQuestStepValidated(s.id, !s.validated);
			steps = steps.map((x) => (x.id === s.id ? { ...x, validated: !s.validated } : x));
		});
	}
	function remove(s: QuestStep) {
		run(async () => {
			await deleteQuestStep(s.id);
			steps = steps.filter((x) => x.id !== s.id);
			toasts.offer({ text: `Supprimé : l’étape « ${s.body} »`, label: 'Annuler', run: () => putBack(s) });
		});
	}
	function putBack(s: QuestStep) {
		run(async () => {
			await restoreQuestStep(s);
			steps = [...steps, s].sort((a, b) => a.position - b.position);
		});
	}
</script>

<section class="quest surface" aria-labelledby="quest-title">
	<div class="head">
		<h2 id="quest-title">Quête de groupe</h2>
		{#if !readonly && !editing}<button type="button" class="btn" onclick={startEdit}>Modifier</button>{/if}
	</div>

	{#if editing}
		<form onsubmit={save}>
			{#if crossed}
				<div class="crossed" role="alert">
					<p><b>{quest.updated_by === me ? 'Tu as' : `${nameOf(quest.updated_by ?? '')} a`} enregistré un autre texte pendant que tu écrivais.</b> Recopie dans le tien ce que tu veux en garder.</p>
					<p class="body">{quest.body || '(texte vidé)'}</p>
				</div>
			{/if}
			<label class="field">
				<span class={{ sr: !crossed }}>{crossed ? 'Ton texte' : 'Texte de la quête'}</span>
				<textarea bind:value={mine.text} rows="5" placeholder="L’objectif commun de la table…"></textarea>
			</label>
			<div class="row">
				{#if crossed}
					<button class="btn primary" disabled={busy}>Garder mon texte</button>
					<button type="button" class="btn" onclick={close}>Garder l’autre texte</button>
				{:else if leaving}
					<button class="btn primary" disabled={busy}>Enregistrer</button>
					<button type="button" class="btn" onclick={() => (leaving = false)}>Continuer à écrire</button>
					<button type="button" class="btn" onclick={close}>Abandonner mes changements</button>
				{:else}
					<button class="btn primary" disabled={busy}>Enregistrer</button>
					<button type="button" class="btn" onclick={() => (mine.text === quest.body ? close() : (leaving = true))}>Annuler</button>
				{/if}
			</div>
		</form>
	{:else if quest.body.trim()}
		<p class="body">{quest.body}</p>
		{#if quest.updated_at}<p class="faint">Modifiée {relativeTime(quest.updated_at)}</p>{/if}
	{:else}
		<p class="faint">Pas encore de quête. Le MJ comme les joueurs peuvent l’écrire.</p>
	{/if}

	{#if steps.length || isMj}
		<h3>Étapes</h3>
		{#if steps.length === 0}<p class="faint">Aucune étape.</p>{/if}
		<ol class="steps">
			{#each steps as s (s.id)}
				<li class={{ pending: !s.validated }}>
					<span class="text">{s.body}</span>
					{#if isMj && !readonly}
						<button type="button" class="ghost" onclick={() => toggle(s)} disabled={busy}>
							{s.validated ? 'Cacher aux joueurs' : 'Valider (montrer aux joueurs)'}
						</button>
						<button type="button" class="ghost" onclick={() => remove(s)} disabled={busy} aria-label="Supprimer l’étape">Supprimer</button>
					{/if}
				</li>
			{/each}
		</ol>
		{#if isMj && !readonly}
			<form class="row" onsubmit={addStep}>
				<label class="field grow">
					<span class="sr">Nouvelle étape</span>
					<input bind:value={mine.step} placeholder="Nouvelle étape (cachée aux joueurs tant qu’elle n’est pas validée)" />
				</label>
				<button class="btn" disabled={busy}>Ajouter</button>
			</form>
		{/if}
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
	.quest {
		padding: 22px 24px;
		display: flex;
		flex-direction: column;
		gap: 12px;
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 12px;
	}
	h2 {
		font-size: 1.75rem;
		color: var(--acc2);
	}
	h3 {
		margin: 8px 0 0;
		font-size: 0.9375rem;
		color: var(--sub);
		font-weight: 600;
	}
	.body {
		margin: 0;
		white-space: pre-wrap;
		line-height: 1.6;
	}
	.crossed {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 12px;
		padding: 14px 16px;
		border: 1px solid var(--acc);
		border-radius: 14px;
	}
	.crossed p {
		margin: 0;
	}
	.faint {
		margin: 0;
		color: var(--muted);
		font-size: 0.875rem;
	}
	textarea {
		width: 100%;
		padding-block: 10px;
		line-height: 1.5;
		resize: vertical;
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: 10px;
		align-items: center;
		margin-top: 8px;
	}
	.grow {
		flex: 1;
		min-width: min(260px, 100%);
	}
	.steps {
		margin: 0;
		padding-left: 22px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.steps li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.steps .text {
		flex: 1;
		min-width: 200px;
	}
	.steps li.pending .text {
		color: var(--muted);
		font-style: italic;
	}
	.ghost {
		min-height: 40px;
		padding: 0 12px;
		border-radius: 999px;
		border: 1px solid var(--line);
		background: none;
		color: var(--sub);
		cursor: pointer;
		font-size: 0.8125rem;
	}
	.error {
		margin: 0;
		color: var(--acc2);
	}
	.sr {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
	}
</style>
