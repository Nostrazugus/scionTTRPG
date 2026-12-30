<script lang="ts">
	import { copies, health, hit, resize, type Pnj } from './registre.ts';
	import VieTrack from './VieTrack.svelte';

	/** Cases de santé d'un PNJ, une rangée par exemplaire ; sa barre détaillée, s'il en a une. */
	let { p, title = false, locked = false }: { p: Pnj; title?: boolean; locked?: boolean } = $props();
	const max = $derived(health(p));
	const n = $derived(copies(p));
</script>

{#snippet size()}
	{#if !locked}
		<span class="size">
			<button type="button" aria-label="Retirer une case à {p.nom || 'ce PNJ'}" title="Retirer une case" disabled={max < 2} onclick={() => resize(p, -1)}>−</button>
			<button type="button" aria-label="Ajouter une case à {p.nom || 'ce PNJ'}" title="Ajouter une case" disabled={max >= 60} onclick={() => resize(p, 1)}>+</button>
		</span>
	{/if}
{/snippet}

{#if p.vie?.on}
	<VieTrack {p} vie={p.vie} small={!title} {locked} />
{:else}
	{#each { length: max ? n : 0 } as _, i (i)}
		{const taken = $derived(Math.min(max, p.antDegs[i] ?? 0))}
		<div class="row" role="group" aria-label="Santé de {p.nom}{n > 1 ? `, n° ${i + 1}` : ''}">
			{#if title || n > 1}<span class="sub">{n > 1 ? `N° ${i + 1}` : 'Santé'}</span>{/if}
			<div class="boxes">
				{#each { length: max } as _, b (b)}
					<button type="button" class={{ on: b < taken }} aria-label="Case {b + 1}" aria-pressed={b < taken} disabled={locked} onclick={() => hit(p, i, b)}></button>
				{/each}
			</div>
			{#if n === 1}{@render size()}{/if}
			<span class="sub">{taken >= max ? 'Hors combat' : taken ? `${taken} sur ${max}` : ''}</span>
		</div>
	{/each}
	<!-- Plusieurs exemplaires ont le même nombre de cases. -->
	{#if (n > 1 || !max) && !locked}<div class="row"><span class="sub">{max ? 'Cases de chacun' : 'Santé'}</span>{@render size()}</div>{/if}
{/if}

<style>
	.size {
		display: inline-flex;
		gap: 6px;
	}
	.size button {
		width: 36px;
		height: 36px;
		padding: 0;
		border: 1px solid var(--line2);
		border-radius: 50%;
		background: none;
		font-size: 1.125rem;
		line-height: 1;
		cursor: pointer;
	}
	.size button:hover:enabled {
		border-color: var(--acc);
	}
	.size button:disabled {
		opacity: 0.4;
		cursor: default;
	}
	@media (max-width: 760px) {
		.size button {
			width: 44px;
			height: 44px;
		}
	}
</style>
