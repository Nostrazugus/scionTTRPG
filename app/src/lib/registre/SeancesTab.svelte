<script lang="ts">
	import { resolve } from '$app/paths';
	import ArticleText from '#lib/journal/ArticleText.svelte';
	import Stepper from '#lib/fiche/Stepper.svelte';
	import { listSends, sendTo, watchSends, type Send } from '#lib/supabase/sends.ts';
	import Chooser from './Chooser.svelte';
	import EditHead from './EditHead.svelte';
	import Links from './Links.svelte';
	import Listing from './Listing.svelte';
	import MjNotes from './MjNotes.svelte';
	import Rich from './Rich.svelte';
	import Split from './Split.svelte';
	import Tags from './Tags.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { dateText, isComing, num, titleOf, XP, xpFor, xpGroup, type XpSolo } from './registre.ts';

	let { c, id, editing, onedit, journalHref }: { c: Campaign; id: string; editing: boolean; onedit: (on: boolean) => void; journalHref: string } = $props();
	const codexHref = $derived(`${resolve('/codex')}?table=${c.table.id}`);
	const s = $derived(c.get('seances', id));
	const items = $derived(c.sessions.map((x) => c.item(x.id)!));
	const scenes = $derived((s?.scenes ?? []).flatMap((x) => c.get('scenes', x) ?? []));
	const quests = $derived((s?.quetes ?? []).flatMap((x) => c.item(x) ?? []));
	const notes = $derived(c.v2.rapides.filter((n) => n.seance === id).toSorted((a, b) => a.at.localeCompare(b.at)));
	const articles = $derived(s && num(s.numero) ? c.articles.filter((a) => a.session_number === num(s.numero)) : []);
	const clock = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
	const sceneSub = (x: (typeof scenes)[number]) => [c.item(x.lieu)?.title, ...x.qui.map((w) => c.item(w)?.title)].filter(Boolean).join(' · ');

	function shift(i: number, by: -1 | 1) {
		const list = [...s!.scenes!];
		[list[i], list[i + by]] = [list[i + by], list[i]];
		s!.scenes = list;
	}
	function reuse() {
		s!.resume = [s!.resume.trim(), ...notes.map((n) => n.texte)].filter(Boolean).join('\n');
	}
	const mark = (pj: string, patch: XpSolo) => (s!.xp.solo[pj] = { ...s!.xp.solo[pj], ...patch });
	const present = $derived(s ? c.pjs.filter((p) => s.xp.solo[p.id]?.p) : []);
	/** Les PJ actifs, et ceux qui étaient là même s'ils ne jouent plus. */
	const party = $derived(c.pjs.filter((p) => c.active.includes(p) || present.includes(p)));

	/* Envoi de l'XP. Ce qui est déjà parti pour cette séance n'est pas renvoyé. */
	let sends = $state.raw<Send[]>([]);
	let known = $state(false);
	const load = () => listSends({ table: c.table.id }).then((r) => { sends = r; known = true; }, () => (known = false));
	$effect(() => watchSends({ table: c.table.id }, () => void load()));
	const sent = (pj: string) => sends.reduce((n, x) => (x.character === pj && x.content.kind === 'xp' && x.content.seance === id ? n + x.content.amount : n), 0);
	const due = $derived(s ? present.map((p) => ({ pj: p, amount: Math.floor(xpFor(s, p.id) - sent(p.id)) })).filter((x) => x.amount > 0) : []);
	let sending = $state(false);
	let failed = $state('');
	async function send() {
		sending = true;
		failed = '';
		try {
			await load();
			if (!known) throw new Error('la liste des envois n’a pas pu être relue');
			const label = titleOf('seances', s!).slice(0, 110);
			await sendTo(c.table.id, due.map(({ pj, amount }) => ({ character: pj.id, content: { kind: 'xp', amount: Math.min(999, amount), label: sent(pj.id) ? `${label} (suite)` : label, seance: id } })));
			await load();
		} catch (e) {
			failed = `XP non envoyée : ${(e as Error).message}.`;
		}
		sending = false;
	}
</script>

