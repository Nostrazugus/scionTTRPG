<script lang="ts">
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import Defis from './Defis.svelte';
	import EditHead from './EditHead.svelte';
	import Links from './Links.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import OnTable from './OnTable.svelte';
	import RevealTo from './RevealTo.svelte';
	import Rich from './Rich.svelte';
	import Split from './Split.svelte';
	import Tags from './Tags.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { STATUTS, TYPES_QUETE } from './registre.ts';

	let { c, id, editing, onedit }: { c: Campaign; id: string; editing: boolean; onedit: (on: boolean) => void } = $props();
	const q = $derived(c.get('quetes', id));
	const rank = (x: { id: string }) => STATUTS.indexOf(c.get('quetes', x.id)?.statut ?? '');
	const items = $derived(c.of('quetes').sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title, 'fr', { numeric: true })));
	/** C'est elle que montre la Table. */
	const shown = $derived(!!q && c.group.id === q.id);
	const done = $derived(q?.objectifs.filter((o) => o.fait).length ?? 0);
	let step = $state('');
	function addStep(e: SubmitEvent) {
		e.preventDefault();
		if (!step.trim()) return;
		q!.objectifs.push({ texte: step.trim(), fait: false });
		step = '';
	}
</script>

<Split open={!!q} back="Les quêtes" onback={() => c.go('quetes')}>
	{#snippet list()}
		<Listing
			title="Quêtes" {items} selected={id} action={!c.archived && 'Nouvelle'} empty="Aucune quête.{c.archived ? '' : ' Crée la première.'}" onaction={() => c.add('quetes', { statut: 'Active' })} onopen={(x) => c.go('quetes', x)}
			reveal={{ c, kind: 'quetes' }}
			modes={[{ label: 'En cours', keep: (i) => rank(i) < 3 }, { label: 'Statut', group: (i) => c.get('quetes', i.id)?.statut || '—' }, { label: 'Type', group: (i) => c.get('quetes', i.id)?.type || '—' }]}
		/>
	{/snippet}
	{#if q}
		{#key q.id}
			{#if editing}
				<section class="card">
					<EditHead title="Quête" what="la quête" warn="Les liens qui mènent à elle partent aussi.{shown ? ' La Table garde ce qu’elle montre.' : ''}" onremove={() => c.remove('quetes', q.id)} ondone={() => onedit(false)} />
					<Txt label="Titre" bind:value={q.titre} />
					<div class="two"><Txt label="Type" bind:value={q.type} options={TYPES_QUETE} /><Txt label="Statut" bind:value={q.statut} options={STATUTS} /></div>
					<OnTable {c} {q} editing />
					<Txt label="Résumé" bind:value={q.resume} area />
					<Txt label="Accroche" bind:value={q.accroche} area />
					<Txt label="Récompenses" bind:value={q.recompenses} area ph="XP, Légende, Privilèges…" />
					<Tags e={q} />
				</section>
			{:else}
				<section class="card">
					<div class="head"><h2 class="title">{q.titre || 'Sans nom'}</h2><div class="row">{#if !c.archived}<button type="button" class="btn primary" onclick={() => onedit(true)}>Modifier</button><RevealTo {c} kind="quetes" e={q} />{/if}</div></div>
					<div class="row">
						{#if shown}<span class="chip gold">Acte de groupe de la table</span>{/if}
						<span class="chip">{q.type}</span>
						<span class={['chip', { good: q.statut === 'Active' }]}>{q.statut}</span>
						{#if q.cache}<span class="chip secret">Inconnue des PJ</span>{/if}
						{#each q.tags as t (t)}<span class="chip">#{t}</span>{/each}
					</div>
					<OnTable {c} {q} editing={false} />
					<Rich {c} text={q.resume} />
					<Rich {c} label="Accroche" text={q.accroche} />
				</section>
			{/if}
			<section class="card">
				<div class="head"><h2>Jalons</h2><span class="sub">{q.objectifs.length ? `${done} sur ${q.objectifs.length} · ` : ''}chaque jalon rapporte 1 XP de groupe</span></div>
				{#if q.objectifs.length}
					<div class="meter" aria-hidden="true"><div style="width: {(done / q.objectifs.length) * 100}%"></div></div>
					<ul class="lines">
						{#each q.objectifs as o, i (o)}
							<li>
								<input type="checkbox" bind:checked={o.fait} disabled={c.archived} aria-label="{o.texte || 'Jalon'} : atteint" />
								{#if editing}<input class="plain step" type="text" bind:value={o.texte} aria-label="Jalon {i + 1}" /><RemoveButton what="ce jalon" onremove={() => q.objectifs.splice(i, 1)} />
								{:else}<span class="step">{o.texte}</span>{/if}
							</li>
						{/each}
					</ul>
				{/if}
				{#if !c.archived}<form class="row" onsubmit={addStep}>
					<input class="plain step" type="text" bind:value={step} placeholder="Ajouter un jalon" aria-label="Nouveau jalon" autocomplete="off" />
					<button class="btn quiet" disabled={!step.trim()}>Ajouter</button>
				</form>{/if}
				{#if !editing}<Rich {c} label="Récompenses" text={q.recompenses} />{/if}
			</section>
			<Defis {c} e={q} />
			{#if !editing}<div class="two"><Links {c} id={q.id} /><MjNotes {c} e={q} onwrite={(patch) => Object.assign(q, patch)} /></div>{/if}
		{/key}
	{:else if items.length}
		<p class="info">Choisis une quête dans la liste.</p>
	{/if}
</Split>

<style>
	.step {
		flex: 1;
		width: auto;
	}
	form {
		flex-wrap: nowrap;
	}
</style>
