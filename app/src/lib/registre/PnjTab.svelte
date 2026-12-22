<script lang="ts">
	import CodexPick from '#lib/fiche/CodexPick.svelte';
	import { str } from '#lib/fiche/powers.ts';
	import Images from './Images.svelte';
	import Links from './Links.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import PjSheet from './PjSheet.svelte';
	import PnjCombat from './PnjCombat.svelte';
	import PnjForm from './PnjForm.svelte';
	import Remove from './Remove.svelte';
	import RevealTo from './RevealTo.svelte';
	import Rich from './Rich.svelte';
	import Split from './Split.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { fromCodex, hasCombat, type Pnj } from './registre.ts';

	let { c, id, editing, onedit }: { c: Campaign; id: string; editing: boolean; onedit: (on: boolean) => void } = $props();
	const p = $derived(c.get('pnj', id));
	const sheet = $derived(p?.fiche ? c.sheets.find((s) => s.id === p.fiche) : undefined);
	const items = $derived(c.of('pnj').sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true })));
	const by = (key: 'type' | 'attitude' | 'etat') => (i: { id: string }) => c.get('pnj', i.id)?.[key] || '—';

	/* Nouveau PNJ */
	let creating = $state(false);
	const KINDS = [['divinites', 'divinite', 'Divinité'], ['titans', 'titan', 'Titan'], ['dragons', 'dragon', 'Dragon']] as const;
	/** Le même nom revient dans plusieurs panthéons : chaque ligne garde son numéro. */
	const beings = $derived(KINDS.flatMap(([list, kind, label]) => (c.lists[list] ?? []).map((row) => ({ kind, row, label }))));
	const options = $derived(beings.map(({ row, label }, i) => ({ value: String(i), label: str(row.nom), facts: [label, str(row.pantheon) || str(row.envolee)].filter(Boolean).join(' · '), text: str(row.titre) })));
	function make(more: Partial<Pnj> = {}) {
		creating = false;
		c.add('pnj', more);
	}
	const ref = $derived(p?.codexRef ? p.codexRef.split(':') : null);
	const being = $derived(ref && beings.find((b) => b.kind === ref[0] && b.row.nom === ref.slice(1).join(':') && (!p!.pantheon || !b.row.pantheon || b.row.pantheon === p!.pantheon)));
	const names = (v: unknown) => (Array.isArray(v) ? v.join(', ') : '');
</script>