{#snippet amount(label: string, key: 'moitie' | 'pleine' | 'jalons' | 'autre', min = 0)}
	<Stepper {label} value={num(s!.xp.groupe[key])} {min} max={50} onpick={(n) => (s!.xp.groupe[key] = n)} />
{/snippet}

<Split open={!!s} back="Les séances" onback={() => c.go('seances')}>
	{#snippet list()}
		<Listing
			title="Séances" {items} selected={id} action={!c.archived && 'Nouvelle'} empty="Aucune séance.{c.archived ? '' : ' Crée la première.'}" onaction={() => c.addSession()} onopen={(x) => c.go('seances', x)}
			modes={[{ label: 'Toutes' }, { label: 'À venir', keep: (i) => isComing(c.get('seances', i.id)!) }]}
		/>
	{/snippet}
	{#if s}
		{#key s.id}
			<section class="card">
				{#if editing}
					<EditHead title="Séance" what="la séance" warn="Ses scènes restent dans l’onglet Scènes." onremove={() => c.remove('seances', s.id)} ondone={() => onedit(false)} />
					<div class="small"><Txt label="Numéro" bind:value={s.numero} num /><Txt label="Date" bind:value={s.date} type="date" /></div>
					<Txt label="Titre" bind:value={s.titre} />
					<Tags e={s} />
				{:else}
					<div class="head">
						<h2 class="title">{titleOf('seances', s)}</h2>
						<div class="row">
							{#if !c.archived}<button type="button" class="btn primary" onclick={() => onedit(true)}>Modifier</button>{/if}
							<button type="button" class="btn" onclick={() => { c.v2.seance = s.id; c.v2.scene = ''; c.go('direct'); }}>Ouvrir En direct</button>
						</div>
					</div>
					<p class="sub">{s.date ? dateText(s.date) : 'Sans date'}{isComing(s) ? ' · à venir' : ''}</p>
				{/if}
				<div class="stack">
					<h3>Quêtes visées</h3>
					<div class="row">
						{#each quests as q (q.id)}<span class="chip"><button type="button" class="go" onclick={() => c.go('quetes', q.id)}>{q.title}</button>{#if !c.archived} <button type="button" class="off" aria-label="Retirer {q.title}" onclick={() => (s.quetes = s.quetes!.filter((x) => x !== q.id))}>✕</button>{/if}</span>{/each}
					</div>
					{#if !c.archived}<Chooser {c} kinds={['quetes']} label="Ajouter une quête" without={s.quetes ?? []} onpick={(x) => x && (s.quetes = [...(s.quetes ?? []), x])} />{/if}
				</div>
				<fieldset disabled={c.archived}>
					<legend>Présents</legend>
					<div class="row wide">
						{#each party as p (p.id)}<label class="check"><input type="checkbox" checked={!!s.xp.solo[p.id]?.p} onchange={(e) => mark(p.id, { p: e.currentTarget.checked })} /> {p.name}</label>
						{:else}<p class="sub">Aucun personnage à cette table.</p>{/each}
					</div>
				</fieldset>
			</section>

			<section class="card">
				<div class="head"><h2>Scènes prévues</h2>{#if !c.archived}<button type="button" class="btn quiet" onclick={() => { const made = c.add('scenes'); s.scenes = [...(s.scenes ?? []), made]; }}>Nouvelle scène</button>{/if}</div>
				{#if scenes.length}
					<ol class="lines">
						{#each scenes as x, i (x.id)}
							<li>
								<div class="stack"><span>{i + 1}. <button type="button" class="go" onclick={() => c.go('scenes', x.id)}>{x.titre || 'Sans nom'}</button></span>{#if sceneSub(x)}<span class="sub">{sceneSub(x)}</span>{/if}</div>
								<span class="row">
									<span class={['chip', { good: x.faite }]}>{x.faite ? 'Déroulée' : 'À venir'}</span>
									{#if !c.archived}
									<button type="button" class="btn quiet" disabled={i === 0} aria-label="Monter {x.titre}" onclick={() => shift(i, -1)}>↑</button>
									<button type="button" class="btn quiet" disabled={i === scenes.length - 1} aria-label="Descendre {x.titre}" onclick={() => shift(i, 1)}>↓</button>
									<button type="button" class="btn quiet" aria-label="Retirer {x.titre} de la séance" onclick={() => (s.scenes = s.scenes!.filter((y) => y !== x.id))}>Retirer</button>
									{/if}
								</span>
							</li>
						{/each}
					</ol>
				{/if}
				{#if !c.archived}<Chooser {c} kinds={['scenes']} label="Ajouter une scène déjà écrite" without={s.scenes ?? []} onpick={(x) => x && (s.scenes = [...(s.scenes ?? []), x])} />{/if}
			</section>

			<section class="card">
				<h2>Résumé</h2>
				{#if c.archived}<Rich {c} text={s.resume || 'Pas de résumé.'} />{:else}<Txt label="Ce qui s’est passé" bind:value={s.resume} area ph="À écrire après la partie" />{/if}
				<div class="two">
					<div class="stack">
						<h3>Notes prises en séance</h3>
						{#each notes as n (n.id)}<p class="sub">{clock(n.at)} · {n.texte}</p>{:else}<p class="sub">Aucune. Elles se prennent dans « En direct ».</p>{/each}
						{#if notes.length && !c.archived}<button type="button" class="btn quiet" onclick={reuse}>Reprendre dans le résumé</button>{/if}
					</div>
					<div class="stack">
						<h3>Articles du Journal</h3>
						{#each articles as a (a.id)}<details><summary>{a.title || 'Sans titre'}<span class="sub">{a.signed_as || c.nameOf(a.author_id)}</span></summary><ArticleText text={a.body ?? ''} codex={codexHref} /></details>
						{:else}<p class="sub">Aucun article pour cette séance.</p>{/each}
						<a class="btn quiet" href={journalHref} target="_blank" rel="noopener">Ouvrir le Journal</a>
					</div>
				</div>
			</section>

			<section class="card">
				<div class="head"><h2>XP de la séance</h2><span class="sub">Barème Hero (p. 189)</span></div>
				<fieldset class="two" disabled={c.archived}>
					<div class="stack">
						<label class="check"><input type="checkbox" bind:checked={s.xp.groupe.tousCT} /> Tous les Actes à court terme : {XP.tousCT}</label>
						<label class="check"><input type="checkbox" bind:checked={s.xp.groupe.histoire} /> Histoire de groupe terminée : {XP.histoire}</label>
					</div>
					<div class="stack">
						{@render amount('Jalons atteints', 'jalons')}
						{@render amount('Réserve de Momentum pleine', 'pleine')}
						{@render amount('Moitié du Momentum dépensée en une scène', 'moitie')}
						{@render amount('Autre, pour tout le groupe', 'autre', -50)}
					</div>
				</fieldset>
				{#if present.length}
					<fieldset class="scroll" disabled={c.archived}>
						<table>
							<thead><tr><th>Personnage</th><th>Acte court</th><th>Acte long</th><th>Groupe</th><th>Autre</th><th>Total</th></tr></thead>
							<tbody>
								{#each present as p (p.id)}
									{const x = $derived(s.xp.solo[p.id])}
									<tr>
										<th scope="row">{p.name}{#if sent(p.id)}<span class="sub">déjà envoyée : {sent(p.id)}</span>{/if}</th>
										<td><label class="hit"><input type="checkbox" checked={!!x.ct} aria-label="{p.name} : Acte à court terme" onchange={(e) => mark(p.id, { ct: e.currentTarget.checked })} /></label></td>
										<td><label class="hit"><input type="checkbox" checked={!!x.lt} aria-label="{p.name} : Acte à long terme" onchange={(e) => mark(p.id, { lt: e.currentTarget.checked })} /></label></td>
										<td class="sub">{xpGroup(s)}</td>
										<td><input class="plain" type="number" value={num(x.autre) || ''} placeholder="0" aria-label="{p.name} : autre XP" oninput={(e) => mark(p.id, { autre: num(e.currentTarget.value) })} /></td>
										<td class="total">{xpFor(s, p.id)}</td>
									</tr>
								{/each}
							</tbody>
						</table>
					</fieldset>
					<p class="sub">Présence : {XP.presence}. Acte à court terme : {XP.ct}. Acte à long terme : {XP.lt}.</p>
					{#if !c.archived}
					<div class="row">
						<button type="button" class="btn primary" disabled={!known || sending || !due.length} onclick={send}>{sending ? 'Envoi…' : 'Envoyer l’XP sur les fiches'}</button>
						<span class="sub">{known && !due.length ? 'Rien à envoyer : chacun a déjà reçu son compte.' : due.map((x) => `${x.pj.name} +${x.amount}`).join(' · ')}</span>
					</div>
					{#if failed}<p role="alert">{failed}</p>{/if}
					<p class="sub">Chaque joueur reçoit une alerte sur sa fiche et choisit de l’ajouter. Un envoi s’annule dans « Envoyer », tant que le joueur ne l’a pas vu.</p>
					{/if}
				{:else if !c.archived}<p class="sub">Coche d’abord les présents.</p>{/if}
			</section>
			{#if !editing}<div class="two"><Links {c} id={s.id} /><MjNotes {c} e={s} onwrite={(patch) => Object.assign(s, patch)} /></div>{/if}
		{/key}
	{:else if items.length}
		<p class="info">Choisis une séance dans la liste.</p>
	{/if}
</Split>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	legend {
		padding: 0;
		font-size: 0.9375rem;
		font-weight: 600;
		color: var(--text2);
	}
	.wide {
		column-gap: 28px;
	}
	.off {
		min-width: 28px;
		min-height: 28px;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		cursor: pointer;
	}
	.stack > .btn {
		align-self: flex-start;
	}
	.scroll {
		overflow-x: auto;
	}
	table {
		width: 100%;
		min-width: 520px;
		border-collapse: collapse;
		font-size: 0.9375rem;
	}
	th,
	td {
		padding: 10px 12px 10px 0;
		text-align: left;
		font-weight: 400;
	}
	thead th {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	tbody tr {
		border-top: 1px solid var(--line);
	}
	th .sub {
		display: block;
		font-size: 0.8125rem;
	}
	td .plain {
		width: 80px;
	}
	/* Autour de la case, assez de place pour le doigt. */
	.hit {
		display: grid;
		place-items: center;
		width: 48px;
		height: 48px;
		margin: -10px 0 -10px -13px;
		cursor: pointer;
	}
	.total {
		font: 400 1.5rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
</style>
