<script lang="ts">
	import { toFloat } from '#lib/codex/float.svelte.ts';
	import type { ScionData } from '#lib/data/scion-data.ts';
	import Bloc, { type Fact } from './Bloc.svelte';
	import Choice from './Choice.svelte';
	import type { SheetEditor } from './editor.svelte.ts';
	import Entry from './Entry.svelte';
	import Go from './Go.svelte';
	import Levels from './Levels.svelte';
	import { byText, codexOption, freeSpheres, str } from './powers.ts';
	import { ATTACKS, knownTags, LIENS_DESTIN, PRIVILEGES, SECTE_TYPES, type Field, type PrivilegeDef } from './privileges.ts';
	import RemoveButton from './RemoveButton.svelte';
	import { nameGuideCascade } from './rules.ts';
	import { COMPETENCES, NEW_PRIVILEGE, newId, type Privilege, type PrivilegeKind, type Privileges } from './sheet.ts';
	import SphereSlots from './SphereSlots.svelte';
	import VocationField from './VocationField.svelte';
	import { removeAnswers } from './xp.ts';

	interface Props {
		editor: SheetEditor;
		lists: ScionData['lists'];
		kind: PrivilegeKind;
		/** Adresse du Codex ; chaque onglet de Privilèges y a sa rubrique du même nom. */
		codex: string;
		ongoto: (section: string) => void;
	}
	let { editor, lists, kind, codex, ongoto }: Props = $props();
	const d = $derived(editor.data);
	const def = $derived(PRIVILEGES[kind] as unknown as PrivilegeDef);
	const items = $derived(d[kind] as Privilege[]);

	const add = () => (d[kind] as Privilege[]).push(NEW_PRIVILEGE[kind]());
	const remove = (p: Privilege) => items.splice(items.indexOf(p), 1);
	const count = (e: Event & { currentTarget: HTMLInputElement }) => parseInt(e.currentTarget.value, 10) || 0;
	const linkFact = (p: Privilege): Fact[] => {
		const level = Number(p[def.link?.level ?? '']) || 0;
		const name = str(p[def.link?.name ?? '']);
		return level || name ? [{ label: 'Lien du Destin', value: [name, level || ''].filter(Boolean).join(' ') }] : [];
	};
	const summary = (p: Privilege): Fact[][] => {
		const [first = [], ...rest] = def.resume(p as never);
		return [[{ label: 'Niveau', value: p.niveau, strong: true, color: p.niveau ? 'var(--acc2)' : 'var(--muted)' }, ...first], ...rest, linkFact(p)];
	};

	const skills = COMPETENCES.map(([, value]) => ({ value }));
	/** Chaque nom une seule fois dans la même liste. */
	const once = (all: string[], used: string[]) => all.map((value) => ({ value, disabled: used.includes(value) }));
	const row = (list: string, by: Record<string, string>) => lists[list]?.find((r) => Object.entries(by).every(([k, v]) => r[k] === v));
	const donsOf = (sphere: string) => (lists.dons ?? []).filter((x) => x.sphere === sphere).map((x) => codexOption(x));

	/* Talent de Royaume : une Vocation ou une Voie Surnaturelle. */
	const groups = $derived([
		...[...new Set((lists.talents ?? []).map((t) => str(t.vocation)))].filter(Boolean).sort(byText).map((n) => ({ value: `vocation::${n}`, label: n })),
		...[...new Set((lists.talentsSurnat ?? []).map((t) => str(t.voie)))].filter(Boolean).sort(byText).map((n) => ({ value: `voie::${n}`, label: `${n} (Voie Surnaturelle)` }))
	]);
	const talentRow = (r: Privileges['royaumes'][0]) => (r.talentType === 'voie' ? row('talentsSurnat', { voie: r.talentGroupe, nom: r.talentNom }) : row('talents', { vocation: r.talentGroupe, nom: r.talentNom }));
	const talentsOfGroup = (r: Privileges['royaumes'][0]) =>
		(r.talentType === 'voie' ? (lists.talentsSurnat ?? []).filter((t) => t.voie === r.talentGroupe) : (lists.talents ?? []).filter((t) => t.vocation === r.talentGroupe)).map((t) => codexOption(t));
	function pickGroup(r: Privileges['royaumes'][0], value: string) {
		[r.talentType, r.talentGroupe = ''] = value.split('::');
		r.talentNom = '';
	}
	function addScale(r: Privileges['royaumes'][0]) {
		r.echelleId = newId('ech');
		d.echelles.push({ id: r.echelleId, type: '', niveau: '' });
	}
