<script lang="ts">
	import { untrack } from 'svelte';
	import CodexPick from '#lib/fiche/CodexPick.svelte';
	import { codexOption } from '#lib/fiche/powers.ts';
	import { levels } from '#lib/fiche/types.ts';
	import { ARCHETYPES } from './archetypes.ts';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { keepDraft, workshop } from './draft.svelte.ts';
	import {
		addPick, adjustments, applied, archOf, booksOf, build, defaultName, drawTalent, LIVRES, meets, modText, newDraft, noEclats, PATRONS, patronOf, precision, prereq, removePick, roll, rowOf, setArchetype, talentPool,
		type Deck
	} from './generateur.ts';
	import { num } from './registre.ts';
	import { encounterFor, RENCONTRE_GENERAL } from './rencontres.ts';

	let { c }: { c: Campaign } = $props();
	const g = $derived(workshop.g);
	const lists = $derived(c.lists);
	const ready = $derived(!!lists.qualites?.length);
	const a = $derived(archOf(g));
	const patron = $derived(patronOf(lists, g.patron));
	const mods = $derived(ready ? adjustments(lists, g) : []);
	const made = $derived(build(lists, g));
	const books = $derived(booksOf(g));
	const cats = $derived([...new Set([...(lists.qualites ?? []), ...(lists.eclats ?? [])].map((r) => String(r.category ?? '')).filter(Boolean))].sort((x, y) => x.localeCompare(y, 'fr')));
	$effect(() => keepDraft());
	// Première visite : un adversaire est déjà proposé.
	$effect(() => {
		if (!ready || !workshop.fresh) return;
		workshop.fresh = false;
		untrack(() => setArchetype(lists, g, g.arch));
	});

	const DECKS: { deck: Deck; title: string; one: string; list: 'qualites' | 'eclats' }[] = [
		{ deck: 'q', title: 'Qualités', one: 'En choisir une', list: 'qualites' },
		{ deck: 'e', title: 'Éclats', one: 'En choisir un', list: 'eclats' }
	];
	const FIGURES = [['antPrim', 'Primaire'], ['antSec', 'Secondaire'], ['antDes', 'Désespoir'], ['antSante', 'Santé'], ['antDef', 'Défense'], ['antInit', 'Initiative']] as const;
	const text = (v: unknown) => (typeof v === 'string' && v !== '—' ? v : '');
	const patronOptions = $derived((Object.keys(PATRONS) as (keyof typeof PATRONS)[]).flatMap((k) => (lists[PATRONS[k]] ?? []).map((r) => ({
		value: `${k}:${r.nom}`,
		label: String(r.nom),
		facts: [{ titan: 'Titan', divinite: 'Divinité', dragon: 'Dragon' }[k], text(r.pantheon) || text(r.envolee)].filter(Boolean).join(' · '),
		text: [(r.vocations as string[] | undefined)?.length && `Vocations : ${(r.vocations as string[]).join(', ')}`].filter(Boolean).join('')
	}))));
	function setPatron(v: string) {
		g.patron = v;
		// Un Talent d'une Vocation que le nouveau patron n'a pas ne tient plus.
		if (g.talent && !talentPool(lists, g).some((t) => t.nom === g.talent)) drawTalent(lists, g);
	}
	function toggleBook(b: string) {
		g.livres = books.includes(b) ? books.filter((x) => x !== b) : LIVRES.filter((x) => x === b || books.includes(x));
	}

	function save(fight = false) {
		const id = c.add('pnj', $state.snapshot(made) as typeof made, false);
		if (fight) c.enter([c.get('pnj', id)!]);
	}

	/* ---------- Rencontre ---------- */
	const legends = $derived(c.active.map((p) => levels(p.sheet).find((l) => l.id === 'legende')?.value ?? 0));
	/** Légende essayée à la main, sinon la plus haute du groupe. */
	let tried = $state('');
	const legend = $derived(tried.trim() ? num(tried) : Math.max(0, ...legends));
	const advice = $derived(encounterFor(legend));
</script>

