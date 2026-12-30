<script lang="ts">
	import StateChoice from '#lib/initiative/StateChoice.svelte';
	import StateWord from '#lib/initiative/StateWord.svelte';
	import { back, next, position, taker } from '#lib/initiative/initiative.ts';
	import { tray } from '#lib/fiche/dice.svelte.ts';
	import RemoveButton from '#lib/fiche/RemoveButton.svelte';
	import RollLog from '#lib/fiche/RollLog.svelte';
	import type { RollFeed } from '#lib/fiche/rolls.svelte.ts';
	import Picture from '#lib/ui/Picture.svelte';
	import Health from './Health.svelte';
	import Pools from './Pools.svelte';
	import Rich from './Rich.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { conditions, levelText, wounds } from './pj.ts';
	import { newId, titleOf } from './registre.ts';
	import { defenseOf } from './vie.ts';

	/** L'écran de la partie : combat, scène, groupe et notes. */
	let { c, feed, sheetHref }: { c: Campaign; feed: RollFeed | null; sheetHref: (id: string) => string } = $props();
	let help = $state(false);
	const session = $derived(c.session);
	const scenes = $derived((session?.scenes ?? []).flatMap((x) => c.get('scenes', x) ?? []));
	const scene = $derived(c.get('scenes', c.v2.scene));
	const others = $derived(scenes.filter((x) => x.id !== scene?.id));
	const track = $derived(c.initiative.track);
	const notes = $derived(c.v2.rapides.filter((n) => !n.seance || n.seance === session?.id).toSorted((a, b) => b.at.localeCompare(a.at)));
	const clock = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
	let note = $state('');
	function write(e: SubmitEvent) {
		e.preventDefault();
		if (!note.trim()) return;
		c.v2.rapides.push({ id: newId('note'), at: new Date().toISOString(), texte: note.trim(), seance: session?.id ?? '' });
		note = '';
	}
	/** Une note sans séance rejoint celle qui vient d'être choisie. */
	function choose(id: string) {
		for (const n of c.v2.rapides) if (!n.seance) n.seance = id;
		c.v2.seance = id;
		c.v2.scene = '';
	}
</script>

