<script lang="ts">
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import { SANTE } from '#lib/fiche/sheet.ts';
	import { removing } from '#lib/undoing.svelte.ts';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { health, newId, type Pnj } from './registre.ts';
	import { activeForme, addForme, barSummary, detail, dropForme, dropSegment, formeName, isSegmented, makeSegments, MAX_CASES, MAX_SEGMENTS, segmentLife, segmentName, takeModel, toModel, typeLabel } from './vie.ts';

	/** Réglages de la barre de vie. `limit` : cases d'un PNJ Segmenté, au plus, d'après son Archétype. */
	let { c, p, limit }: { c: Campaign; p: Pnj; limit?: number } = $props();
	const v = $derived(p.vie?.on ? p.vie : undefined);
	const f = $derived(v && activeForme(v));
	const total = $derived(f ? f.segments.length * segmentLife(f) : 0);
	const COLUMNS = [['count', 'Cases'], ['casesBonus', 'Cases bonus'], ['penalite', 'Pénalité']] as const;

	/* Modèles */
	let choosing = $state(false);
	let naming = $state(false);
	let name = $state('');
	const models = $derived(c.v2.barres);
	function keep(e: SubmitEvent) {
		e.preventDefault();
		c.v2.barres.push(toModel(name.trim() || p.nom || 'Sans nom', v!));
		naming = false;
	}

	/* Qualité « Segmenté » */
	let later = $state(false);
	let count = $state(3);
	const top = $derived(limit ?? health(p) * 2);
	const share = $derived(Math.max(1, Math.floor(top / Math.max(1, count))));
	let typed = $state<number | null>(null);
	const cases = $derived(typed ?? share);
	const offered = $derived(isSegmented(p) && !later && (!p.vie || activeForme(p.vie).segments.length < 2));
	const planned = $derived(count * (p.vie ? segmentLife(activeForme(p.vie)) : cases));
	const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.floor(n) || min));
</script>

