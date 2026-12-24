<script lang="ts">
	import { tick } from 'svelte';
	import { resolve } from '$app/paths';
	import Bloc from '#lib/fiche/Bloc.svelte';
	import { keep } from '#lib/kept.svelte.ts';
	import { sentence } from '#lib/supabase/failure.ts';
	import {
		addQuestStep,
		deleteQuestStep,
		orderQuestSteps,
		restoreQuestStep,
		rewriteQuestStep,
		saveQuest,
		setQuestStepValidated,
		shownQuestId,
		type Quest,
		type QuestStep
	} from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';
	import { toasts } from '#lib/ui/toasts.svelte.ts';

	interface Props {
		tableId: string;
		/** Code de la table, pour les liens. */
		code: string;
		me: string;
		isMj: boolean;
		readonly: boolean;
		quest: Quest;
		steps: QuestStep[];
		nameOf: (id: string) => string;
		/** Après chaque modification : prévient les autres joueurs. */
		onchanged: () => void;
	}
	let { tableId, code, me, isMj, readonly, quest = $bindable(), steps = $bindable(), nameOf, onchanged }: Props = $props();

	/** Ce que j'écris, et la version du texte d'où je suis parti. */
	// svelte-ignore state_referenced_locally
	const mine = keep(`quete ${tableId} ${me}`, { editing: false, text: '', from: null as string | null, step: '', rewriting: '', rewrite: '' });
	const editing = $derived(mine.editing && !readonly);
	/** Quelqu'un a enregistré un autre texte pendant ce temps. */
	const crossed = $derived(editing && quest.updated_at !== mine.from && quest.body !== mine.text);
	/** La quête du registre que ce bloc montre : elle se modifie là-bas. Seul le MJ peut le savoir. */
	let source = $state('');
	$effect(() => {
		void quest.updated_at;
		if (isMj) shownQuestId(tableId).then((id) => (source = id), () => {});
	});
	const mj = $derived(isMj && !readonly && !source);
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
			error = sentence((e as Error).message);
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
	function startRewrite(s: QuestStep) {
		mine.rewriting = s.id;
		mine.rewrite = s.body;
	}
	function rewrite(e: SubmitEvent, s: QuestStep) {
		e.preventDefault();
		const body = mine.rewrite.trim();
		if (!body) return;
		run(async () => {
			if (body !== s.body) await rewriteQuestStep(s.id, body);
			steps = steps.map((x) => (x.id === s.id ? { ...x, body } : x));
			mine.rewriting = mine.rewrite = '';
		});
	}
	function move(e: MouseEvent & { currentTarget: HTMLButtonElement }, i: number, by: number) {
		if (busy) return;
		const arrow = e.currentTarget;
		const before = steps;
		const next = [...steps];
		next.splice(i + by, 0, ...next.splice(i, 1));
		// Affiché tout de suite, remis en place si la base refuse.
		steps = next;
		// La ligne déplacée garde le curseur ; arrivée au bout, il passe à l'autre flèche.
		void tick().then(() => (arrow.disabled ? arrow.parentElement?.querySelector<HTMLButtonElement>('.arrow:enabled') : arrow)?.focus());
		run(async () => {
			steps = await orderQuestSteps(next).catch((e) => {
				steps = before;
				throw e;
			});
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
	const shown = $derived(steps.filter((s) => s.validated).length);
	const resume = $derived([
		quest.body.trim() ? [{ value: quest.body.trim().split('\n')[0] }] : [],
		steps.length ? [{ label: steps.length > 1 ? 'Étapes' : 'Étape', value: isMj ? `${shown} sur ${steps.length} visible${shown > 1 ? 's' : ''} des joueurs` : steps.length }] : []
	]);
</script>

{#snippet place(s: QuestStep, i: number)}
	<button type="button" class="ghost arrow" disabled={i === 0} aria-label="Monter" title="Monter" onclick={(e) => move(e, i, -1)}>↑</button>
	<button type="button" class="ghost arrow" disabled={i === steps.length - 1} aria-label="Descendre" title="Descendre" onclick={(e) => move(e, i, 1)}>↓</button>
	<button type="button" class="ghost" onclick={() => remove(s)} disabled={busy}>Supprimer</button>
{/snippet}

<Bloc id="table-quete" title="Quête de groupe" {resume} empty="Pas encore de quête">
	{#snippet aside()}
		{#if source}<a class="btn" href="{resolve('/registre')}?table={encodeURIComponent(code)}&vue=quetes&id={encodeURIComponent(source)}">Modifier dans le Registre</a>
		{:else if !readonly && !editing}<button type="button" class="btn" onclick={startEdit}>Modifier</button>{/if}
	{/snippet}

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
			{#each steps as s, i (s.id)}
				<li class={{ pending: !s.validated }}>
					{#if mj && mine.rewriting === s.id}
						<form class="row rewrite" onsubmit={(e) => rewrite(e, s)}>
							<label class="field grow">
								<span class="sr">Texte de l’étape</span>
								<input bind:value={mine.rewrite} />
							</label>
							<button class="btn" disabled={busy}>Enregistrer</button>
							<button type="button" class="btn" onclick={() => (mine.rewriting = mine.rewrite = '')}>Annuler</button>
							<span class="place">{@render place(s, i)}</span>
						</form>
					{:else}
						<span class="text">{s.body}</span>
						{#if mj}
							<span class="gestures" role="group" aria-label="Étape « {s.body} »">
								<button type="button" class="ghost" onclick={() => toggle(s)} disabled={busy}>
									{s.validated ? 'Cacher aux joueurs' : 'Valider (montrer aux joueurs)'}
								</button>
								<button type="button" class="ghost" onclick={() => startRewrite(s)}>Modifier</button>
								<span class="place wide">{@render place(s, i)}</span>
							</span>
						{:else if !s.validated}<span class="faint">Cachée aux joueurs</span>
						{/if}
					{/if}
				</li>
			{/each}
		</ol>
		{#if mj}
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
</Bloc>

<style>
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
	.gestures,
	.place {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	.rewrite {
		flex: 1;
		margin: 0;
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
	.ghost:disabled {
		opacity: 0.4;
		cursor: default;
	}
	.arrow {
		width: 40px;
		padding: 0;
		font-size: 1rem;
	}
	/* À l'étroit, deux boutons par étape : le reste est dans « Modifier ». */
	@container (max-width: 640px) {
		.wide {
			display: none;
		}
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
