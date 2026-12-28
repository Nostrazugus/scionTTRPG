<script lang="ts">
	import { removeImages, uploadMap } from '#lib/supabase/images.ts';
	import { saveMapStyle } from '#lib/supabase/tables.ts';
	import ImageInput from '#lib/ui/ImageInput.svelte';
	import { ALL_ROADS, OLD_MAP, PLAIN_MAP, ROAD_LEVELS, sameMap, type MapStyle } from '#lib/ui/mapStyle.ts';
	import type { Campaign } from './campaign.svelte.ts';
	import Remove from './Remove.svelte';

	/** La carte de la table et son style : les mêmes pour le MJ et ses joueurs. */
	let { c }: { c: Campaign } = $props();
	const style = $derived(c.mapStyle ?? PLAIN_MAP);
	let error = $state('');
	/** Les réglages partent l'un après l'autre : le dernier touché gagne. */
	let queue: Promise<unknown> = Promise.resolve();
	function set(patch: Partial<MapStyle>): Promise<boolean> {
		const next = { ...style, ...patch };
		c.mapStyle = next;
		error = '';
		const done = queue.then(async () => {
			try {
				await saveMapStyle(c.table.id, next);
				return true;
			} catch (e) {
				error = `Style non enregistré, il ne vaut que sur cet écran : ${(e as Error).message}.`;
				return false;
			}
		});
		queue = done;
		return done;
	}
	let busy = $state(false);
	async function bring(file: File) {
		busy = true;
		error = '';
		const old = style.image;
		try {
			const image = await uploadMap(c.table.id, file);
			if (await set({ image, surImage: true })) {
				if (old) void removeImages([old.path]);
			} else {
				// Une image que la table ne connaît pas ne s'ouvrirait plus.
				c.mapStyle = { ...style, image: old, surImage: !!old && style.surImage };
				void removeImages([image.path]);
				error = error.replace('Style non enregistré, il ne vaut que sur cet écran', 'Carte non importée');
			}
		} catch (e) {
			error = `Carte non importée : ${(e as Error).message}.`;
		}
		busy = false;
	}
	async function drop() {
		const old = style.image;
		if ((await set({ image: undefined, surImage: false })) && old) void removeImages([old.path]);
	}
	const PRESETS = [{ label: 'Actuelle', style: PLAIN_MAP }, { label: 'Ancienne', style: OLD_MAP }];
	const CHECKS = [{ key: 'sansNoms', label: 'Masquer les noms et les icônes' }, { key: 'sansBatiments', label: 'Masquer les bâtiments et les frontières' }, { key: 'parchemin', label: 'Teintes parchemin' }] as const;
</script>

<details>
	<summary>Style de la carte</summary>
	<div class="stack">
		<p class="sub">Pour cette table seulement. Tes joueurs voient la même carte dans le Journal.</p>
		{#if style.image}
			<div class="row" role="group" aria-label="Carte montrée">
				{#each [{ label: 'Carte du monde', on: false }, { label: 'Ma carte', on: true }] as x (x.label)}<button type="button" class={['btn', c.onImage === x.on ? 'on' : 'quiet']} aria-pressed={c.onImage === x.on} onclick={() => set({ surImage: x.on })}>{x.label}</button>{/each}
			</div>
		{/if}
		{#if c.onImage}
			<p class="sub">Chaque lieu a une place sur ta carte et une autre sur la carte du monde : changer de carte n’en efface aucune.</p>
			<div class="row"><ImageInput label="Remplacer l’image" {busy} quiet onpick={bring} /><Remove label="Supprimer ma carte" warn="Les places de tes lieux sont gardées, au cas où tu la réimportes." onremove={drop} /></div>
		{:else}
			<div class="row" role="group" aria-label="Styles tout prêts">
				{#each PRESETS as p (p.label)}<button type="button" class={['btn', sameMap(style, p.style) ? 'on' : 'quiet']} aria-pressed={sameMap(style, p.style)} onclick={() => set(p.style)}>{p.label}</button>{/each}
			</div>
			<div class="row" role="group" aria-label="Routes montrées">
				<span>Routes</span>
				{#each ROAD_LEVELS as r (r.level)}<button type="button" class={['btn', style.routes === r.level ? 'on' : 'quiet']} aria-pressed={style.routes === r.level} onclick={() => set({ routes: r.level })}>{r.label}</button>{/each}
				{#if style.routes === ALL_ROADS}<span class="sub">Pour l’instant, toutes les routes et les chemins sont montrés.</span>{/if}
			</div>
			<div class="checks">
				{#each CHECKS as x (x.key)}<label class="check"><input type="checkbox" checked={style[x.key]} onchange={(e) => set({ [x.key]: e.currentTarget.checked })} />{x.label}</label>{/each}
			</div>
			{#if !style.image}
				<div class="row"><ImageInput label="Importer ma carte" {busy} quiet onpick={bring} /><span class="sub">Une carte ancienne ou dessinée. Tes lieux seront à placer dessus, et tes joueurs la verront aussitôt.</span></div>
			{/if}
		{/if}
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
