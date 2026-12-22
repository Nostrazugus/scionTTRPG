<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import type { TableRow } from '#lib/supabase/tables.ts';
	import Axis from './Axis.svelte';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Boxes from './Boxes.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import LevelTrack from './LevelTrack.svelte';
	import Reminder from './Reminder.svelte';
	import RemoveButton from './RemoveButton.svelte';
	import { apotheoseOpen, deedState, divineDiceOpen, LEGEND_MAX, nextDeed, removeEchelle } from './rules.ts';
	import { newId, type AxisKey, type Resource } from './sheet.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		/** Table du personnage : le Momentum et les Dés Collatéraux y sont tenus par le MJ. */
		table: TableRow | null;
	}
	let { editor, lists, table }: Props = $props();
	const d = $derived(editor.data);

	const GAIN_COST: [string, string][] = [['Gain', 'Gains'], ['Dépense', 'Dépenses']];
	const RESOURCES: { key: Resource; label: string; rows: string; color: string; text: string; groups: [string, string][] }[] = [
		{ key: 'momentum', label: 'Momentum', rows: 'momentum', color: 'var(--acc)', text: 'var(--acc)', groups: [['Usage', 'Usages'], ['Gain', 'Gains']] },
		{ key: 'desCollateraux', label: 'Dés Collatéraux', rows: 'collateraux', color: '#cf5b58', text: '#e07a77', groups: [['Gain', 'Gains'], ['Cascade', 'Cascades']] },
		{ key: 'desDivins', label: 'Dés Divins', rows: 'desdivins', color: '#55ad74', text: '#6fc48d', groups: [['Gain', 'Gains'], ['Usage', 'Usages'], ['Cascade', 'Cascades'], ['Résultat', 'Résultats']] }
	];
	const resources = $derived(RESOURCES.filter((r) => r.key !== 'desDivins' || divineDiceOpen(d)));
	const held = (key: Resource) => !!table && key !== 'desDivins';
	const reserve = (key: Resource) => (table && key !== 'desDivins' ? ((key === 'momentum' ? table.momentum : table.collateraux) ?? 0) : d[key]);

	const axes = $derived.by(() => {
		const virtues = (pantheon: string) => {
			const p = lists.pantheons?.find((x) => x.nom === pantheon);
			return [String(p?.vertu1 ?? 'Vertu 1'), String(p?.vertu2 ?? 'Vertu 2')];
		};
		const flight = lists.envolees?.find((x) => x.nom === d.envolee);
		const all: { show: boolean; key: AxisKey; title: string; ends: string[] }[] = [
			{ show: d.ichorDivin, key: 'vertuAxisDivin', title: 'Vertus du Panthéon Divin', ends: virtues(d.divinitePantheon) },
			{ show: d.titanide, key: 'vertuAxisTitan', title: 'Vertus du Panthéon du Titan', ends: virtues(d.titanPantheon) },
			{ show: d.conscienceMythos, key: 'vertuAxisMythos', title: 'Vertus du Mythos', ends: virtues('Mythos') },
			{ show: d.heritierDraconique, key: 'rememorationAxis', title: 'Remémoration', ends: [String(flight?.chiffre ?? 'Chiffre'), String(flight?.defection ?? 'Défection')] }
		];
		return all.filter((a) => a.show);
	});

	const ACTES = [
		{ key: 'acteCourt1', label: 'Acte court 1' },
		{ key: 'acteCourt2', label: 'Acte court 2' },
		{ key: 'acteCourt3', label: 'Acte court 3' },
		{ key: 'acteMythos', label: 'Acte Mythos', onlyIf: 'conscienceMythos' },
		{ key: 'acteLong', label: 'Acte long' },
		{ key: 'acteGroupe', label: 'Acte de groupe' },
		{ key: 'acteCouvee', label: 'Acte de Couvée', onlyIf: 'heritierDraconique' },
		{ key: 'acteMemoriel', label: 'Acte Mémoriel', onlyIf: 'heritierDraconique' },
		{ key: 'acteDraconique', label: 'Acte Draconique', onlyIf: 'heritierDraconique' }
	] as const;
	const actes = $derived(ACTES.filter((a) => !('onlyIf' in a) || d[a.onlyIf]));

	const STEPS = ['La Séparation', 'Le Seuil', 'La Descente'];
	const apotheose = [1, 2, 3, 4, 5].map((n) => ({
		n,
		label: n === 1 ? 'Second Appel' : n === 5 ? 'Théophanie' : '',
		done: `apotheoseEtape${n}Done`,
		desc: `apotheoseEtape${n}Desc`,
		choice: `apotheoseEtape${n}Choix`
	}));

	const text = (key: string) => String(d[key] ?? '');
	const DONE = ['à faire', 'réussi', 'réussi', 'échoué'];
	const GREEN = '#6fc48d';
	const RED = '#e07a77';
	const deedFact = (label: string, desc: string, key: string): Fact[] => {
		const state = deedState(d[key]);
		if (!state && !text(desc)) return [];
		return [{ label, value: text(desc), struck: !!state, state: state ? { text: DONE[state], color: state === 3 ? RED : GREEN } : undefined }];
	};
	const level = (label: string, value: number): Fact => ({ label, value, strong: true, color: 'var(--acc2)' });
	const steps = (n: number) => `${Math.abs(n)} point${Math.abs(n) > 1 ? 's' : ''}`;
	const number = (e: Event & { currentTarget: HTMLInputElement }) => parseFloat(e.currentTarget.value) || 0;
	const linked = (id: string) => (Array.isArray(d.royaumes) ? d.royaumes : []).find((r) => r?.echelleId === id);
