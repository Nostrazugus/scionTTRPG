<script lang="ts">
	import {
		addQuestStep,
		deleteQuestStep,
		saveQuest,
		setQuestStepValidated,
		type QuestStep
	} from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';

	interface Props {
		tableId: string;
		me: string;
		isMj: boolean;
		readonly: boolean;
		body: string;
		updatedAt: string | null;
		steps: QuestStep[];
		/** Après chaque modification : prévient les autres joueurs. */
		onchanged: () => void;
	}
	let { tableId, me, isMj, readonly, body = $bindable(), updatedAt, steps = $bindable(), onchanged }: Props = $props();

	let editing = $state(false);
	let draft = $state('');
	let newStep = $state('');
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
		draft = body;
		editing = true;
	}
	function save(e: SubmitEvent) {
		e.preventDefault();
		run(async () => {
			await saveQuest(tableId, me, draft);
			body = draft;
			editing = false;
		});
	}
	function addStep(e: SubmitEvent) {
		e.preventDefault();
		if (!newStep.trim()) return;
		run(async () => {
			const s = await addQuestStep(tableId, newStep, Math.max(-1, ...steps.map((x) => x.position)) + 1);
			steps = [...steps, s];
			newStep = '';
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
			<label class="field">
				<span class="sr">Texte de la quête</span>
				<textarea bind:value={draft} rows="5" placeholder="L’objectif commun de la table…"></textarea>
			</label>
			<div class="row">
				<button class="btn primary" disabled={busy}>Enregistrer</button>
				<button type="button" class="btn" onclick={() => (editing = false)}>Annuler</button>
			</div>
		</form>
	{:else if body.trim()}
		<p class="body">{body}</p>
		{#if updatedAt}<p class="faint">Modifiée {relativeTime(updatedAt)}</p>{/if}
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
					<input bind:value={newStep} placeholder="Nouvelle étape (cachée aux joueurs tant qu’elle n’est pas validée)" />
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
