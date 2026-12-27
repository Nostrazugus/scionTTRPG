<script lang="ts">
	import { copies, health, hit, type Pnj } from './registre.ts';

	/** Cases de santé d'un PNJ, une rangée par exemplaire. */
	let { p, title = false, locked = false }: { p: Pnj; title?: boolean; locked?: boolean } = $props();
	const max = $derived(health(p));
	const n = $derived(copies(p));
</script>

{#each { length: max ? n : 0 } as _, i (i)}
	{const taken = $derived(Math.min(max, p.antDegs[i] ?? 0))}
	<div class="row" role="group" aria-label="Santé de {p.nom}{n > 1 ? `, n° ${i + 1}` : ''}">
		{#if title || n > 1}<span class="sub">{n > 1 ? `N° ${i + 1}` : 'Santé'}</span>{/if}
		<div class="boxes">
			{#each { length: max } as _, b (b)}
				<button type="button" class={{ on: b < taken }} aria-label="Case {b + 1}" aria-pressed={b < taken} disabled={locked} onclick={() => hit(p, i, b)}></button>
			{/each}
		</div>
		<span class="sub">{taken >= max ? 'Hors combat' : taken ? `${taken} sur ${max}` : ''}</span>
	</div>
{/each}
