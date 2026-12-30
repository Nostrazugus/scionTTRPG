<script lang="ts">
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import CodexLink from './CodexLink.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import NameList from './NameList.svelte';
	import { countDons, freeSpheres, powerKey, realmDons, sphereItems, spherePowers, str } from './powers.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { removeAnswers } from './xp.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		ongoto: (section: string) => void;
	}
	let { editor, lists, ongoto }: Props = $props();
	const d = $derived(editor.data);

	const items = $derived(sphereItems(d, lists));
	const dons = $derived(countDons(d, new Set(items.map((i) => i.name))));
	const advised = $derived(Math.max(2, d.legendTotal));
	const royaumes = $derived(realmDons(d));

	const options = $derived(freeSpheres(lists));

	const FACTS: [string, string][] = [
		['Coût', 'cout'],
		['Durée', 'duree'],
		['Cible', 'cible'],
		['Distance', 'distance'],
		['Action', 'action'],
		['Choc de Volontés', 'chocVolonte']
	];
	const MARK: Record<string, string> = { Oui: ' (Corrompu)', Mythos: ' (Mythos)' };
	const facts = (row: Record<string, unknown> | undefined) => FACTS.map(([l, f]): [string, unknown] => [l, row?.[f]]);
	const donsOf = (sphere: string) => (lists.dons ?? []).filter((x) => x.sphere === sphere);
</script>

<p class="hint">
	{dons.total} {dons.total > 1 ? 'Dons choisis' : 'Don choisi'}. Repère : un par point de Légende, deux au minimum, soit {advised} pour toi.
	{#if dons.kept.length}Les Dons de {dons.kept.join(', ')} sont gardés de côté : ils reviennent si tu reprends la Sphère.{/if}
</p>

{#each items as item (item.key)}
	{const info = $derived(lists.spheres?.find((s) => s.nom === item.name))}
	{const view = $derived(spherePowers(d, lists, item.name))}
	{const manual = $derived(item.kind === 'manual' ? d.spheres[item.index] : undefined)}
	{#snippet pick()}
		{#if manual}
			<div class="pick"><Choice label="Sphère ajoutée {item.index + 1}" value={manual.name} {options} placeholder="— Sphère —" onpick={(name) => (manual.name = name)} /></div>
			<CodexLink tab="spheres" name={manual.name} />
			<RemoveButton what={manual.name || 'cette Sphère'} onremove={() => d.spheres.splice(item.index, 1)} />
		{/if}
	{/snippet}
	{#snippet link()}<CodexLink tab="spheres" name={item.name} />{/snippet}
	<Bloc
		id="sphere-{item.name || item.key}" title={item.name || 'Nouvelle Sphère'} empty="Aucun Don choisi" head={manual ? pick : undefined} aside={manual ? undefined : link}
		resume={[[...(manual?.theme ? [{ label: 'Thème', value: manual.theme }] : []), ...(d.sphereDons[item.name] ?? []).filter((x) => x.nom).map((x) => ({ value: x.nom }))]]}
	>
		{#if manual}
			<div class="grid">
				<label class="field">Thème <input type="text" bind:value={manual.theme} placeholder="Thème de la Sphère" /></label>
				<label class="field">Source <input type="text" bind:value={manual.source} placeholder="D’où elle vient" /></label>
			</div>
		{:else}
			{#each item.sources as src, i (i)}
				<p class="from">
					{#if src.section}<Go to={src.section} {ongoto}>{src.label}</Go>{:else}{src.label}{/if}
					{#if src.theme}<span><i>Thème</i> {src.theme}</span>{/if}
				</p>
			{/each}
		{/if}

		{#if item.name}
			{#if view.choice}
				<div class="powers" role="group" aria-label="Pouvoir actif, {item.name}">
					{#each view.powers as p (p.id)}
						<button type="button" class={{ on: view.actives.includes(p) }} aria-pressed={view.actives.includes(p)} onclick={() => (d.sphereActivePower[item.name] = p.id)}>{p.label}</button>
					{/each}
				</div>
			{/if}
			{#each view.actives as active, i (active.id)}
				{const drop = () => (d.spheresDeuxPouvoirs = d.spheresDeuxPouvoirs.filter((s) => s !== item.name))}
				<Entry closed name={active.label} power={powerKey('Sphère', item.name, active.label)} texts={[['', active.text], ...(i ? [] : [['À propos de la Sphère', info?.description] as [string, unknown]])]}
					what="le second pouvoir de {item.name}" onremove={i && d.spheresDeuxPouvoirs.includes(item.name) ? drop : undefined}
					answers={() => removeAnswers(d, (e) => e.kind === 'pouvoirs' && e.sphere === item.name, drop)} />
			{/each}
			<div class="dons">
				<NameList
					bind:items={() => d.sphereDons[item.name] ?? [], (v) => (d.sphereDons[item.name] = v)}
					rows={donsOf(item.name)}
					what="Don"
					codex={['dons', 'sphere']}
					label={(r) => `${r.nom}${MARK[str(r.corrompu)] ?? ''}`}
					facts={FACTS}
					answers={(nom, act) => removeAnswers(d, (e) => e.kind === 'don' && e.sphere === item.name && e.nom === nom, act)}
				/>
			</div>
		{/if}
	</Bloc>
{:else}
	<section class="card"><p class="hint">Aucune Sphère pour l’instant. Celle de ton Panthéon apparaît dès qu’il est choisi dans « Identité ».</p></section>
{/each}
<button type="button" class="btn edit-only" onclick={() => d.spheres.push({ name: '', theme: '', source: '' })}>Ajouter une Sphère</button>

{#if royaumes.length}
	<Bloc id="dons-royaume" title="Dons de Royaume" resume={[royaumes.map((r) => ({ value: r.nom }))]}>
		{#each royaumes as r, i (i)}
			{const row = $derived(donsOf(r.sphere).find((x) => x.nom === r.nom))}
			<Entry codex={['dons', r.sphere]} name={r.nom} power={powerKey('Don', r.sphere, r.nom)} tag="{r.sphere} · {r.from}" facts={facts(row)} texts={[['', row?.description]]} />
		{/each}
	</Bloc>
{/if}

<style>
	.pick {
		flex: 1 1 200px;
		min-width: 0;
	}
	.from {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 18px;
		font-size: 0.9375rem;
		color: var(--text2);
	}
	i {
		font-style: normal;
		color: var(--sub);
	}
	.powers {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.powers button {
		min-height: 44px;
		padding: 0 16px;
		border-radius: 999px;
		border: 1px solid var(--line2);
		background: none;
		color: var(--text2);
		font-size: 0.9375rem;
		cursor: pointer;
		transition: border-color 0.25s, color 0.25s;
	}
	.powers .on {
		border-color: var(--acc);
		color: var(--acc2);
	}
	.powers button:disabled {
		cursor: default;
	}
	.dons {
		display: flex;
		flex-direction: column;
		gap: 16px;
		padding-top: 16px;
		border-top: 1px solid var(--line);
	}
	.btn {
		align-self: flex-start;
	}
</style>
