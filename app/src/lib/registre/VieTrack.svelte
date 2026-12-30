<script lang="ts">
	import { segmentSize, segmentTypes } from '#lib/fiche/rules.ts';
	import { copies, type Pnj } from './registre.ts';
	import { activeForme, formeName, formeOut, markKey, penalty, segmentName, segmentOut, signed, ticked, toggle, typeLabel, type Vie } from './vie.ts';

	/** Barre détaillée d'un PNJ : sa Forme, puis les cases de chaque Segment, exemplaire par exemplaire. `small` : pendant le combat. */
	let { p, vie: v, small = false, locked = false }: { p: Pnj; vie: Vie; small?: boolean; locked?: boolean } = $props();
	const f = $derived(activeForme(v));
	const n = $derived(copies(p));
	const types = $derived(segmentTypes(f));
	const color = (type: string) => (type === 'Sain' ? '#5a96d6' : '#cf5b58');
	const own = (x: { def: string; init: string }) => [(x.def.trim() || p.antDef) && `Défense ${x.def.trim() || p.antDef}`, (x.init.trim() || p.antInit) && `Initiative ${x.init.trim() || p.antInit}`].filter(Boolean).join(' · ');
</script>

<div class={['vie', { tight: small }]}>
	{#if v.formes.length > 1}
		<div class="formes" role="group" aria-label="Forme de {p.nom || 'ce PNJ'}">
			{#each v.formes as x, i (x.id)}
				<button type="button" class={{ on: x === f }} aria-pressed={x === f} disabled={locked} onclick={() => (v.active = x.id)}>{formeName(v, i)}{#if !small && own(x)}<small>{own(x)}</small>{/if}</button>
			{/each}
		</div>
	{/if}
	{#each { length: n } as _, copy (copy)}
		{const pen = $derived(penalty(f, copy))}
		{const out = $derived(formeOut(f, copy))}
		{#if n > 1 || pen || out}
			<div class="line">
				{#if n > 1}<b>N° {copy + 1}</b>{/if}
				{#if pen}<span class="chip secret">Pénalité {signed(pen)}</span>{/if}
				{#if out}<span class="chip secret">Hors combat</span>{/if}
			</div>
		{/if}
		<div class="segments">
			{#each f.segments as s, i (s.id)}
				{const several = $derived(f.segments.length > 1)}
				<div class="segment" role="group" aria-label="Santé de {[p.nom, n > 1 && `n° ${copy + 1}`, (several || s.nom) && segmentName(f, i)].filter(Boolean).join(', ')}">
					{#if several || s.nom.trim()}
						<div class="line"><span class="name">{segmentName(f, i)}</span>{#if several && !out && segmentOut(f, copy, s.id)}<span class="chip secret">Hors combat</span>{/if}</div>
					{/if}
					<div class="kinds">
						{#each types as type (type)}
							{const cost = $derived(f.segmentDefinition[type].penalite)}
							<div class="kind" style:--c={color(type)}>
								{#if !small}<span>{typeLabel(type)}{#if cost}<b>{signed(cost)}</b>{/if}</span>{/if}
								<div class="squares">
									{#each { length: segmentSize(f, type) } as _, b (b)}
										{const key = $derived(markKey(copy, s.id, type, b))}
										{const word = $derived(`${typeLabel(type)} ${b + 1}${f.marks[key] ? `, ${f.marks[key]}` : ''}`)}
										<button type="button" class={{ on: key in f.marks }} aria-label={word} title={word} aria-pressed={key in f.marks} disabled={locked} onclick={() => toggle(f, key)}></button>
									{/each}
								</div>
							</div>
						{:else}<p class="sub">Aucune case réglée.</p>{/each}
					</div>
					{#if !small}
						{#each ticked(f, copy, s.id) as m (m.key)}
							<label class="wound"><span>{typeLabel(m.type)}</span><input class="plain" type="text" bind:value={f.marks[m.key]} placeholder={m.type === 'Sain' ? 'Ce que l’armure a encaissé' : 'Nommer cette blessure'} readonly={locked} autocomplete="off" /></label>
						{/each}
					{/if}
				</div>
			{:else}<p class="sub">Aucun Segment dans cette Forme.</p>{/each}
		</div>
	{/each}
</div>

<style>
	.vie {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
	}
	.formes,
	.line,
	.kinds,
	.squares {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
	}
	.formes button {
		min-height: 44px;
		padding: 6px 16px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		border: 1px solid var(--line2);
		border-radius: 14px;
		background: none;
		text-align: left;
		cursor: pointer;
	}
	.formes .on {
		border-color: var(--acc);
		background: var(--chip);
		color: var(--acc2);
	}
	small {
		font-size: 0.8125rem;
		color: var(--sub);
	}
	.segments {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr));
		align-items: start;
		gap: 12px;
	}
	.segment {
		display: flex;
		flex-direction: column;
		gap: 12px;
		min-width: 0;
		padding: 14px 16px;
		border-radius: 14px;
		background: var(--bg);
	}
	.segment > .line {
		justify-content: space-between;
	}
	.name {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.kinds {
		align-items: flex-end;
		gap: 12px 20px;
	}
	.kind {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.kind b {
		margin-left: 6px;
		font-weight: 600;
		color: color-mix(in srgb, var(--c) 80%, var(--text));
	}
	.squares button {
		width: 36px;
		height: 36px;
		flex-shrink: 0;
		padding: 0;
		border: 1.5px solid var(--line2);
		border-radius: 10px;
		background: none;
		cursor: pointer;
		transition: background 0.2s, border-color 0.2s;
	}
	.squares button:hover:enabled {
		border-color: var(--c);
	}
	.squares .on {
		background: var(--c);
		border-color: var(--c);
	}
	button:disabled {
		cursor: default;
	}
	.wound {
		display: grid;
		grid-template-columns: 88px minmax(0, 1fr);
		align-items: center;
		gap: 10px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	/* En combat, un Segment par ligne et des cases plus serrées. */
	.tight {
		gap: 8px;
	}
	.tight .segments {
		grid-template-columns: minmax(0, 1fr);
		gap: 8px;
	}
	.tight .segment {
		gap: 6px;
		padding: 10px 12px;
	}
	.tight .kinds {
		gap: 8px 12px;
	}
	.tight .name {
		font-size: 0.875rem;
		color: var(--sub);
	}
	.tight .squares button {
		width: 30px;
		height: 30px;
		border-radius: 8px;
	}
	@media (max-width: 640px) {
		.vie:not(.tight) .squares button {
			width: 44px;
			height: 44px;
		}
		.tight .squares button {
			width: 36px;
			height: 36px;
		}
	}
</style>
