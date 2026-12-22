<script lang="ts">
	import type { SheetEditor } from './editor.svelte.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { CHEMINS, type Secte } from './sheet.ts';

	interface Props {
		editor: SheetEditor;
		ongoto: (section: string) => void;
	}
	let { editor, ongoto }: Props = $props();
	const d = $derived(editor.data);
	const sectes = $derived((Array.isArray(d.sectes) ? d.sectes : []) as Secte[]);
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

<section class="card">
	<div class="head">
		<h2>Conditions des Chemins</h2>
		<a class="go" href="#chemins-vocations" onclick={(e) => { e.preventDefault(); ongoto('chemins-vocations'); }}>Les modifier dans Chemins →</a>
	</div>
	<p class="hint">Coche une Condition quand elle est active.</p>
	{#each CHEMINS.filter((c) => !c.onlyIf || d[c.onlyIf]) as def (def.key)}
		{@render linked(def.title, d.chemins[def.key])}
	{/each}
	{#each sectes as s, i (i)}
		{@render linked(`Secte ${i + 1}${s.nom ? ` · ${s.nom}` : ''}`, s)}
	{/each}
</section>

<section class="card">
	<h2>Autres Conditions</h2>
	{#each d.conditions as c, i (c)}
		<div class="line">
			<button type="button" class={['tick', { on: c.check }]} aria-label="{c.name || 'Condition'} : {c.check ? 'active' : 'inactive'}" aria-pressed={!!c.check} onclick={() => (c.check = !c.check)}></button>
			<div class="body">
				<div class="top">
					<input class="plain" type="text" bind:value={c.name} placeholder="Nom de la Condition" aria-label="Nom de la Condition" />
					<RemoveButton what="cette Condition" onremove={() => d.conditions.splice(i, 1)} />
				</div>
				<div class="grid">
					<label class="field">Effet <textarea bind:value={c.effet}></textarea></label>
					<label class="field">Résolution <textarea bind:value={c.resolution}></textarea></label>
				</div>
			</div>
		</div>
	{:else}
		<p class="hint">Aucune autre Condition.</p>
	{/each}
	<button type="button" class="btn edit-only" onclick={() => d.conditions.push({ name: '', effet: '', resolution: '', check: false })}>Ajouter une Condition</button>
</section>

<style>
	.go {
		display: inline-flex;
		align-items: center;
		min-height: 44px;
		font-size: 15px;
		color: var(--acc2);
	}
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
		font: 400 20px/1.35 var(--disp);
		color: var(--text);
	}
	.title span {
		font: 400 14px var(--body);
		color: var(--muted);
	}
	b {
		font-weight: 500;
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.top .plain {
		flex: 1 1 200px;
		width: auto;
	}
	.btn {
		align-self: flex-start;
	}
</style>
