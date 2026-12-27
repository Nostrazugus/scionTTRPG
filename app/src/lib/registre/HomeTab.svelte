<script lang="ts">
	import Rich from './Rich.svelte';
	import Txt from './Txt.svelte';
	import type { Campaign } from './campaign.svelte.ts';
	import { bonds, deeds, levelText } from './pj.ts';
	import { isComing, titleOf } from './registre.ts';

	let { c, sheetHref }: { c: Campaign; sheetHref: (id: string) => string } = $props();
	const meta = $derived(c.data.meta);
	const quests = $derived(c.data.quetes.filter((q) => q.statut === 'Active'));
	const last = $derived(c.sessions.find((s) => !isComing(s)));
	let editing = $state(false);
	const story = $derived(c.active.map((p) => ({ p, deeds: deeds(p.sheet).filter((a) => a.state === 'open'), bonds: bonds(p.sheet).filter((b) => b.destiny) })).filter((x) => x.deeds.length || x.bonds.length));
</script>

<div class="home">
	<div class="col">
		<section class="card">
			<div class="head"><h2>Campagne</h2>{#if !c.archived}<button type="button" class={['btn', editing ? 'primary' : 'quiet']} onclick={() => (editing = !editing)}>{editing ? 'Terminé' : 'Modifier'}</button>{/if}</div>
			{#if editing && !c.archived}
				<Txt label="Nom de la campagne" bind:value={meta.titre} ph={c.table.name} />
				<Txt label="Présentation" bind:value={meta.pitch} area />
				<Txt label="Prochaine séance : date, objectifs, rappels" bind:value={meta.prochaine} area />
			{:else}
				{#if meta.pitch}<Rich {c} text={meta.pitch} />{:else}<p class="sub">Pas encore de présentation. Les PJ arrivent tout seuls depuis les fiches de la table ; le reste, c’est toi qui le crées.</p>{/if}
				<Rich {c} label="Prochaine séance" text={meta.prochaine} />
				<p class="sub">Barème d’XP : Hero</p>
			{/if}
		</section>
		<section class="card">
			<div class="head"><h2>Quêtes ouvertes</h2><button type="button" class="btn quiet" onclick={() => c.go('quetes')}>Toutes les quêtes</button></div>
			{#each quests as q (q.id)}
				{const done = $derived(q.objectifs.filter((o) => o.fait).length)}
				<div class="stack">
					<div class="row between"><button type="button" class="go" onclick={() => c.go('quetes', q.id)}>{q.titre || 'Sans nom'}</button><span class="sub">{q.type}{q.objectifs.length ? ` · ${done} jalon${done > 1 ? 's' : ''} sur ${q.objectifs.length}` : ''}</span></div>
					{#if q.objectifs.length}<div class="meter" aria-hidden="true"><div style="width: {(done / q.objectifs.length) * 100}%"></div></div>{/if}
				</div>
			{:else}<p class="sub">Aucune quête active.</p>{/each}
		</section>
		<section class="card">
			<div class="head"><h2>Actes et Liens du Destin</h2><span class="sub">Lus dans les fiches</span></div>
			<ul class="lines">
				{#each story as x (x.p.id)}
					<li>
						<div class="stack"><button type="button" class="go" onclick={() => c.go('pj', x.p.id)}>{x.p.name}</button>{#each x.deeds as a, i (i)}<span class="sub">{a.kind} : {a.text}</span>{/each}</div>
						<span class="row">{#each x.bonds as b, i (i)}<span class="chip">{b.name} · {[b.role, b.strength || ''].filter(Boolean).join(' ')}</span>{/each}</span>
					</li>
				{:else}<li class="sub">Aucun Acte en cours ni Lien du Destin.</li>{/each}
			</ul>
		</section>
	</div>
	<div class="col">
		<section class="card">
			<div class="head"><h2>Dernière séance</h2>{#if last}<button type="button" class="btn quiet" onclick={() => c.go('seances', last.id)}>Ouvrir</button>{/if}</div>
			{#if last}<p>{titleOf('seances', last)}</p><Rich {c} text={last.resume} />{:else}<p class="sub">Aucune séance jouée.</p>{/if}
		</section>
		<section class="card">
			<h2>Le groupe</h2>
			<ul class="lines">
				{#each c.active as p (p.id)}
					<li><div class="stack"><button type="button" class="go" onclick={() => c.go('pj', p.id)}>{p.name}</button><span class="sub">{levelText(p)} · {p.player}</span></div><a class="btn quiet" href={sheetHref(p.id)} target="_blank" rel="noopener" aria-label="Fiche de {p.name}">Fiche</a></li>
				{:else}<li class="sub">Aucun personnage actif.</li>{/each}
			</ul>
		</section>
		<div class="small">
			{#each [['pnj', 'PNJ'], ['lieux', 'Lieux'], ['scenes', 'Scènes']] as const as [kind, label] (kind)}
				<button type="button" class="stat" onclick={() => c.go(kind)}>{label} <b>{c.of(kind).length}</b></button>
			{/each}
		</div>
	</div>
</div>

<style>
	.home {
		display: grid;
		grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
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
		.home {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	.between {
		justify-content: space-between;
	}
	.small {
		grid-template-columns: repeat(3, minmax(0, 1fr));
	}
	button.stat {
		border: 1px solid var(--line);
		background: var(--panel);
		text-align: left;
		cursor: pointer;
	}
	button.stat:hover {
		border-color: var(--acc);
	}
</style>