{#if !ready}
	<p class="info" aria-busy="true">Lecture des Qualités et des Éclats du Codex…</p>
{:else}
	<div class="gen">
		<div class="col">
			<section class="card">
				<div class="head"><h2>Archétype</h2><button type="button" class="btn quiet" onclick={() => { workshop.g = newDraft(); setArchetype(lists, workshop.g, workshop.g.arch); }}>Repartir de zéro</button></div>
				<label class="field">Livre et archétype
					<select value={a.nom} onchange={(e) => setArchetype(lists, g, e.currentTarget.value)}>
						{#each LIVRES as b (b)}<optgroup label={b}>{#each ARCHETYPES.filter((x) => x.livre === b) as x (x.nom)}<option value={x.nom}>{x.nom}</option>{/each}</optgroup>{/each}
					</select>
				</label>
				<p class="sub">{[a.ref, a.extras].filter(Boolean).join(' · ')}</p>
				<div class="row">
					<button type="button" class="btn primary" onclick={() => roll(lists, g)}>Tout relancer</button>
					<button type="button" class="btn" onclick={() => roll(lists, g, ['q'])}>Relancer les Qualités</button>
					{#if !noEclats(a)}<button type="button" class="btn" onclick={() => roll(lists, g, ['e'])}>Relancer les Éclats</button>{/if}
				</div>
				<details>
					<summary>Réglages du tirage</summary>
					<div class="stack settings">
						<div class="small">
							<Txt label="Qualités à tirer" bind:value={g.nq} num />
							{#if !noEclats(a)}<Txt label="Éclats à tirer" bind:value={g.ne} num />{/if}
							<label class="field">Catégorie
								<select bind:value={g.cat}><option value="">Toutes</option>{#each cats as x (x)}<option value={x}>{x}</option>{/each}</select>
							</label>
						</div>
						<div class="row" role="group" aria-label="Livres où tirer">{#each LIVRES as b (b)}<button type="button" class={['btn', books.includes(b) ? 'on' : 'quiet']} aria-pressed={books.includes(b)} onclick={() => toggleBook(b)}>{b}</button>{/each}</div>
						<label class="check"><input type="checkbox" bind:checked={g.prereq} /> Respecter les prérequis d’archétype</label>
					</div>
				</details>
			</section>
			{#each DECKS as { deck, title, one, list } (deck)}
				<section class="card">
					<h2>{title}</h2>
					{#if deck === 'e' && noEclats(a)}<p class="sub">Un {a.nom} n’a pas d’Éclats ({a.ref}).</p>{:else}
						<ul class="lines">
							{#each g[deck] as p, i (p.nom)}
								{const row = $derived(rowOf(lists, deck, p.nom))}
								{const need = $derived(prereq(deck, row))}
								{const what = $derived(precision(row))}
								<li>
									<details class="power">
										<summary><span>{p.nom}</span></summary>
										<p class="sub">{[[text(row?.ref)], ...(deck === 'e' ? [['Coût', text(row?.cout)], ['Action', text(row?.action)], ['Recharge', text(row?.recharge)]] : []), ['Prérequis', need]].filter((x) => x.at(-1)).map((x) => x.join(' : ')).join(' · ')}</p>
										<p class="sub prose">{text(row?.description)}</p>
									</details>
									<div class="row">
										{#if p.auto}<span class="chip gold">{p.auto === 'arch' ? 'Archétype' : 'Requise'}</span>{/if}
										{#if meets(need, a) === false}<span class="chip secret" title={need}>Prérequis non rempli</span>{/if}
										{#if p.auto !== 'dep'}
											<button type="button" class={['btn', p.lock ? 'on' : 'quiet']} aria-pressed={p.lock} aria-label="Garder {p.nom} au prochain tirage" onclick={() => (p.lock = !p.lock)}>{p.lock ? 'Gardé ✓' : 'Garder'}</button>
											<button type="button" class="btn quiet" aria-label="Retirer {p.nom}" onclick={() => removePick(lists, g, deck, i)}>✕</button>
										{/if}
									</div>
									{#if what}<div class="prec"><Txt label={what} bind:value={p.prec} ph="À préciser" hints={what === 'Sphère' ? (lists.spheres ?? []).map((s) => String(s.nom)) : undefined} /></div>{/if}
								</li>
							{:else}<li class="sub">Rien pour l’instant.</li>{/each}
						</ul>
						<CodexPick value="" label={title} placeholder={one} options={(lists[list] ?? []).map((r) => codexOption(r, { disabled: g[deck].some((p) => p.nom === r.nom) }))} onpick={(v) => v && addPick(lists, g, deck, v)} />
					{/if}
				</section>
			{/each}
			<section class="card">
				<h2>Titan, patron et Talent</h2>
				<p class="sub">Le patron donne son nom, son Panthéon et ses Sphères à l’adversaire. Un Talent d’une de ses Vocations peut lui servir de Qualité ; c’est la règle pour un Serviteur Titanesque.</p>
				<CodexPick value={g.patron} label="Titan, Divinité ou Dragon" placeholder="Choisir un patron" options={patronOptions} onpick={setPatron} />
				{#if patron}<p class="sub">{[patron.vocations.length && `Vocations : ${patron.vocations.join(', ')}`, patron.spheres.length && `Sphères : ${patron.spheres.join(', ')}`].filter(Boolean).join(' · ')}</p>{/if}
				<div class="talent">
					<CodexPick value={g.talent} label="Talent" placeholder="Aucun Talent" options={talentPool(lists, g).map((t) => codexOption(t.row, { facts: t.vocation }))} onpick={(v) => (g.talent = v)} />
					<button type="button" class="btn" onclick={() => drawTalent(lists, g)}>Tirer un Talent</button>
				</div>
			</section>
		</div>
		<div class="col">
			<section class="card">
				<div class="head"><h2>Aperçu</h2><span class="chip">{a.nom}</span></div>
				<div class="name"><Txt label="Nom" bind:value={g.nom} ph={defaultName(lists, g)} /><Txt label="Exemplaires" bind:value={g.nombre} num /></div>
				<div class="figures">{#each FIGURES as [key, label] (key)}<div class="stat">{label} <b>{made[key]}</b></div>{/each}</div>
				{#if mods.length}
					<h3>Ajustements trouvés dans les Qualités</h3>
					{#each mods as x (x.key)}
						<label class="check"><input type="checkbox" checked={applied(g, x)} onchange={(e) => (g.adj[x.key] = e.currentTarget.checked)} /><span>{x.from} : {modText(x)}<span class="sub why">{x.sometimes ? 'Seulement dans certains cas. ' : ''}{x.text}</span></span></label>
					{/each}
				{/if}
				<details>
					<summary>Motivation et réserves</summary>
					<div class="stack settings">
						<Txt label="Ce qu’il veut, en une phrase" bind:value={g.drive} ph="Rapporter le talisman à son maître" />
						<Txt label="Réserve primaire ({a.prim}), pour quoi ?" bind:value={g.primUse} ph="Combat, traque" />
						<Txt label="Réserve secondaire ({a.sec}), pour quoi ?" bind:value={g.secUse} ph="Discrétion, intimidation" />
					</div>
				</details>
				<div class="row">
					{#if !c.archived}
					<button type="button" class="btn primary" onclick={() => save()}>Enregistrer comme PNJ</button>
					<button type="button" class="btn" onclick={() => save(true)}>Enregistrer et mettre en initiative</button>
					{/if}
				</div>
			</section>
			<section class="card">
				<h2>Quel combat pour ton groupe ?</h2>
				<p class="sub">{c.active.length ? `${c.active.length} PJ, Légende ${Math.min(...legends) === Math.max(...legends) ? legends[0] : `${Math.min(...legends)} à ${Math.max(...legends)}`}` : 'Aucune fiche de PJ sur cette table'}</p>
				<Txt label="Légende à prendre en compte" bind:value={tried} ph={String(Math.max(0, ...legends))} num />
				<h3>{advice.titre} · {advice.ref}</h3>
				<ul class="advice">{#each advice.lignes as l (l)}<li>{l}</li>{/each}</ul>
				<p class="sub">{RENCONTRE_GENERAL}</p>
			</section>
		</div>
	</div>
{/if}

<style>
	.gen {
		display: grid;
		grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
		align-items: start;
		gap: 20px;
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	.settings {
		gap: 14px;
		padding-top: 8px;
	}
	.power {
		flex: 1 1 200px;
		min-width: 0;
	}
	.prec {
		flex-basis: 100%;
	}
	.talent {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
	}
	.talent > :global(.opener) {
		flex: 1 1 200px;
		width: auto;
	}
	.name {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 104px;
		gap: 12px;
	}
	.figures {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 10px;
	}
	.why {
		display: block;
	}
	.advice {
		margin: 0;
		padding-left: 20px;
		display: flex;
		flex-direction: column;
		gap: 8px;
		line-height: 1.5;
	}
	@media (max-width: 900px) {
		.gen {
			grid-template-columns: minmax(0, 1fr);
		}
	}
</style>
