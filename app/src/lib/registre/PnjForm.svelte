<script lang="ts">
	import CodexPick from '#lib/fiche/CodexPick.svelte';
	import { codexOption } from '#lib/fiche/powers.ts';
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import { ARCHETYPES } from './archetypes.ts';
	import EditHead from './EditHead.svelte';
	import Images from './Images.svelte';
	import Tags from './Tags.svelte';
	import Txt from './Txt.svelte';
	import VieForm from './VieForm.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { applyArchetype, ATTITUDES, ETATS, TYPES_PNJ, type Pnj } from './registre.ts';

	let { c, p, onremove, ondone }: { c: Campaign; p: Pnj; onremove: () => void; ondone: () => void } = $props();
	/** Une fiche de personnage lui sert de feuille. */
	const full = $derived(c.mySheets.some((s) => s.id === p.fiche));
	const pantheons = $derived((c.lists.pantheons ?? []).map((x) => String(x.nom)));
	const archetype = $derived(ARCHETYPES.find((a) => a.nom === p.antArch));
	/** Il a déjà des chiffres, ou une barre détaillée : on ne les remplace pas sans demander. */
	const filled = $derived([p.antPrim, p.antSec, p.antDes, p.antSante, p.antDef, p.antInit].some((v) => v.trim()) || !!p.vie?.on);
	let replacing = $state(false);
	function apply(simple = false) {
		if (filled && !replacing) return void (replacing = true);
		replacing = false;
		applyArchetype(p, archetype!);
		if (simple) p.vie!.on = false;
	}
	const USES = ['Combat', 'Combat rapproché', 'Tir', 'Athlétisme', 'Discrétion', 'Traque', 'Survie', 'Vigilance', 'Intimidation', 'Persuasion', 'Tromperie', 'Commandement', 'Enquête', 'Occulte', 'Sorcellerie', 'Érudition', 'Technologie', 'Pilotage', 'Médecine', 'Exploits de Force'];
</script>

{#snippet powers(key: 'antQual' | 'antEcl', list: 'qualites' | 'eclats', label: string, one: string)}
	<div class="stack">
		<h3>{label}</h3>
		{#each p[key] as name, i (i)}
			<div class="row"><span class="name">{name}</span><RemoveButton what={name} onremove={() => (p[key] = p[key].filter((_, n) => n !== i))} /></div>
		{/each}
		<CodexPick value="" label={label} placeholder="Ajouter {one}" options={(c.lists[list] ?? []).map((r) => codexOption(r, { disabled: p[key].includes(String(r.nom)) }))} onpick={(v) => (p[key] = [...p[key], v])} />
	</div>
{/snippet}

<EditHead alone title={p.nom || 'Sans nom'} what="le PNJ" warn="Les liens qui mènent à lui partent aussi." {onremove} {ondone} />
<section class="card">
	<h2>Identité</h2>
	<div class="two"><Txt label="Nom" bind:value={p.nom} /><Txt label="Rôle ou titre" bind:value={p.role} /></div>
	<div class="small">
		<Txt label="Nature" bind:value={p.type} options={TYPES_PNJ} />
		<Txt label="Panthéon" bind:value={p.pantheon} hints={pantheons} />
		<Txt label="Attitude envers les PJ" bind:value={p.attitude} options={ATTITUDES} />
		<Txt label="Valeur d’Intrigue" bind:value={p.attVal} num />
		<Txt label="État" bind:value={p.etat} options={ETATS} />
	</div>
	<Tags e={p} />
	{#if c.mySheets.length}
		<label class="field">Une de tes fiches de personnage lui sert de feuille
			<select bind:value={() => p.fiche ?? '', (v) => (p.fiche = v)}>
				<option value="">Non</option>
				{#each c.mySheets as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
			</select>
		</label>
	{/if}
</section>
<section class="card">
	<h2>Portrait</h2>
	<Images {c} kind="pnj" e={p} editing size={88} />
	<Txt label="Description" bind:value={p.description} area />
	<div class="two"><Txt label="Motivations" bind:value={p.motivations} area /><Txt label="Pouvoirs" bind:value={p.pouvoirs} area /></div>
</section>
{#snippet combat()}
	<div class="small">
		<Txt label="Archétype" bind:value={p.antArch} hints={ARCHETYPES.map((a) => a.nom)} />
		<Txt label="Exemplaires" bind:value={p.antNombre} num ph="1" />
		<Txt label="Légende" bind:value={p.antLeg} />
		{#if !p.vie?.on}<Txt label="Santé" bind:value={p.antSante} num />{/if}
	</div>
	{#if archetype}
		<div class="row">
			<button type="button" class={['btn', { primary: replacing }]} onclick={() => apply()}>{replacing ? (p.vie?.on ? 'Remplacer ses chiffres, garder sa barre' : 'Confirmer : remplacer ses chiffres') : `Prendre les chiffres de ${archetype.nom}`}</button>
			{#if replacing && p.vie?.on}<button type="button" class="btn" onclick={() => apply(true)}>Prendre aussi ses {archetype.sante} cases simples</button>{/if}
			{#if replacing}<button type="button" class="btn quiet" onclick={() => (replacing = false)}>Annuler</button>{:else}<span class="sub">{archetype.ref}</span>{/if}
		</div>
	{/if}
	<div class="small">
		<Txt label="Primaire" bind:value={p.antPrim} num />
		<Txt label="Secondaire" bind:value={p.antSec} num />
		<Txt label="Désespoir" bind:value={p.antDes} num />
		<Txt label="Défense" bind:value={p.antDef} num />
		<Txt label="Initiative" bind:value={p.antInit} num />
	</div>
	<VieForm {c} {p} limit={archetype && archetype.sante * 2} />
	<div class="two"><Txt label="Réserve primaire, pour quoi ?" bind:value={p.antPrimUse} hints={USES} /><Txt label="Réserve secondaire, pour quoi ?" bind:value={p.antSecUse} hints={USES} /></div>
	<Txt label="Ce qu’il veut, en une phrase" bind:value={p.antDrive} />
	<div class="two">{@render powers('antQual', 'qualites', 'Qualités', 'une Qualité')}{@render powers('antEcl', 'eclats', 'Éclats', 'un Éclat')}</div>
	<Txt label="Notes de combat" bind:value={p.antNotes} area />
{/snippet}
{#if full}
	<!-- Sa fiche complète a déjà ses chiffres : ceux-ci restent, repliés. -->
	<section class="card"><details><summary>En combat, sans sa fiche complète</summary><div class="stack">{@render combat()}</div></details></section>
{:else}<section class="card"><h2>En combat</h2>{@render combat()}</section>{/if}

<style>
	.name {
		flex: 1;
	}
</style>
