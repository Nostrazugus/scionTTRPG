<script lang="ts">
	import { openTalents } from '#lib/fiche/powers.ts';
	import type { Campaign } from './campaign.svelte.ts';
	import { attributes, bonds, conditions, deeds, levelText, playerNotes, privileges, skills, stats, wounds, type Pj } from './pj.ts';

	/** Fiche d'un personnage, en lecture seule. */
	let { c, p }: { c: Campaign; p: Pj } = $props();
	const s = $derived(p.sheet);
	const vocations = $derived(s.vocations.filter((v) => v.name));
	const spheres = $derived(s.spheres.map((x) => String((x as { name?: string }).name ?? '')).filter(Boolean));
	const hurt = $derived(conditions(s));
	const STATES = { open: '', won: 'réussi', lost: 'échoué' };
</script>

{#snippet pips(n: number)}<span class="pips" role="img" aria-label="{n} sur 5">{#each { length: 5 } as _, i (i)}<i class={{ on: i < n }}></i>{/each}</span>{/snippet}

<div class="small">
	<div class="stat">Niveau <b class="text">{levelText(p)}</b></div>
	{#each stats(s) as x (x.label)}<div class="stat">{x.label} <b>{x.value}</b></div>{/each}
	{#if s.desDivins}<div class="stat">Dés Divins <b>{s.desDivins}</b></div>{/if}
	<div class="stat">XP disponible <b>{s.xpTotale - s.xpDepensee}</b></div>
</div>
{#each wounds(s) as w, i (i)}
	<div class="row"><span class="sub">{w.name || 'Santé'}</span><div class="boxes" role="img" aria-label="{w.boxes.filter((b) => b.on).length} cases cochées sur {w.boxes.length}">{#each w.boxes as b, n (n)}<span class={{ on: b.on, armor: b.armor }}></span>{/each}</div></div>
{/each}
{#if hurt.length}
	<div class="stack">
		<h3>Conditions</h3>
		{#each hurt as x, i (i)}<details><summary>{x.name}</summary><p class="sub prose">{[x.effet, x.resolution && `Résolution : ${x.resolution}`].filter(Boolean).join('\n') || 'Sans description.'}</p></details>{/each}
	</div>
{/if}
{#if deeds(s).length}
	<div class="two">
		{#each deeds(s) as a, i (i)}<div class="stack"><h3>{a.kind}{#if STATES[a.state]}<span class="sub">{` · ${STATES[a.state]}`}</span>{/if}</h3><p class="sub">{a.text}</p></div>{/each}
	</div>
{/if}
<details>
	<summary>Attributs et Compétences</summary>
	<div class="traits">{#each attributes(s) as a (a.name)}<div><span>{a.name}</span>{@render pips(a.dots)}</div>{/each}</div>
	<div class="traits">{#each skills(s) as a (a.name)}<div><span>{a.name}{#if a.spec}<span class="sub">{` (${a.spec})`}</span>{/if}</span>{@render pips(a.dots)}</div>{/each}</div>
</details>
{#if vocations.length || s.talentsAchetes.length || spheres.length || privileges(s).length}
	<details>
		<summary>Pouvoirs et Privilèges</summary>
		<div class="stack">
			{#each vocations as v, i (i)}<p>{v.name} {v.level || ''} <span class="sub">{openTalents(v, c.lists).join(', ')}</span></p>{/each}
			{#if s.talentsAchetes.length}<p>Talents achetés <span class="sub">{s.talentsAchetes.map((t) => t.nom).join(', ')}</span></p>{/if}
			{#if spheres.length}<p>Sphères <span class="sub">{spheres.join(', ')}</span></p>{/if}
			{#each privileges(s) as x, i (i)}<p>{x.kind} {x.level || ''} <span class="sub">{x.name}</span></p>{/each}
		</div>
	</details>
{/if}
{#if bonds(s).length}
	<details open>
		<summary>Liens de la fiche</summary>
		<ul class="lines">
			{#each bonds(s) as b, i (i)}
				{const item = $derived(c.named(b.name))}
				<li>
					<div class="stack">{#if item}<button type="button" class="go" onclick={() => c.go(item.kind, item.id)}>{b.name}</button>{:else}<span>{b.name}</span>{/if}{#if b.role}<span class="sub">{b.role}</span>{/if}</div>
					<span class={['chip', { gold: b.destiny }]}>{b.destiny ? 'Destin' : 'Lien'}{b.strength ? ` ${b.strength}` : ''}</span>
				</li>
			{/each}
		</ul>
	</details>
{/if}
{#if playerNotes(s).length}
	<details>
		<summary>Notes de son joueur</summary>
		<div class="stack">{#each playerNotes(s) as n, i (i)}{#if n.titre}<h3>{n.titre}</h3>{/if}<p class="sub prose">{n.texte}</p>{/each}</div>
	</details>
{/if}

<style>
	.stat .text {
		font-size: 1.1875rem;
		line-height: 1.9375rem;
	}
	.traits {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(210px, 100%), 1fr));
		gap: 6px 28px;
		padding-bottom: 14px;
		font-size: 0.875rem;
	}
	.traits > div {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
	}
	.pips {
		flex-shrink: 0;
		display: flex;
		gap: 4px;
	}
	.pips i {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		background: var(--dotoff);
	}
	.pips i.on {
		background: var(--acc);
	}
</style>