<div class="stack">
	<div class="head">
		<h3>Barre de vie</h3>
		<div class="row">
			{#if models.length}<button type="button" class="btn quiet" aria-expanded={choosing} onclick={() => (choosing = !choosing)}>Prendre un modèle</button>{/if}
			{#if v}
				<button type="button" class="btn quiet" aria-expanded={naming} onclick={() => { name = p.nom; naming = !naming; }}>Garder comme modèle</button>
				<button type="button" class="btn quiet" onclick={() => (v.on = false)}>Revenir à la barre simple</button>
			{:else}<button type="button" class="btn" onclick={() => detail(p)}>Barre détaillée</button>{/if}
		</div>
	</div>
	{#if !v}<p class="sub">Barre simple : ses cases sont le champ « Santé ». La barre détaillée a des Formes, des Segments et des types de cases, comme les fiches des joueurs.</p>{/if}

	{#if choosing && models.length}
		<div class="box">
			<p class="sub">Un modèle remplace la barre détaillée de ce PNJ et efface ses blessures.</p>
			{#each models as m (m.id)}
				<div class="row">
					<div class="grow"><span>{m.nom || 'Sans nom'}</span> <span class="sub">{barSummary(m.formes)}</span></div>
					<button type="button" class="btn" aria-label="Prendre {m.nom}" onclick={() => { choosing = false; removing(c.editor, m.nom, () => takeModel(p, m), undefined, 'Barre prise'); }}>Prendre</button>
					<RemoveButton what="le modèle {m.nom}" said={m.nom} onremove={() => (c.v2.barres = models.filter((x) => x.id !== m.id))} />
				</div>
			{/each}
		</div>
	{/if}
	{#if naming && v}
		<form class="box row" onsubmit={keep}>
			<label class="field grow">Nom du modèle <input type="text" bind:value={name} maxlength="80" autocomplete="off" /></label>
			<button class="btn">Garder</button>
			<button type="button" class="btn quiet" onclick={() => (naming = false)}>Annuler</button>
		</form>
	{/if}

	{#if offered}
		<div class="box">
			<h3>Créer ses Segments ?</h3>
			<p class="sub">Ce PNJ a la Qualité Segmenté (Titanomachy p. 100).</p>
			<div class="small">
				<label class="field">Segments <input type="number" min="2" max={MAX_SEGMENTS} inputmode="numeric" value={count} onchange={(e) => (e.currentTarget.value = String((count = clamp(e.currentTarget.valueAsNumber, 2, MAX_SEGMENTS))))} /></label>
				{#if !p.vie}<label class="field">Cases par Segment <input type="number" min="1" max={MAX_CASES} inputmode="numeric" value={cases} onchange={(e) => (e.currentTarget.value = String((typed = clamp(e.currentTarget.valueAsNumber, 1, MAX_CASES))))} /></label>{/if}
			</div>
			<p>{planned} cases en tout{#if top}{' '}<span class="sub">· {top} au plus, le double de la Santé {limit ? 'de son Archétype' : 'du PNJ'}</span>{/if}</p>
			<div class="row">
				<button type="button" class="btn primary" disabled={!!top && planned > top} onclick={() => makeSegments(p, count, cases)}>Créer les Segments</button>
				<button type="button" class="btn quiet" onclick={() => (later = true)}>Non, plus tard</button>
			</div>
		</div>
	{/if}

	{#if v && f}
		<div class="row" role="group" aria-label="Formes">
			{#each v.formes as x, i (x.id)}<button type="button" class={['btn', x === f ? 'picked' : 'quiet']} aria-pressed={x === f} onclick={() => (v.active = x.id)}>{formeName(v, i)}</button>{/each}
			<button type="button" class="btn" onclick={() => addForme(v)}>Ajouter une Forme</button>
		</div>
		{#key f.id}
			<div class="two">
				<div class="stack">
					<Txt label="Nom de la Forme" bind:value={f.nom} />
					<div class="pair"><Txt label="Défense" bind:value={f.def} num ph={p.antDef} /><Txt label="Initiative" bind:value={f.init} num ph={p.antInit} /></div>
					<p class="sub">Vides, elles restent celles du PNJ.</p>
					<h3>Segments</h3>
					{#each f.segments as s, i (s.id)}
						<div class="row"><input class="plain grow" type="text" bind:value={s.nom} placeholder="Segment {i + 1}" aria-label="Nom du Segment {i + 1}" autocomplete="off" />{#if f.segments.length > 1}<RemoveButton what={segmentName(f, i)} onremove={() => dropSegment(f, s.id)} />{/if}</div>
					{/each}
					<div class="row">
						<button type="button" class="btn" disabled={f.segments.length >= MAX_SEGMENTS} onclick={() => f.segments.push({ id: newId('seg'), nom: '' })}>Ajouter un Segment</button>
						{#if v.formes.length > 1}<span class="sub">Supprimer cette Forme</span><RemoveButton what={formeName(v, v.formes.indexOf(f))} onremove={() => dropForme(v, f.id)} />{/if}
					</div>
				</div>
				<div class="stack">
					<h3>Cases de chaque Segment</h3>
					<div class="table">
						<span></span>{#each COLUMNS as [key, l] (key)}<span class="sub">{l}</span>{/each}
						{#each SANTE as type (type)}
							<span>{typeLabel(type)}</span>
							{#each COLUMNS as [key, l] (key)}
								<input class="plain" type="number" inputmode={key === 'penalite' ? 'text' : 'numeric'} min={key === 'penalite' ? -20 : 0} max={key === 'penalite' ? 20 : MAX_CASES} aria-label="{l}, {typeLabel(type)}" value={f.segmentDefinition[type][key]} oninput={(e) => (f.segmentDefinition[type][key] = Math.max(key === 'penalite' ? -20 : 0, Math.min(key === 'penalite' ? 20 : MAX_CASES, Math.trunc(Number(e.currentTarget.value)) || 0)))} />
							{/each}
						{/each}
					</div>
					<p class="sub">{f.segments.length > 1 ? `Les mêmes pour les ${f.segments.length} Segments : ${segmentLife(f)} cases chacun, ${total} en tout` : `${total} ${total > 1 ? 'cases' : 'case'}`}, sans l’Armure Dure.</p>
					{#if isSegmented(p) && limit && total > limit}<p class="over">Segmenté : {limit} cases au plus, le double de la Santé de son Archétype (Titanomachy p. 100).</p>{/if}
				</div>
			</div>
		{/key}
	{/if}
</div>

<style>
	.box {
		display: flex;
		flex-direction: column;
		gap: 12px;
		padding: 16px;
		border-radius: 14px;
		background: var(--bg);
	}
	.box.row {
		flex-direction: row;
		align-items: flex-end;
	}
	.grow {
		flex: 1 1 160px;
		min-width: 0;
	}
	.pair {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 12px;
	}
	.picked {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.table {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) repeat(3, minmax(0, 1fr));
		align-items: center;
		gap: 8px 10px;
		font-size: 0.9375rem;
	}
	.table input {
		width: 100%;
		min-width: 0;
	}
	.over {
		margin: 0;
		font-size: 0.875rem;
		color: color-mix(in srgb, #cf5b58 60%, var(--text));
	}
</style>