<div class="live">
	<div class="col">
		<section class="card">
			{#if track}
				<div class="head">
					<h2>Combat · Round {track.round}</h2>
					{#if !c.archived}<div class="row">
						<button type="button" class="btn quiet" disabled={position(track) === 0} onclick={() => c.setTrack(back(track))}>Revenir</button>
						<button type="button" class="btn primary" onclick={() => c.setTrack(next(track))}>{position(track) === track.slots.length - 1 ? `Round ${track.round + 1}` : 'Suivant'}</button>
					</div>{/if}
				</div>
				<ol class="fight">
					{#each track.slots as s (s.id)}
						{const who = $derived(taker(track, s))}
						{const npc = $derived(c.get('pnj', who.id))}
						{const def = $derived(npc ? defenseOf(npc) : c.pjs.find((p) => p.id === who.id)?.sheet.defense)}
						<li class={[s.side, { on: s.id === track.current }]} aria-current={s.id === track.current || undefined}>
							<b class="score">{s.score}</b>
							{#if c.pictured}<Picture path={c.portrait(who.id)} name={who.name} size={48} />{/if}
							<div class="stack">
								{#if npc}<button type="button" class="go" onclick={() => c.go('pnj', npc.id)}>{who.name}</button>{:else}<span>{who.name}</span>{/if}
								<span class="sub">{[s.side === 'pj' ? 'Joueur' : 'PNJ', npc?.antArch, def && `Défense ${def}`].filter(Boolean).join(' · ')}{#if who.state}{' · '}<StateWord state={who.state} />{/if}</span>
								{#if npc && !npc.vie?.on}<Health p={npc} locked={c.archived} />{/if}
							</div>
							{#if npc}<div class="row pools"><Pools {c} p={npc} small /></div>{/if}
							{#if s.id === track.current}<span class="chip gold">En cours</span>{/if}
							{#if npc?.vie?.on}<div class="bar"><Health p={npc} locked={c.archived} /></div>{/if}
							{#if npc && !c.archived}<div class="tell"><StateChoice {track} states={c.states} {who} onchange={(t) => c.setTrack(t)} /></div>{/if}
						</li>
					{/each}
				</ol>
				{#if !c.archived}
					<p class="sub">Tension dépensée dans ce combat : {c.v2.depensee}. <button type="button" class="ask" aria-label="Comment marquer une blessure" aria-expanded={help} onclick={() => (help = !help)}>?</button></p>
					<div class="row">
						<button type="button" class="btn quiet" onclick={() => c.openInitiative()}>Modifier la piste ou finir le combat</button>
						<StateChoice {track} states={c.states} onchange={(t) => c.setTrack(t)} />
					</div>
					{#if help}<p class="sub">Clique sur une case pour marquer une blessure : toi seul vois les cases des adversaires. Avec « Montrer son état aux joueurs », ils lisent un seul mot dans l’initiative : Indemne, Blessé, Mal en point ou Hors combat. « + » et « − » changent son nombre de cases. En barre détaillée, le bleu est l’Armure Dure, puis les blessures vont de la plus légère à la plus grave. Touche une réserve pour la lancer aux dés.</p>{/if}
				{/if}
			{:else}
				<div class="head"><h2>Combat</h2>{#if !c.archived}<button type="button" class="btn" onclick={() => c.openInitiative()}>Préparer un combat</button>{/if}</div>
				<p class="sub">Pas de combat en cours. Depuis une scène, « Lancer le combat avec eux » prépare ses PNJ d’un coup.</p>
			{/if}
		</section>

		{#if scene}
			<section class="card">
				<div class="head">
					<h2>Scène en cours</h2>
					{#if !c.archived}<div class="row">
						<button type="button" class="btn quiet" onclick={() => c.copy('scenes', scene.id)}>Séparer la scène</button>
						<button type="button" class="btn" onclick={() => (scene.faite = !scene.faite)}>{scene.faite ? 'Déroulée ✓' : 'Marquer déroulée'}</button>
					</div>{/if}
				</div>
				<button type="button" class="go name" onclick={() => c.go('scenes', scene.id)}>{scene.titre || 'Sans nom'}</button>
				<Rich {c} text={scene.description} />
				<div class="row">
					{#each [scene.lieu, ...scene.qui, ...scene.quetes].flatMap((x) => c.item(x) ?? []) as i (i.id)}<button type="button" class="chip" onclick={() => c.go(i.kind, i.id)}>{i.title}</button>{/each}
				</div>
				{#each scene.defis as d (d)}
					<div class="stack">
						<h3>Défi : {d.titre || d.type}</h3>
						<p class="sub">{[d.type, d.difficulte && `Difficulté ${d.difficulte}`, d.structure, d.complication && `Complication ${d.complication}`].filter(Boolean).join(' · ')}</p>
						{#if d.description}<p class="sub prose">{d.description}</p>{/if}
					</div>
				{/each}
				{#if !c.archived && scene.qui.some((x) => c.get('pnj', x))}<button type="button" class="btn start" onclick={() => c.enter(scene.qui.flatMap((x) => c.get('pnj', x) ?? []))}>Lancer le combat avec eux</button>{/if}
			</section>
		{/if}

		<section class="card">
			<div class="head">
				<h2>{scene ? 'Autres scènes de la séance' : 'Scènes de la séance'}</h2>
				{#if session}<button type="button" class="btn quiet" onclick={() => c.go('seances', session.id)}>Ouvrir la séance</button>{/if}
			</div>
			{#if c.sessions.length}
				<label class="field">Séance jouée
					<select value={session?.id} onchange={(e) => choose(e.currentTarget.value)}>{#each c.sessions as s (s.id)}<option value={s.id}>{titleOf('seances', s)}</option>{/each}</select>
				</label>
				{#if others.length}
					<ul class="lines">
						{#each others as x (x.id)}
							<li>
								<div class="stack"><button type="button" class="go" onclick={() => c.go('scenes', x.id)}>{x.titre || 'Sans nom'}</button><span class="sub">{[x.faite ? 'Déroulée' : 'À venir', c.item(x.lieu)?.title].filter(Boolean).join(' · ')}</span></div>
								{#if !c.archived}<button type="button" class="btn quiet" aria-label="Jouer {x.titre}" onclick={() => c.play(x.id)}>Jouer</button>{/if}
							</li>
						{/each}
					</ul>
				{:else if !scene}<p class="sub">Aucune scène prévue dans cette séance.</p>{/if}
			{:else}
				<p class="sub">Aucune séance pour l’instant.</p>
				{#if !c.archived}<button type="button" class="btn start" onclick={() => c.addSession()}>Créer la séance</button>{/if}
			{/if}
		</section>
	</div>

	<div class="col">
		{#if feed}
			<details class="card rolls" bind:open={() => !tray.prefs.sansJets, (open) => tray.setPref('sansJets', !open)}>
				<summary><h2>Jets de la séance</h2></summary>
				<div class="log"><RollLog {feed} removable={!c.archived} nameOf={c.nameOf} /></div>
			</details>
		{/if}
		<section class="card">
			<h2>Le groupe</h2>
			<ul class="lines">
				{#each c.active as p (p.id)}
					<li>
						{#if c.pictured}<Picture path={c.portrait(p.id)} name={p.name} size={48} />{/if}
						<div class="stack">
							<button type="button" class="go" onclick={() => c.go('pj', p.id)}>{p.name}</button>
							<span class="sub">{[p.player, levelText(p), p.sheet.desDivins && `Dés Divins ${p.sheet.desDivins}`].filter(Boolean).join(' · ')}</span>
							{#each wounds(p.sheet) as w, i (i)}<div class="boxes" role="img" aria-label="{w.name} : {w.boxes.filter((b) => b.on).length} cases cochées sur {w.boxes.length}">{#each w.boxes as b, n (n)}<span class={{ on: b.on, armor: b.armor }}></span>{/each}</div>{/each}
						</div>
						<div class="row state">
							{#if p.sheet.defense}<span class="sub">Défense <b>{p.sheet.defense}</b></span>{/if}
							{#each conditions(p.sheet) as x, i (i)}<span class="chip secret">{x.name}</span>{/each}
						</div>
						<a class="btn quiet full" href={sheetHref(p.id)} target="_blank" rel="noopener" aria-label="Fiche de {p.name}">Fiche</a>
					</li>
				{:else}<li class="sub">Aucun personnage actif.</li>{/each}
			</ul>
		</section>
		<section class="card">
			<h2>Notes rapides</h2>
			{#if !c.archived}<form onsubmit={write}><input class="plain" type="text" bind:value={note} placeholder="Écrire une note, puis Entrée" aria-label="Nouvelle note" autocomplete="off" enterkeyhint="done" /></form>{/if}
			{#if notes.length}
				<ul class="lines">
					{#each notes as n (n.id)}<li><span class="sub">{clock(n.at)}</span><span class="said">{n.texte}</span>{#if !c.archived}<RemoveButton what="cette note" onremove={() => (c.v2.rapides = c.v2.rapides.filter((x) => x.id !== n.id))} />{/if}</li>{/each}
				</ul>
			{/if}
			{#if !c.archived}<p class="sub">À reprendre dans le résumé de la séance.</p>{/if}
		</section>
	</div>
</div>

<style>
	.live {
		display: grid;
		grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
		align-items: start;
		gap: 20px;
	}
	.col {
		display: flex;
		flex-direction: column;
		gap: 20px;
		min-width: 0;
	}
	@media (max-width: 900px) {
		.live {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.state {
		justify-content: flex-end;
	}
	.state b {
		font: 400 1.25rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc2);
	}
	/* Sur téléphone, le nom mène déjà à sa fiche. */
	@media (max-width: 760px) {
		.full {
			display: none;
		}
	}
	.fight {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.fight li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 14px;
		padding: 12px 14px;
		border: 1px solid var(--line);
		border-radius: 14px;
	}
	.fight li.on {
		border-color: var(--acc);
		background: var(--chip);
	}
	.fight .stack {
		flex: 1 1 180px;
	}
	@media (max-width: 760px) {
		.fight li {
			gap: 10px 14px;
		}
		.fight .stack {
			flex-basis: 90px;
		}
		.pools {
			order: 1;
			flex-basis: 100%;
		}
	}
	/* Une barre détaillée prend toute la largeur, sous le nom. */
	.bar {
		order: 2;
		flex: 1 0 100%;
		min-width: 0;
	}
	.tell {
		order: 3;
		flex: 1 0 100%;
	}
	.tell:empty {
		display: none;
	}
	.score {
		min-width: 26px;
		font: 400 1.5rem/1 var(--disp);
		font-variant-numeric: lining-nums;
		text-align: center;
		color: var(--acc2);
	}
	.pnj .score {
		color: color-mix(in srgb, #cf5b58 70%, var(--text));
	}
	.name {
		font-size: 1.125rem;
	}
	/* Replié, un simple titre ; ouvert, une longue séance défile à part. */
	.rolls {
		display: block;
		padding-block: 10px;
	}
	.log {
		max-height: 340px;
		margin-right: -12px;
		padding: 0 12px 8px 0;
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-width: thin;
		scrollbar-color: var(--line2) transparent;
	}
	/* Chaque jet se déplie sans la flèche du registre, comme dans le lanceur. */
	.log :global(summary::before) {
		content: none;
	}
	.ask {
		width: 32px;
		height: 32px;
		padding: 0;
		border: 1px solid var(--line2);
		border-radius: 50%;
		background: none;
		font-size: 0.875rem;
		color: var(--sub);
		cursor: pointer;
	}
	.start {
		align-self: flex-start;
	}
	.said {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