</script>

{#snippet rows(list: Field[][], p: Privilege)}
	{#each list as line, i (i)}
		<div class="grid">
			{#each line as f (f.key)}
				{#if f.type === 'select'}
					<div class="field">{f.label} <Choice label={f.label} value={str(p[f.key])} options={f.options!.map((value) => ({ value }))} onpick={(v) => (p[f.key] = v)} /></div>
				{:else if f.type === 'area'}
					<label class="field">{f.label} <textarea bind:value={p[f.key]} placeholder={f.placeholder}></textarea></label>
				{:else}
					<label class="field">
						{f.label}
						<input type="text" bind:value={p[f.key]} placeholder={f.placeholder} list={f.suggest && `idees-${f.key}`} />
						{#if f.suggest}<datalist id="idees-{f.key}">{#each f.suggest as v (v)}<option value={v}></option>{/each}</datalist>{/if}
					</label>
				{/if}
			{/each}
		</div>
	{/each}
{/snippet}

{#snippet creature(r: Privilege)}
	<div class="numbers">
		<div class="field">
			Santé, restante sur maximum
			<span class="health">
				<input class="plain" type="number" min="0" inputmode="numeric" aria-label="Santé restante" value={r.santeActuelle} oninput={(e) => (r.santeActuelle = count(e))} />
				/
				<input class="plain" type="number" min="0" inputmode="numeric" aria-label="Santé maximum" value={r.santeMax} oninput={(e) => (r.santeMax = count(e))} />
			</span>
		</div>
		<label class="field">Défense <input type="number" inputmode="numeric" value={r.defense} oninput={(e) => (r.defense = count(e))} /></label>
		<label class="field">Initiative <input type="number" inputmode="numeric" value={r.initiative} oninput={(e) => (r.initiative = count(e))} /></label>
	</div>
	<h4>Réserves de dés</h4>
	{#each ATTACKS as a (a.value)}
		<div class="attack">
			<label class="field">{a.label} <input type="number" min="0" inputmode="numeric" value={r[a.value]} oninput={(e) => (r[a.value] = count(e))} /></label>
			<label class="field">Actions <input type="text" bind:value={r[a.text]} placeholder="Ce qu’elle fait avec cette réserve" /></label>
		</div>
	{/each}
{/snippet}

{#snippet guide(g: Privileges['guides'][0])}
	<h4>Compétences et Cascades</h4>
	{#each g.competences.slice(0, g.niveau >= 2 ? 2 : 1) as c, i (i)}
		<div class="grid">
			<div class="field">Compétence {i + 1} <Choice label="Compétence {i + 1}" value={c.competence} options={skills} onpick={(v) => (c.competence = v)} /></div>
			<label class="field">Cascade <input type="text" value={c.cascadeNom} placeholder="Nom de la Cascade" oninput={(e) => nameGuideCascade(d, c, e.currentTarget.value)} /></label>
		</div>
	{/each}
	{#if g.competences.some((c) => c.cascadeRef)}<Go to="cascades" {ongoto}>Compléter dans Cascades</Go>{/if}
	<div class="two">
		<div class="col">
			<h4>Vocation</h4>
			<VocationField vocation={g.vocation} label="Vocation du Guide" {lists} />
		</div>
		<div class="col">
			<h4>Sphères</h4>
			<SphereSlots items={g.spheres} {lists} {ongoto} />
			<button type="button" class="btn edit-only" onclick={() => g.spheres.push({ name: '', theme: '' })}>Ajouter une Sphère</button>
			<h4>Titres Légendaires</h4>
			{#each g.titresLegendaires as _, i (i)}
				<div class="slot">
					<input class="plain" type="text" bind:value={g.titresLegendaires[i]} placeholder="Titre à remplir" aria-label="Titre Légendaire {i + 1}" />
					<RemoveButton what="ce Titre" onremove={() => g.titresLegendaires.splice(i, 1)} />
				</div>
			{/each}
			<button type="button" class="btn edit-only" onclick={() => g.titresLegendaires.push('')}>Ajouter un Titre</button>
		</div>
	</div>
{/snippet}

{#snippet secte(s: Privileges['sectes'][0])}
	{const base = $derived(row('sectes', { category: 'Fondation', nom: str(s.fondation) }))}
	{#if base}<p class="rule">{base.description}</p>{/if}
	<div class="numbers">
		<div class="field">Lumière <Levels label="Lumière" value={s.lumiere} onpick={(n) => (s.lumiere = n)} /></div>
		<div class="field">Ombre <Levels label="Ombre" value={s.ombre} onpick={(n) => (s.ombre = n)} /></div>
	</div>
	<div class="two">
		<div class="col">
			<h4>Compétences</h4>
			{#each [0, 1, 2] as i (i)}
				<Choice label="Compétence {i + 1}" value={s.competences[i]} placeholder="— Compétence {i + 1} —" options={once(skills.map((x) => x.value), s.competences)} onpick={(v) => (s.competences[i] = v)} />
			{/each}
		</div>
		<div class="col">
			<h4>Types</h4>
			{#each s.types as t, i (i)}
				<div class="slot">
					<div class="pick"><Choice label="Type {i + 1}" value={t} placeholder="— Type —" options={once(SECTE_TYPES, s.types)} onpick={(v) => (s.types[i] = v)} /></div>
					{#if s.types.length > 1}<RemoveButton what={t || 'ce Type'} onremove={() => s.types.splice(i, 1)} />{/if}
				</div>
			{/each}
			<button type="button" class="btn edit-only" onclick={() => s.types.push('')}>Ajouter un Type</button>
		</div>
	</div>
{/snippet}

{#snippet secteCondition(s: Privileges['sectes'][0])}
	<div class="titled"><h4>Condition</h4><Go to="conditions" {ongoto}>La cocher dans Conditions</Go></div>
	<label class="field">Nom <input type="text" bind:value={s.condNom} placeholder="Nom de la Condition" /></label>
	<div class="grid">
		<label class="field">Description <textarea bind:value={s.condDesc} placeholder="Son effet"></textarea></label>
		<label class="field">Résolution <textarea bind:value={s.condResolution} placeholder="Comment elle se résout"></textarea></label>
	</div>
{/snippet}

{#snippet mutation(m: Privileges['mutations'][0])}
	{const info = $derived(row('mutations', { vocation: m.vocation }))}
	<div class="field half">Vocation liée <Choice label="Vocation liée" value={m.vocation} options={(lists.mutations ?? []).map((x) => ({ value: String(x.vocation) }))} onpick={(v) => (m.vocation = v)} /></div>
	{#if info}
		<div class="two">
			<div class="col good"><h4>Aubaine</h4><p class="rule">{info.aubaine}</p></div>
			<div class="col bad"><h4>Fléau</h4><p class="rule">{info.fleau}</p></div>
		</div>
	{/if}
	{#each { length: m.niveau }, i (i)}
		<label class="field">Avantage, niveau {i + 1} <input type="text" bind:value={m.avantages[i]} placeholder="Ce que tu gagnes à ce niveau" /></label>
	{/each}
{/snippet}

{#snippet royaume(r: Privileges['royaumes'][0])}
	{const don = $derived(row('dons', { sphere: r.donSphere, nom: r.donNom }))}
	{const talent = $derived(talentRow(r))}
	{const scale = $derived(d.echelles.find((e) => e.id === r.echelleId))}
	<div class="field half">Sphère de Royaume <Choice label="Sphère de Royaume" value={r.sphere} options={freeSpheres(lists)} placeholder="— Sphère —" onpick={(v) => (r.sphere = v)} /></div>
	<div class="two">
		<div class="col">
			<h4>Don de Royaume</h4>
			<Choice label="Sphère du Don" value={r.donSphere} options={freeSpheres(lists)} placeholder="— Sphère —" onpick={(v) => { r.donSphere = v; r.donNom = ''; }} />
			<Choice label="Don de Royaume" value={r.donNom} options={donsOf(r.donSphere)} disabled={!r.donSphere} placeholder={r.donSphere ? '— Don —' : 'Choisis d’abord une Sphère'} onpick={(v) => (r.donNom = v)} />
			{#if don}<Entry name={r.donNom} facts={[['Coût', don.cout], ['Durée', don.duree]]} texts={[['', don.description]]} />{/if}
		</div>
		<div class="col">
			<h4>Talent de Royaume</h4>
			<Choice label="Vocation ou Voie Surnaturelle" value={r.talentType ? `${r.talentType}::${r.talentGroupe}` : ''} options={groups} placeholder="— Vocation ou Voie —" onpick={(v) => pickGroup(r, v)} />
			<Choice label="Talent de Royaume" value={r.talentNom} options={talentsOfGroup(r)} disabled={!r.talentGroupe} placeholder={r.talentGroupe ? '— Talent —' : 'Choisis d’abord une Vocation ou une Voie'} onpick={(v) => (r.talentNom = v)} />
			{#if talent}<Entry codex={[r.talentType === 'voie' ? 'surnat' : 'talents', r.talentGroupe]} name={r.talentNom} facts={[['Coût', talent.cout]]} texts={[['', talent.description]]} />{/if}
		</div>
	</div>
	<div class="titled"><h4>Échelle</h4>{#if scale}<Go to="legende" {ongoto}>Voir dans Légende</Go>{/if}</div>
	{#if scale}
		<div class="scale">
			<label class="field">Type <input type="text" bind:value={scale.type} placeholder="Type d’Échelle" /></label>
			<label class="field">Niveau <input type="number" inputmode="numeric" value={scale.niveau} oninput={(e) => (scale.niveau = e.currentTarget.value === '' ? '' : count(e))} /></label>
			<button type="button" class="btn edit-only" onclick={() => (r.echelleId = null)}>Détacher</button>
		</div>
		<p class="hint edit-only">Détachée, l’Échelle reste dans l’onglet Légende.</p>
	{:else}
		<button type="button" class="btn edit-only" onclick={() => addScale(r)}>Ajouter une Échelle</button>
	{/if}
{/snippet}

{#each items as p, i (p)}
	{#snippet head()}
		<input class="plain name" type="text" bind:value={p.nom} placeholder="Nom {def.one === 'Guide' || def.one === 'Disciple' || def.one === 'Royaume' || def.one === 'Sanctuaire' ? 'du' : 'de la'} {def.one}" aria-label="Nom, {def.one} {i + 1}" />
		<RemoveButton what={p.nom || def.this} onremove={() => remove(p)} answers={() => removeAnswers(d, (e) => e.kind === 'privilege' && !!p.id && e.id === p.id, () => remove(p))} />
	{/snippet}
	<Bloc id="{kind}-{p.nom || i}" title={p.nom || def.fresh} {head} resume={summary(p)}>
		<div class="numbers">
			<div class="field">Niveau <Levels label="Niveau, {p.nom || def.one}" value={p.niveau} onpick={(n) => (p.niveau = n)} /></div>
			{#if def.link}
				{const link = $derived(def.link)}
				<div class="field link">
					Lien du Destin
					<div class="slot">
						<div class="pick"><Choice label="Lien du Destin" value={str(p[link.name])} options={LIENS_DESTIN.map((value) => ({ value }))} onpick={(v) => (p[link.name] = v)} /></div>
						<Levels label="Niveau du Lien du Destin" value={Number(p[link.level]) || 0} onpick={(n) => (p[link.level] = n)} />
					</div>
				</div>
			{/if}
		</div>
		{@render rows(def.before, p)}
		{#if kind === 'reliques'}
			{const relique = $derived(p as Privileges['reliques'][0])}
			<h4>Sphères</h4>
			<SphereSlots items={relique.spheres} {lists} {ongoto} />
			<button type="button" class="btn edit-only" onclick={() => relique.spheres.push('')}>Ajouter une Sphère</button>
		{:else if kind === 'creatures'}
			{@render creature(p)}
		{:else if kind === 'disciples'}
			{#each knownTags(p.etiquettes, lists) as t (t.nom)}<p class="rule"><b>{t.nom}</b> {t.description}</p>{/each}
		{:else if kind === 'guides'}
			{@render guide(p as Privileges['guides'][0])}
		{:else if kind === 'sectes'}
			{@render secte(p as Privileges['sectes'][0])}
		{:else if kind === 'sanctuaires'}
			{const lieu = $derived(p as Privileges['sanctuaires'][0])}
			<h4>Sphères</h4>
			<SphereSlots items={lieu.spheres} {lists} {ongoto} />
			<button type="button" class="btn edit-only" onclick={() => lieu.spheres.push({ name: '', theme: '' })}>Ajouter une Sphère</button>
		{:else if kind === 'mutations'}
			{@render mutation(p as Privileges['mutations'][0])}
		{:else if kind === 'royaumes'}
			{@render royaume(p as Privileges['royaumes'][0])}
		{/if}
		{@render rows(def.after, p)}
		{#if kind === 'sectes'}{@render secteCondition(p as Privileges['sectes'][0])}{/if}
	</Bloc>
{:else}
	<section class="card"><p class="hint">{def.fresh.startsWith('Nouvelle') ? 'Aucune' : 'Aucun'} {def.one} pour l’instant.</p></section>
{/each}
<div class="actions">
	<button type="button" class="btn edit-only" onclick={add}>Ajouter {def.fresh.startsWith('Nouvelle') ? 'une' : 'un'} {def.one}</button>
	<a class="btn" href="{codex}#{kind}" onclick={toFloat}>{def.title} dans le Codex</a>
</div>

<style>
	.name {
		flex: 1 1 200px;
		font: 400 1.25rem var(--disp);
		color: var(--acc2);
	}
	h4 {
		margin: 6px 0 0;
		font: 400 1.125rem var(--disp);
		color: var(--acc2);
	}
	.numbers,
	.scale {
		display: flex;
		flex-wrap: wrap;
		align-items: flex-end;
		gap: 12px 36px;
	}
	.link {
		flex: 1 1 280px;
		max-width: 560px;
	}
	.slot {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 16px;
	}
	.pick,
	.slot .plain {
		flex: 1 1 200px;
		width: auto;
		min-width: 0;
	}
	.numbers input[type='number'] {
		width: 96px;
	}
	.health {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.attack {
		display: grid;
		grid-template-columns: 96px minmax(0, 1fr);
		gap: 12px;
	}
	.attack input {
		width: 100%;
		min-width: 0;
	}
	.half {
		max-width: 480px;
	}
	.two {
		--rule: color-mix(in srgb, var(--acc) 62%, var(--bg));
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}
	.col:first-child {
		padding-right: 24px;
	}
	.col + .col {
		padding-left: 24px;
		border-left: 1px solid var(--rule);
	}
	.titled {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: 0 20px;
	}
	.rule {
		margin: 0;
		max-width: 75ch;
		line-height: 1.55;
		text-align: justify;
		hyphens: auto;
		color: var(--text2);
	}
	@media (max-width: 760px) {
		.rule {
			text-align: left;
			hyphens: manual;
		}
	}
	.rule b {
		margin-right: 6px;
		font-weight: 500;
		color: var(--acc2);
	}
	.good h4 {
		color: var(--good);
	}
	.bad h4 {
		color: var(--bad);
	}
	.scale .field:first-child {
		flex: 1 1 200px;
	}
	.scale input[type='number'] {
		width: 110px;
	}
	.btn {
		align-self: flex-start;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: 12px;
	}
	.scale .btn {
		align-self: flex-end;
	}
	@media (max-width: 760px) {
		.two {
			grid-template-columns: minmax(0, 1fr);
			gap: 20px;
		}
		.col:first-child {
			padding-right: 0;
		}
		.col + .col {
			padding: 16px 0 0;
			border-left: 0;
			border-top: 1px solid var(--rule);
		}
	}
</style>