</script>

{#snippet deed(key: string, desc: string, label: string)}
	{const state = $derived(deedState(d[key]))}
	<button
		type="button"
		class={['tick', { on: state, won: state === 1 || state === 2, lost: state === 3 }]}
		aria-label="{label} : {DONE[state]}"
		onclick={() => (d[key] = nextDeed(d[key]))}
	></button>
	<input class={['plain', { struck: state }]} type="text" aria-label="Description : {label}" placeholder="Décris l’acte à accomplir" value={text(desc)} oninput={(e) => (d[desc] = e.currentTarget.value)} />
{/snippet}

<Bloc id="legende" title="Légende" resume={[[level('Niveau', d.legendTotal), ...(d.conscienceMythos ? [level('Conscience', d.mythosTotal)] : []), ...(d.heritierDraconique ? [level('Héritage', d.heritageTotal)] : [])]]}>
	<div>
		<div class="head"><h3>Niveau de Légende</h3><span class="count">{d.legendTotal - d.legendSpent} disponible{d.legendTotal - d.legendSpent > 1 ? 's' : ''} sur {d.legendTotal}</span></div>
		<LevelTrack label="Légende" total={d.legendTotal} spent={d.legendSpent} max={LEGEND_MAX[d.rangTier] ?? 0} onpick={(t, s) => { d.legendTotal = t; d.legendSpent = s; }} />
		{#if !LEGEND_MAX[d.rangTier]}<p class="hint">La Légende s’ouvre à partir du Rang Héros : choisis ton Rang dans Identité.</p>{/if}
		<Reminder rows={lists.legende} groups={GAIN_COST} />
	</div>
	{#if d.conscienceMythos}
		<div>
			<div class="head"><h3>Niveau de Conscience</h3><span class="count">{d.mythosTotal - d.mythosSpent} sur {d.mythosTotal}</span></div>
			<LevelTrack label="Conscience" color="#9a78e0" total={d.mythosTotal} spent={d.mythosSpent} onpick={(t, s) => { d.mythosTotal = t; d.mythosSpent = s; }} />
			<Reminder rows={lists.conscience} groups={GAIN_COST} />
		</div>
	{/if}
	{#if d.heritierDraconique}
		<div>
			<div class="head"><h3>Héritage</h3><span class="count">{d.heritageTotal - d.heritageSpent} sur {d.heritageTotal}</span></div>
			<LevelTrack label="Héritage" color="#5a96d6" columns={10} total={d.heritageTotal} spent={d.heritageSpent} onpick={(t, s) => { d.heritageTotal = t; d.heritageSpent = s; }} />
		</div>
	{/if}
</Bloc>

<Bloc id="reserves" title="Réserves" resume={[resources.map((r) => ({ label: r.label, value: reserve(r.key), strong: true, color: reserve(r.key) ? r.text : 'var(--muted)' }))]}>
	<div class="reserves">
		{#each resources as r (r.key)}
			<div>
				<div class="head"><h3>{r.label}</h3><span class={['count', { some: reserve(r.key) }]} style="--c: {r.text}">{reserve(r.key)}</span></div>
				<Boxes label={r.label} value={reserve(r.key)} color={r.color} disabled={held(r.key)} onpick={(v) => (d[r.key] = v)} />
				<Reminder rows={lists[r.rows]} groups={r.groups} />
			</div>
		{/each}
	</div>
</Bloc>

{#if axes.length}
	<Bloc id="vertus" title="Vertus" resume={axes.map((a) => [{ label: `${a.ends.join(', ')} :`, value: d[a.key] ? `${steps(d[a.key])} vers ${a.ends[d[a.key] > 0 ? 1 : 0]}` : 'équilibre' }])}>
		{#each axes as a (a.key)}
			<Axis title={a.title} left={a.ends[0]} right={a.ends[1]} value={d[a.key]} onpick={(v) => (d[a.key] = v)} />
		{/each}
	</Bloc>
{/if}

<Bloc id="experience" title="Expérience" resume={[[{ label: 'Restante', value: d.xpTotale - d.xpDepensee, strong: true, color: 'var(--acc)' }, { label: 'Totale', value: d.xpTotale }, { label: 'Dépensée', value: d.xpDepensee }]]}>
	<div class="xp">
		<label class="field">Totale <input type="number" min="0" inputmode="numeric" value={d.xpTotale} oninput={(e) => (d.xpTotale = number(e))} /></label>
		<label class="field">Dépensée <input type="number" min="0" inputmode="numeric" value={d.xpDepensee} oninput={(e) => (d.xpDepensee = number(e))} /></label>
		<div class="field">Restante <output>{d.xpTotale - d.xpDepensee}</output></div>
	</div>
	<Reminder rows={lists.xp} groups={GAIN_COST} />
</Bloc>

<Bloc id="actes" title="Actes" empty="Aucun Acte rempli" resume={actes.map((a) => deedFact(a.label, a.key, `${a.key}Done`))}>
	<ul class="deeds">
		{#each actes as a (a.key)}
			<li>
				<span class="name">{a.label}</span>
				{@render deed(`${a.key}Done`, a.key, a.label)}
			</li>
		{/each}
	</ul>
</Bloc>

{#if apotheoseOpen(d)}
	<Bloc id="apotheose" title="Apothéose" empty="Aucune étape remplie" resume={apotheose.map((s) => deedFact(s.label || text(s.choice) || `Étape ${s.n}`, s.desc, s.done))}>
		<ul class="deeds">
			{#each apotheose as s (s.n)}
				<li>
					{#if s.label}
						<span class="name">{s.label}</span>
					{:else}
						<div class="name">
							<Choice
								label="Étape {s.n}"
								value={text(s.choice)}
								options={STEPS.map((value) => ({ value, disabled: apotheose.some((o) => o.n !== s.n && d[o.choice] === value) }))}
								onpick={(v) => (d[s.choice] = v)}
							/>
						</div>
					{/if}
					{@render deed(s.done, s.desc, s.label || text(s.choice) || `Étape ${s.n}`)}
				</li>
			{/each}
		</ul>
	</Bloc>
{/if}

{#if d.ichorDivin || d.titanide}
	<Bloc id="echelle" title="Échelle" empty="Aucune Échelle" resume={[d.echelles.filter((e) => e.type || e.niveau !== '').map((e) => level(e.type || 'Sans type', e.niveau || 0))]}>
		{#each d.echelles as e (e.id)}
			{const realm = $derived(linked(e.id))}
			<div class="scale">
				<label class="field">Type <input type="text" bind:value={e.type} placeholder="Type d’Échelle" /></label>
				<label class="field level">
					Niveau
					<input type="number" inputmode="numeric" value={e.niveau} oninput={(ev) => (e.niveau = ev.currentTarget.value === '' ? '' : parseInt(ev.currentTarget.value, 10) || 0)} />
				</label>
				<RemoveButton what="cette Échelle" onremove={() => removeEchelle(d, e.id)} />
				{#if realm}<p class="hint">Vient du Royaume {realm.nom || 'sans nom'}.</p>{/if}
			</div>
		{:else}
			<p class="hint">Aucune Échelle pour l’instant.</p>
		{/each}
		<button type="button" class="btn edit-only" onclick={() => d.echelles.push({ id: newId('ech'), type: '', niveau: '' })}>Ajouter une Échelle</button>
	</Bloc>
{/if}

<Bloc id="titres" title="Titres Légendaires" empty="Aucun Titre"
	help={d.legendTotal ? 'Exploit d’Échelle : dépense 1 point de Légende pour invoquer un Titre et ajouter la moitié de ta Légende à ton Échelle.' : 'Chaque point de Légende ouvre un emplacement de Titre.'}
	resume={d.titres.slice(0, d.legendTotal).map((t, i) => (t ? [{ label: `Niveau ${i + 1}`, value: t }] : []))}
>
	<div class="titles">
		{#each { length: Math.min(d.legendTotal, d.titres.length) }, i (i)}
			<label class="field">Niveau {i + 1} <input type="text" bind:value={d.titres[i]} placeholder="Titre à remplir" /></label>
		{/each}
	</div>
</Bloc>

<style>
	h3 {
		font: 500 16px var(--body);
		color: var(--text2);
	}
	.count {
		font-size: 15px;
		font-variant-numeric: tabular-nums;
		color: var(--sub);
	}
	.some {
		font-weight: 600;
		color: var(--c);
	}
	.head:has(+ :global(.track)) {
		margin-bottom: 16px;
	}
	.won {
		--c: #55ad74;
	}
	.lost {
		--c: #cf5b58;
	}
	.won::before,
	.lost::before {
		font: 700 14px/1 var(--body);
		display: grid;
		place-items: center;
		color: #0f0e14;
	}
	.won::before {
		content: '✓' !important;
	}
	.lost::before {
		content: '✕' !important;
	}
	.struck {
		text-decoration: line-through;
		color: var(--muted) !important;
	}
	.reserves {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
		gap: 20px 36px;
	}
	.reserves .head {
		max-width: 340px;
	}
	.xp {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 180px));
		gap: 16px;
	}
	output {
		min-height: 44px;
		font: 400 32px/44px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
	}
	.deeds {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.deeds li {
		display: grid;
		grid-template-columns: 180px 44px minmax(0, 1fr);
		align-items: center;
		gap: 4px 8px;
	}
	.name {
		font-size: 15px;
		color: var(--text2);
	}
	.scale {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 12px;
	}
	.scale .field {
		flex: 1 1 160px;
	}
	.scale .level {
		flex: 0 1 110px;
	}
	.scale input {
		min-width: 0;
		width: 100%;
	}
	.scale .hint {
		flex-basis: 100%;
	}
	.btn {
		align-self: flex-start;
	}
	.titles {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(280px, 100%), 1fr));
		gap: 14px 20px;
	}
	@media (max-width: 640px) {
		.deeds li {
			grid-template-columns: 44px minmax(0, 1fr);
			row-gap: 0;
		}
		.name {
			grid-column: 1 / -1;
		}
	}
</style>
