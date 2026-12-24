<script lang="ts">
	import type { SheetEditor } from './editor.svelte.ts';
	import { segmentTypes, segmentSize, tickHealth } from './rules.ts';
	import type { Condition, Forme, HealthMark, Segment } from './sheet.ts';

	/** Cases de santé d'un Segment. En cocher une crée la Blessure ; la décocher propose de la retirer. */
	let { editor, forme: f, segment: s }: { editor: SheetEditor; forme: Forme; segment: Segment } = $props();
	const d = $derived(editor.data);
	const label = (type: string) => (type === 'Sain' ? 'Armure Dure' : type);

	/** Blessure dont la case vient d'être décochée. */
	let healed: Condition | undefined = $state.raw();
	const tick = (mark: HealthMark, type: string) => (healed = tickHealth(d, mark, type));
	/** La case a été recochée (« Annuler ») : la question ne se pose plus. */
	const back = $derived(!!healed && Object.values(s.marks).flat().some((m) => m.checked && m.blessure === healed!.blessure?.id));
	function dropWound(wound: Condition) {
		d.conditions = d.conditions.filter((c) => c.blessure?.id !== wound.blessure?.id);
		healed = undefined;
	}
</script>

<div class="track">
	{#each segmentTypes(f) as type (type)}
		{const penalty = $derived(f.segmentDefinition[type].penalite)}
		<div class="kind" style="--c: {type === 'Sain' ? '#5a96d6' : '#cf5b58'}">
			<span>{label(type)}{#if penalty}<b>{penalty > 0 ? `+${penalty}` : penalty}</b>{/if}</span>
			<div class="squares">
				{#each s.marks[type].slice(0, segmentSize(f, type)) as mark, m (m)}
					<button type="button" class={{ on: mark.checked }} aria-label="{label(type)} {m + 1}" aria-pressed={mark.checked} onclick={() => tick(mark, type)}></button>
				{/each}
			</div>
		</div>
	{:else}
		<p class="hint">Aucune case de santé réglée pour cette Forme.</p>
	{/each}
</div>
{#if healed && !back}
	{const wound = $derived(healed)}
	<p class="healed" role="status">
		Retirer aussi la Blessure « {wound.name || 'sans nom'} » des Conditions ?
		<button type="button" class="btn" onclick={() => dropWound(wound)}>Retirer</button>
		<button type="button" class="btn" onclick={() => (healed = undefined)}>Garder</button>
	</p>
{/if}

<style>
	.track {
		display: flex;
		flex-wrap: wrap;
		gap: 14px 32px;
	}
	.kind {
		display: flex;
		flex-direction: column;
		gap: 8px;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.kind b {
		margin-left: 8px;
		font-weight: 600;
		color: color-mix(in srgb, var(--c) 80%, var(--text));
	}
	.squares {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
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
	.squares button:hover {
		border-color: var(--c);
	}
	.squares .on {
		background: var(--c);
		border-color: var(--c);
	}
	.healed {
		margin: 0;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px 12px;
		color: var(--text2);
	}
	@media (max-width: 640px) {
		.squares button {
			width: 44px;
			height: 44px;
		}
	}
</style>