<Split open={!!p || creating} back="Les PNJ" onback={() => { creating = false; c.go('pnj'); }}>
	{#snippet list()}
		<Listing
			title="PNJ" {items} selected={id} action="Nouveau" empty="Aucun PNJ. Crée le premier."
			onaction={() => (creating = true)} onopen={(x) => { creating = false; c.go('pnj', x); }}
			picture={(x) => c.portrait(x)}
			modes={[{ label: 'Tous' }, { label: 'Nature', group: by('type') }, { label: 'Attitude', group: by('attitude') }, { label: 'État', group: by('etat') }]}
		/>
	{/snippet}
	{#if creating}
		<section class="card">
			<div class="head"><h2>Partir de…</h2><button type="button" class="btn quiet" onclick={() => (creating = false)}>Annuler</button></div>
			<div class="stack"><button type="button" class="btn" onclick={() => make()}>Une fiche vide</button><p class="sub">Un nom suffit pour commencer.</p></div>
			<div class="stack">
				<CodexPick value="" label="Divinités, Titans et Dragons" placeholder="Le Codex" {options} onpick={(v) => { const b = beings[Number(v)]; make(fromCodex(b.kind, b.row)); }} />
				<p class="sub">Divinité, Titan ou Dragon : la fiche se remplit.</p>
			</div>
			{#if c.mySheets.length}
				<label class="field">Une de tes fiches de personnage : le PNJ a tout d’un PJ
					<select onchange={(e) => { const s = c.mySheets.find((x) => x.id === e.currentTarget.value); if (s) make({ nom: s.name, fiche: s.id, type: 'Scion' }); }}>
						<option value="">Choisir une fiche…</option>
						{#each c.mySheets as s (s.id)}<option value={s.id}>{s.name}</option>{/each}
					</select>
				</label>
			{:else}<p class="sub">Pour partir d’une fiche de personnage, crée-la d’abord sur la table, à ton nom.</p>{/if}
		</section>
	{:else if p}
		{#key p.id}
			{#if editing}
				<PnjForm {c} {p} ondone={() => onedit(false)} />
				<Remove label="Supprimer le PNJ" warn="Les liens qui mènent à lui partent aussi." onremove={() => c.remove('pnj', p.id)} />
			{:else}
				<section class="card">
					<div class="top">
						<Images {c} kind="pnj" e={p} size={112} to={1} />
						<div class="stack">
							<h2 class="title">{p.nom || 'Sans nom'}</h2>
							{#if p.role}<p class="sub">{p.role}</p>{/if}
							<div class="row">
								{#if p.type !== 'À préciser'}<span class="chip">{p.type}</span>{/if}
								{#if p.pantheon}<span class="chip">{p.pantheon}</span>{/if}
								{#if p.attitude !== 'Inconnue' || p.attVal}<span class="chip">{p.attitude}{p.attVal && ` · ${p.attVal}`}</span>{/if}
								{#if p.etat !== '—'}<span class={['chip', { good: p.etat === 'Vivant' }]}>{p.etat}</span>{/if}
								{#if p.cache}<span class="chip secret">Inconnu des PJ</span>{/if}
								{#each p.tags as t (t)}<span class="chip">#{t}</span>{/each}
							</div>
						</div>
					</div>
					<div class="row">
						<button type="button" class="btn primary" onclick={() => onedit(true)}>Modifier</button>
						{#if !c.archived}<RevealTo {c} kind="pnj" e={p} />{/if}
						<button type="button" class="btn quiet" onclick={() => c.copy('pnj', p.id)}>Copier</button>
						<button type="button" class="btn quiet" onclick={() => c.copy('pnj', p.id, true)}>Dupliquer en variante</button>
					</div>
					<Rich {c} text={p.description} />
					<div class="two"><Rich {c} label="Motivations" text={p.motivations} /><Rich {c} label="Pouvoirs" text={p.pouvoirs} /></div>
					<Images {c} kind="pnj" e={p} from={1} />
					{#if being}
						<details>
							<summary>Dans le Codex : {str(being.row.nom)}</summary>
							<p class="sub prose">{[str(being.row.titre), names(being.row.vocations) && `Vocations : ${names(being.row.vocations)}`, names(being.row.spheres) && `Sphères : ${names(being.row.spheres)}`, names(being.row.magies) && `Magies : ${names(being.row.magies)}`, str(being.row.ref)].filter(Boolean).join('\n')}</p>
						</details>
					{/if}
				</section>
				{#if sheet}
					<section class="card"><div class="head"><h2>Sa fiche</h2><span class="sub">{sheet.name}, une de tes fiches</span></div><PjSheet {c} p={sheet} /></section>
				{/if}
				{#if hasCombat(p)}<PnjCombat {c} {p} />{:else if !c.archived}<button type="button" class="btn quiet enter-combat" onclick={() => c.enter([p])}>Ajouter à l’initiative</button>{/if}
				<div class="two"><Links {c} id={p.id} /><MjNotes {c} e={p} onwrite={(patch) => Object.assign(p, patch)} /></div>
			{/if}
		{/key}
	{:else}
		<p class="info">Choisis un PNJ dans la liste, ou crée le premier.</p>
	{/if}
</Split>

<style>
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-start;
		gap: 20px;
	}
	.top > .stack {
		flex: 1 1 260px;
		gap: 10px;
	}
	.enter-combat {
		align-self: flex-start;
	}
</style>
