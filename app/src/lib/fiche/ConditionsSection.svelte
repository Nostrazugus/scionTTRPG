<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import Bloc, { type Fact } from './Bloc.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import type { Inbox } from './inbox.svelte.ts';
	import Go from './Go.svelte';
	import RemoveButton from './RemoveButton.svelte';
	import { CHEMINS, newId, type Condition, type Secte } from './sheet.ts';

	interface Props {
		editor: SheetEditor;
		inbox: Inbox | null;
		ongoto: (section: string) => void;
	}
	let { editor, inbox, ongoto }: Props = $props();
	const d = $derived(editor.data);
	const sectes = $derived((Array.isArray(d.sectes) ? d.sectes : []) as Secte[]);

	const RED = '#cf5b58';
	const fromChemins = $derived([...CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]).map((c) => d.chemins[c.key]), ...sectes]);
	const undefinedCount = $derived(fromChemins.filter((c) => !c.condNom).length);
	const wounds = $derived(d.conditions.filter((c) => c.blessure));
	const others = $derived(d.conditions.filter((c) => !c.blessure && !c.mj));
	const received = $derived(d.conditions.filter((c) => c.mj));

	/* Ouvrir l'onglet éteint la notification ; « Nouvelle » reste écrit jusqu'à ce qu'on le quitte. */
	const fresh = new SvelteSet<string>();
	$effect(() => {
		for (const c of inbox?.fresh ?? []) fresh.add(c.mj!.id);
		inbox?.seen();
	});
	let resolving = $state('');
	const resume = (list: Condition[], color: string): Fact[][] => [list.map((c) => ({ value: c.name || 'Sans nom', box: c.check ? color : '' }))];
</script>

{#snippet linked(source: string, c: { condNom?: string; condDesc?: string; condResolution?: string; condCheck?: boolean })}
	<div class="line">
		<button type="button" class={['tick', { on: c.condCheck }]} aria-label="{c.condNom || source} : {c.condCheck ? 'active' : 'inactive'}" aria-pressed={!!c.condCheck} onclick={() => (c.condCheck = !c.condCheck)}></button>
		<div class="body">
			<p class="title">{c.condNom || 'Condition à définir'} <span>{source}</span></p>
			{#if c.condDesc}<p>{c.condDesc}</p>{/if}
			{#if c.condResolution}<p><b>Résolution :</b> {c.condResolution}</p>{/if}
		</div>
	</div>
{/snippet}

{#snippet condition(c: Condition, wound: boolean)}
	{const what = $derived(wound ? 'Blessure' : 'Condition')}
	<div class="line">
		<button type="button" class={['tick', { on: c.check }]} style={wound ? `--c: ${RED}` : undefined} aria-label="{c.name || what} : {c.check ? 'active' : 'inactive'}" aria-pressed={!!c.check} onclick={() => (c.check = !c.check)}></button>
		<div class="body">
			<div class="top">
				<input class="plain" type="text" bind:value={c.name} placeholder="Nom de la {what}" aria-label="Nom de la {what}" />
				{#if c.blessure?.sante}<span class="sante">Case de santé : {c.blessure.sante}</span>{/if}
				<RemoveButton what={c.name || `cette ${what}`} onremove={() => (d.conditions = d.conditions.filter((x) => x !== c))} />
			</div>
			<div class="grid">
				<label class="field">Effet <textarea bind:value={c.effet}></textarea></label>
				<label class="field">Résolution <textarea bind:value={c.resolution}></textarea></label>
			</div>
		</div>
	</div>
{/snippet}

{#if received.length}
	<Bloc id="conditions-mj" title="Envoyées par le MJ" help="Le MJ a écrit ces Conditions : tu ne peux pas les modifier. Toi seul peux les retirer, une fois résolues." resume={resume(received, 'var(--acc)')}>
		{#each received as c (c.mj!.id)}
			{const id = $derived(c.mj!.id)}
			<div class="line">
				<div class="body">
					<p class="title">{c.name}{#if fresh.has(id)} <span class="new">Nouvelle</span>{/if}</p>
					{#if c.effet}<p>{c.effet}</p>{/if}
					{#if c.resolution}<p><b>Résolution :</b> {c.resolution}</p>{/if}
					{#if inbox}
						<div class="top edit-only">
							{#if resolving === id}
								<button type="button" class="btn primary" onclick={() => inbox.resolve(id)}>Confirmer, elle est résolue</button>
								<button type="button" class="btn" onclick={() => (resolving = '')}>Annuler</button>
							{:else}
								<button type="button" class="btn" onclick={() => (resolving = id)}>C’est résolu</button>
							{/if}
						</div>
					{/if}
				</div>
			</div>
		{/each}
	</Bloc>
{/if}

<Bloc
	id="conditions-chemins" title="Conditions des Chemins" help="Coche une Condition quand elle est active."
	resume={[[...fromChemins.filter((c) => c.condNom).map((c) => ({ value: c.condNom, box: c.condCheck ? 'var(--acc)' : '' })), ...(undefinedCount ? [{ label: `${undefinedCount} à définir` }] : [])]]}
>
	{#snippet aside()}<Go to="chemins-vocations" {ongoto}>Les modifier dans Chemins</Go>{/snippet}
	{#each CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]) as def (def.key)}
		{@render linked(def.title, d.chemins[def.key])}
	{/each}
	{#each sectes as s, i (i)}
		{@render linked(`Secte ${i + 1}${s.nom ? ` · ${s.nom}` : ''}`, s)}
	{/each}
</Bloc>

<Bloc id="conditions-blessures" title="Conditions de Blessures" empty="Aucune Blessure" resume={resume(wounds, RED)}>
	{#each wounds as c (c)}
		{@render condition(c, true)}
	{:else}
		<p class="hint">Aucune Blessure.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.conditions.push({ name: '', effet: '', resolution: '', check: true, blessure: { id: newId('bls'), sante: '' } })}>Ajouter une Blessure</button>
</Bloc>

<Bloc id="conditions-autres" title="Autres Conditions" empty="Aucune autre Condition" resume={resume(others, 'var(--acc)')}>
	{#each others as c (c)}
		{@render condition(c, false)}
	{:else}
		<p class="hint">Aucune autre Condition.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.conditions.push({ name: '', effet: '', resolution: '', check: false })}>Ajouter une Condition</button>
</Bloc>

<style>
	.line {
		display: flex;
		align-items: flex-start;
		gap: 8px;
	}
	.line + .line {
		padding-top: 16px;
		border-top: 1px solid var(--line);
	}
	.body {
		flex: 1;
		min-width: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.body p {
		margin: 0;
		max-width: 75ch;
		line-height: 1.5;
		color: var(--text2);
		white-space: pre-line;
	}
	.body .title {
		padding-top: 8px;
		font: 400 1.25rem/1.35 var(--disp);
		color: var(--text);
	}
	.title span {
		font: 400 0.875rem var(--body);
		color: var(--muted);
	}
	.title .new {
		margin-left: 8px;
		padding: 3px 10px;
		border-radius: 999px;
		background: #cf5b58;
		color: #fff;
	}
	b {
		font-weight: 500;
	}
	.sante {
		font-size: 0.875rem;
		color: var(--bad);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.top .plain {
		flex: 1 1 200px;
		width: auto;
	}
</style>
