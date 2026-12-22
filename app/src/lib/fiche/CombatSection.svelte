<script lang="ts">
	import { untrack } from 'svelte';
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import { byText, str } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { tickHealth } from './rules.ts';
	import { fitSegments, newForme, SANTE, type Condition, type Forme, type Gear, type HealthMark, type Segment } from './sheet.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		/** Adresse du Codex. */
		codex: string;
		ongoto: (section: string) => void;
	}
	let { editor, lists, codex, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const STATS = [['initiative', 'Initiative'], ['mouvement', 'Mouvement'], ['defense', 'Défense']] as const;
	const PORTEES = ['Proche', 'Courte', 'Moyenne', 'Longue', 'Extrême'].map((value) => ({ value }));
	const GEAR = [
		{ key: 'armes', title: 'Armes', one: 'Arme', none: 'Aucune Arme' },
		{ key: 'armures', title: 'Armures', one: 'Armure', none: 'Aucune Armure' }
	] as const;
	const COLUMNS = [['count', 'Cases'], ['casesBonus', 'Cases bonus'], ['penalite', 'Pénalité']] as const;
	const ARMOR = '#5a96d6';
	const RED = '#cf5b58';

	const label = (type: string) => (type === 'Sain' ? 'Armure Dure' : type);
	const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
	const number = (e: Event & { currentTarget: HTMLInputElement }) => (e.currentTarget.value === '' ? '' : parseInt(e.currentTarget.value, 10) || 0);
	const total = (f: Forme, type: string) => f.segmentDefinition[type].count + f.segmentDefinition[type].casesBonus;
	const types = (f: Forme) => SANTE.filter((t) => total(f, t) > 0);
	const ticked = (f: Forme, s: Segment) => types(f).flatMap((type) => s.marks[type].slice(0, total(f, type)).filter((m) => m.checked).map((mark) => ({ type, mark })));
	const woundOf = (mark: HealthMark) => (mark.blessure ? d.conditions.find((c) => c.blessure?.id === mark.blessure) : undefined);

	/** Blessure dont la case vient d'être décochée : on propose de la retirer. */
	let healed: { segment: Segment; wound: Condition } | undefined = $state.raw();
	function tick(segment: Segment, mark: HealthMark, type: string) {
		const wound = tickHealth(d, mark, type);
		healed = wound && { segment, wound };
	}
	function dropWound(wound: Condition) {
		d.conditions = d.conditions.filter((c) => c.blessure?.id !== wound.blessure?.id);
		healed = undefined;
	}
	/** Le nom vit sur la Condition ; la case en garde une copie pour l'ancien site. */
	function rename(mark: HealthMark, name: string) {
		mark.description = name;
		const wound = woundOf(mark);
		if (wound) wound.name = name;
	}

	const setRow = (f: Forme, type: string, key: 'count' | 'casesBonus' | 'penalite', value: number) => {
		f.segmentDefinition[type][key] = key === 'penalite' ? value : Math.max(0, value);
		fitSegments(f);
	};
	function addSegment(f: Forme) {
		f.segments.push({ nom: '', marks: Object.fromEntries(SANTE.map((t) => [t, []])) });
		fitSegments(f);
	}

	const formeResume = (f: Forme): Fact[][] =>
		f.segments.map((s, i) => [
			{ label: s.nom || `Segment ${i + 1}`, value: `${types(f).reduce((n, t) => n + total(f, t), 0) - ticked(f, s).length} cases libres` },
			...ticked(f, s).map(({ type, mark }) => ({ value: woundOf(mark)?.name || mark.description || label(type), box: type === 'Sain' ? ARMOR : RED }))
		]);
	const gearResume = (list: Gear[]): Fact[][] =>
		list.map((g) => [
			{ value: g.nom || 'Sans nom', box: g.equipe ? 'var(--acc)' : '', strong: true },
			...(g.portee ? [{ label: 'Portée', value: g.portee }] : []),
			...(g.etiquettes.some(Boolean) ? [{ label: 'Étiquettes', value: g.etiquettes.filter(Boolean).join(', ') }] : [])
		]);
	const tags = $derived(Object.fromEntries(GEAR.map(({ key }) => [key, (lists[key] ?? []).map((t) => str(t.nom)).sort(byText)])));
</script>

<Bloc
	id="combat-stats" title="Statistiques de Combat"
	help="Initiative : Ruse + Compétence de Combat. Mouvement : Athlétisme + Physique. Défense : valeur de Résistance la plus élevée + Armure souple."
	resume={[STATS.map(([k, l]) => ({ label: l, value: d[k] === '' ? 0 : d[k], strong: true, color: 'var(--acc2)' }))]}
>
	{#snippet aside()}<Go to="cascades" {ongoto}>Voir les Cascades de Combat</Go>{/snippet}
	<div class="stats">
		{#each STATS as [key, l] (key)}
			<label class="field">{l} <input type="number" inputmode="numeric" value={d[key]} oninput={(e) => (d[key] = number(e))} /></label>
		{/each}
	</div>
</Bloc>

<h2 class="group">Formes et Barres de Vie</h2>
{#each d.formes as f, i (f)}
	{#snippet head()}
		<input class="plain name" type="text" bind:value={f.nom} placeholder="Nom de la Forme" aria-label="Nom, Forme {i + 1}" />
		<RemoveButton what={f.nom || 'cette Forme'} onremove={() => d.formes.splice(i, 1)} />
	{/snippet}
	<Bloc id="forme-{f.nom || i}" title={f.nom || 'Nouvelle Forme'} {head} resume={formeResume(f)} empty="Aucun Segment">
		{#each f.segments as s, n (s)}
			<div class="segment">
				<div class="top">
					<input class="plain" type="text" bind:value={s.nom} placeholder="Segment {n + 1}" aria-label="Nom du Segment {n + 1}" />
					<RemoveButton what={s.nom || 'ce Segment'} onremove={() => f.segments.splice(n, 1)} />
				</div>
				<div class="track">
					{#each types(f) as type (type)}
						<div class="kind" style="--c: {type === 'Sain' ? ARMOR : RED}">
							<span>{label(type)}{#if f.segmentDefinition[type].penalite}<b>{signed(f.segmentDefinition[type].penalite)}</b>{/if}</span>
							<div class="squares">
								{#each s.marks[type].slice(0, total(f, type)) as mark, m (m)}
									<button type="button" class={{ on: mark.checked }} aria-label="{label(type)} {m + 1}" aria-pressed={mark.checked} onclick={() => tick(s, mark, type)}></button>
								{/each}
							</div>
						</div>
					{:else}
						<p class="hint">Règle les cases ci-dessous pour les voir ici.</p>
					{/each}
				</div>
				{#if healed?.segment === s}
					{const wound = $derived(healed.wound)}
					<p class="healed">
						Retirer aussi la Blessure « {wound.name || 'sans nom'} » des Conditions ?
						<button type="button" class="btn" onclick={() => dropWound(wound)}>Retirer</button>
						<button type="button" class="btn" onclick={() => (healed = undefined)}>Garder</button>
					</p>
				{/if}
				{#each ticked(f, s) as { type, mark } (mark)}
					{const wound = $derived(woundOf(mark))}
					{const penalty = $derived(f.segmentDefinition[type].penalite)}
					<div class="wound" style="--c: {type === 'Sain' ? ARMOR : RED}">
						<label class="field">
							{label(type)}{penalty ? `, pénalité ${signed(penalty)}` : ''}
							<input type="text" value={wound ? wound.name : mark.description} placeholder={type === 'Sain' ? 'Ce que l’armure a encaissé' : 'Nom de la Blessure'} oninput={(e) => rename(mark, e.currentTarget.value)} />
						</label>
						{#if wound}
							<label class="field">Effet <textarea bind:value={wound.effet}></textarea></label>
							<label class="field">Résolution <textarea bind:value={wound.resolution}></textarea></label>
						{/if}
					</div>
				{/each}
				{#if ticked(f, s).some(({ mark }) => woundOf(mark))}<Go to="conditions" {ongoto}>Voir dans Conditions</Go>{/if}
			</div>
		{/each}
		<button type="button" class="btn edit-only" onclick={() => addSegment(f)}>Ajouter un Segment</button>
		<!-- Ouvert au départ s'il n'y a aucune case ; ensuite, seul le joueur le replie. -->
		<details class="settings" {@attach (el) => void (el.open = untrack(() => !types(f).length))}>
			<summary>Cases de chaque Segment</summary>
			<div class="table">
				<span></span>
				{#each COLUMNS as [key, l] (key)}<span class="col">{l}</span>{/each}
				{#each SANTE as type (type)}
					<span>{label(type)}</span>
					{#each COLUMNS as [key, l] (key)}
						<input class="plain" type="number" inputmode="numeric" min={key === 'penalite' ? undefined : 0} aria-label="{l}, {label(type)}" value={f.segmentDefinition[type][key]} oninput={(e) => setRow(f, type, key, number(e) || 0)} />
					{/each}
				{/each}
			</div>
		</details>
	</Bloc>
{:else}
	<section class="card"><p class="hint">Aucune Forme. Ajoutes-en une pour avoir une Barre de Vie.</p></section>
{/each}
<div class="actions"><button type="button" class="btn edit-only" onclick={() => d.formes.push(newForme())}>Ajouter une Forme</button></div>

<h2 class="group">Équipement</h2>
{#each GEAR as g (g.key)}
	{const list = $derived(d[g.key])}
	<Bloc id="combat-{g.key}" title={g.title} empty={g.none} resume={gearResume(list)}>
		{#each list as item, i (item)}
			<div class="gear">
				<div class="top">
					<button type="button" class={['tick', { on: item.equipe }]} aria-label="{item.nom || g.one} : {item.equipe ? 'équipée' : 'non équipée'}" title={item.equipe ? 'Équipée' : 'Non équipée'} aria-pressed={item.equipe} onclick={() => (item.equipe = !item.equipe)}></button>
					<input class="plain name" type="text" bind:value={item.nom} placeholder="Nom de l’{g.one}" aria-label="Nom, {g.one} {i + 1}" />
					{#if g.key === 'armes'}<div class="reach"><Choice label="Portée" value={str(item.portee)} options={PORTEES} placeholder="— Portée —" onpick={(v) => (item.portee = v)} /></div>{/if}
					<RemoveButton what={item.nom || `cette ${g.one}`} onremove={() => list.splice(i, 1)} />
				</div>
				<div class="tags">
					{#each item.etiquettes as tag, n (n)}
						{const row = $derived((lists[g.key] ?? []).find((t) => t.nom === tag))}
						{#snippet pick()}<Choice label="Étiquette {n + 1}" value={tag} options={tags[g.key].map((value) => ({ value, disabled: item.etiquettes.includes(value) }))} placeholder="— Étiquette —" onpick={(v) => (item.etiquettes[n] = v)} />{/snippet}
						<Entry name={tag} head={pick} facts={[['Coût', row?.cout]]} texts={[['', row?.description]]} what={tag || 'cette Étiquette'} onremove={() => item.etiquettes.splice(n, 1)} />
					{/each}
				</div>
				<button type="button" class="btn edit-only" onclick={() => item.etiquettes.push('')}>Ajouter une Étiquette</button>
			</div>
		{:else}
			<p class="hint">{g.none}.</p>
		{/each}
		<div class="actions">
			<button type="button" class="btn edit-only" onclick={() => (d[g.key] as Gear[]).push({ equipe: false, nom: '', ...(g.key === 'armes' && { portee: '' }), etiquettes: [] })}>Ajouter une {g.one}</button>
			<a class="btn" href="{codex}#{g.key}">{g.title} dans le Codex</a>
		</div>
	</Bloc>
{/each}

<style>
	.group {
		margin: 12px 0 -4px;
		font: 500 14px var(--body);
		color: var(--sub);
	}
	.stats,
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px 24px;
	}
	.actions {
		gap: 12px;
	}
	.gear ~ .actions {
		padding-top: 20px;
		border-top: 1px solid var(--line);
	}
	.stats input {
		width: 120px;
	}
	.name {
		font: 400 20px var(--disp);
		color: var(--acc2);
	}
	.top {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
	}
	.top > .plain,
	.name {
		flex: 1 1 180px;
		width: auto;
		min-width: 0;
	}
	.reach {
		flex: 0 1 180px;
	}
	.segment,
	.gear {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: 14px;
	}
	.segment + .segment,
	.gear + .gear {
		padding-top: 20px;
		border-top: 1px solid var(--line);
	}
	.track {
		display: flex;
		flex-wrap: wrap;
		gap: 14px 32px;
	}
	.kind {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 14px;
		color: var(--sub);
	}
	.kind b {
		margin-left: 8px;
		font-weight: 600;
		color: color-mix(in srgb, var(--c) 80%, var(--text));
	}
	.squares {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.squares button {
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		padding: 0;
		border: 1.5px solid var(--line2);
		border-radius: 10px;
		background: none;
		cursor: pointer;
		transition: background 0.2s, border-color 0.2s;
	}
	.squares button:hover {
		border-color: var(--c, var(--acc));
	}
	.squares .on {
		background: var(--c, var(--acc));
		border-color: var(--c, var(--acc));
	}
	.wound textarea {
		field-sizing: content;
		min-height: 44px;
		padding-block: 11px;
	}
	.wound {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 12px;
		padding-left: 14px;
		border-left: 1px solid var(--c);
	}
	.healed {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		color: var(--text2);
	}
	.settings summary {
		min-height: 44px;
		display: list-item;
		padding-block: 11px;
		cursor: pointer;
		font-size: 15px;
		color: var(--sub);
	}
	.table {
		display: grid;
		grid-template-columns: minmax(96px, 160px) repeat(3, minmax(0, 110px));
		align-items: center;
		gap: 8px 12px;
		font-size: 15px;
	}
	.table input {
		width: 100%;
		min-width: 0;
	}
	.col {
		font-size: 13px;
		color: var(--sub);
	}
	.tags {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr));
		gap: 16px 28px;
	}
	.btn {
		align-self: flex-start;
	}
	@media (max-width: 760px) {
		.wound {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
