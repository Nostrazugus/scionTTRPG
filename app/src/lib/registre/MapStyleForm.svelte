<script lang="ts">
	import { saveMapStyle } from '#lib/supabase/tables.ts';
	import { OLD_MAP, PLAIN_MAP, sameMap, type MapStyle } from '#lib/ui/mapStyle.ts';
	import type { Campaign } from './campaign.svelte.ts';

	/** Le style de la carte de la table : le même pour le MJ et ses joueurs. */
	let { c }: { c: Campaign } = $props();
	const style = $derived(c.mapStyle ?? PLAIN_MAP);
	let error = $state('');
	/** Les réglages partent l'un après l'autre : le dernier touché gagne. */
	let queue = Promise.resolve();
	function set(patch: Partial<MapStyle>) {
		const next = { ...style, ...patch };
		c.mapStyle = next;
		error = '';
		queue = queue.then(async () => {
			try {
				await saveMapStyle(c.table.id, next);
			} catch (e) {
				error = `Style non enregistré, il ne vaut que sur cet écran : ${(e as Error).message}.`;
			}
		});
	}
	const PRESETS = [{ label: 'Actuelle', style: PLAIN_MAP }, { label: 'Ancienne', style: OLD_MAP }];
	const CHECKS = [{ key: 'sansRoutes', label: 'Masquer les routes' }, { key: 'sansNoms', label: 'Masquer les noms et les icônes' }, { key: 'sansBatiments', label: 'Masquer les bâtiments et les frontières' }, { key: 'parchemin', label: 'Teintes parchemin' }] as const;
</script>

<details>
	<summary>Style de la carte</summary>
	<div class="stack">
		<p class="sub">Pour cette table seulement. Tes joueurs voient le même dans le Journal.</p>
		<div class="row" role="group" aria-label="Styles tout prêts">
			{#each PRESETS as p (p.label)}<button type="button" class={['btn', sameMap(style, p.style) ? 'on' : 'quiet']} aria-pressed={sameMap(style, p.style)} onclick={() => set(p.style)}>{p.label}</button>{/each}
		</div>
		<div class="checks">
			{#each CHECKS as x (x.key)}<label class="check"><input type="checkbox" checked={style[x.key]} onchange={(e) => set({ [x.key]: e.currentTarget.checked })} />{x.label}</label>{/each}
		</div>
		{#if error}<p role="alert">{error}</p>{/if}
	</div>
</details>

<style>
	.checks {
		display: flex;
		flex-wrap: wrap;
		gap: 4px 24px;
	}
</style>
