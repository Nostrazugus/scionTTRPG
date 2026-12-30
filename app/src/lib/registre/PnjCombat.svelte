<script lang="ts">
	import Health from './Health.svelte';
	import Pools from './Pools.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { removing } from '#lib/undoing.svelte.ts';
	import { combatText, copies, plain, type Pnj } from './registre.ts';
	import { defenseOf, detail, healVie, initiativeOf, isHurt } from './vie.ts';

	/** Bloc de combat d'un PNJ, avec le texte des Qualités et des Éclats du Codex. */
	let { c, p }: { c: Campaign; p: Pnj } = $props();
	let copied = $state(false);
	async function copy() {
		await navigator.clipboard.writeText(combatText(p)).then(() => (copied = true), () => {});
		setTimeout(() => (copied = false), 2000);
	}
	/** « Régénération (feu) » se lit sous « Régénération » ; un Talent de Titan sert parfois de Qualité. */
	const find = (list: 'qualites' | 'eclats', name: string) => {
		const at = (n: string) => [c.lists[list], c.lists.talents].flatMap((l) => l ?? []).find((r) => plain(r.nom) === plain(n));
		return at(name) ?? at(name.replace(/\s*\([^)]*\)\s*$/, ''));
	};
	const figures = $derived([['Défense', defenseOf(p)], ['Initiative', initiativeOf(p)]]);
	const hurt = $derived(p.vie?.on ? isHurt(p.vie) : p.antDegs.some(Boolean));
	function heal() {
		removing(c.editor, `les blessures de ${p.nom || 'ce PNJ'}`, () => {
			if (p.vie?.on) healVie(p.vie);
			else p.antDegs = [];
		}, undefined, 'Soigné');
	}
	const text = (v: unknown) => (typeof v === 'string' && v !== '—' ? v : '');
</script>

{#snippet powers(title: string, list: 'qualites' | 'eclats', names: string[])}
	{#if names.length}
		<div class="stack">
			<h3>{title}</h3>
			{#each names as name, i (i)}
				{const row = $derived(find(list, name))}
				<details>
					<summary>{name}{#if text(row?.cout)}<span class="sub">{text(row?.cout)}</span>{/if}</summary>
					{#if row}
						<p class="sub">{[['Prérequis', row.prerequis], ['Durée', row.duree], ['Cible', row.cible], ['Distance', row.distance], ['Action', row.action], ['Recharge', row.recharge]].filter(([, v]) => text(v)).map(([l, v]) => `${l} : ${v}`).join(' · ')}</p>
						<p class="sub prose">{text(row.description)}</p>
					{:else}<p class="sub">Absent du Codex.</p>{/if}
				</details>
			{/each}
		</div>
	{/if}
{/snippet}

<section class="card">
	<div class="head">
		<h2>En combat</h2>
		<div class="row">
			{#if !c.archived}<button type="button" class="btn" onclick={() => c.enter([p])}>Ajouter à l’initiative</button>{/if}
			<button type="button" class="btn quiet" onclick={copy}>{copied ? 'Copié ✓' : 'Copier en texte'}</button>
		</div>
	</div>
	<p class="sub">{[p.antArch, copies(p) > 1 && `${copies(p)} exemplaires`, p.antLeg && `Légende ${p.antLeg}`, p.antDrive && `« ${p.antDrive} »`].filter(Boolean).join(' · ')}</p>
	<div class="small"><Pools {c} {p} />{#each figures as [label, value] (label)}{#if value}<div class="stat">{label} <b>{value}</b></div>{/if}{/each}</div>
	{#if p.antPrimUse || p.antSecUse}<p class="sub">{[p.antPrimUse && `Primaire : ${p.antPrimUse}.`, p.antSecUse && `Secondaire : ${p.antSecUse}.`].filter(Boolean).join(' ')}</p>{/if}
	<Health {p} title locked={c.archived} />
	{#if !c.archived}
		<div class="row">
			{#if p.vie?.on}<button type="button" class="btn quiet" onclick={() => (p.vie!.on = false)}>Revenir à la barre simple</button>
			{:else}<button type="button" class="btn" onclick={() => detail(p)}>Barre détaillée</button>{/if}
			{#if hurt}<button type="button" class="btn quiet" onclick={heal}>Tout soigner</button>{/if}
		</div>
		{#if p.vie?.on}<p class="sub">Formes, Segments et cases se règlent avec « Modifier ».</p>{/if}
	{/if}
	{#if p.antQual.length || p.antEcl.length}<div class="two">{@render powers('Qualités', 'qualites', p.antQual)}{@render powers('Éclats', 'eclats', p.antEcl)}</div>{/if}
	{#if p.antNotes}<p class="prose">{p.antNotes}</p>{/if}
</section>
