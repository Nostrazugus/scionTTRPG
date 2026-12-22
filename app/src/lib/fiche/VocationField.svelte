<script lang="ts" module>
	import type { ScionData } from '#lib/data/scion-data.ts';

	/** Talents d'une Vocation. */
	export const talentsOf = (lists: ScionData['lists'], vocation: string) =>
		vocation ? (lists.talents ?? []).filter((t) => t.vocation === vocation).map((t) => ({ nom: String(t.nom), immortal: t.niveau === 'Immortel' })) : [];
</script>

<script lang="ts">
	import Choice from './Choice.svelte';
	import Levels from './Levels.svelte';
	import { byText } from './powers.ts';
	import { openTalentSlots } from './rules.ts';
	import type { Vocation } from './sheet.ts';

	/** Une Vocation : son nom, son niveau et ses Talents. */
	interface Props {
		vocation: Vocation;
		label: string;
		lists: ScionData['lists'];
	}
	let { vocation: v, label, lists }: Props = $props();

	const names = $derived([...new Set((lists.talents ?? []).map((t) => String(t.vocation ?? '')).filter(Boolean))].sort(byText).map((value) => ({ value })));
	const list = $derived(talentsOf(lists, v.name));

	function pick(name: string) {
		const next = talentsOf(lists, name);
		v.name = name;
		v.talents = v.talents.map((t) => (next.some((x) => x.nom === t) ? t : ''));
	}
</script>

<Choice {label} value={v.name} options={names} placeholder="— Vocation —" onpick={pick} />
<Levels label="Niveau, {label}" value={v.level} onpick={(n) => (v.level = n)} />
{#if v.name}
	{#each openTalentSlots(v, (t) => list.some((x) => x.nom === t && x.immortal)) as slot (slot)}
		<div class="field">
			Talent, niveau {slot + 1}
			<Choice
				label="Talent {slot + 1} de {v.name}"
				value={v.talents[slot]}
				options={list.map((t) => ({ value: t.nom, label: t.immortal ? `${t.nom} (Immortel)` : t.nom }))}
				onpick={(name) => (v.talents[slot] = name)}
			/>
		</div>
	{/each}
{/if}
