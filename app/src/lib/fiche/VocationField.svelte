<script lang="ts" module>
	import type { ScionData } from '#lib/data/scion-data.ts';
	import { codexOption } from './powers.ts';

	/** Talents d'une Vocation, au choix. */
	export const talentsOf = (lists: ScionData['lists'], vocation: string) =>
		vocation ? (lists.talents ?? []).filter((t) => t.vocation === vocation).map((t) => ({ nom: String(t.nom), option: codexOption(t) })) : [];
</script>

<script lang="ts">
	import Choice from './Choice.svelte';
	import CodexLink from './CodexLink.svelte';
	import Levels from './Levels.svelte';
	import { immortalOf, vocationOptions } from './powers.ts';
	import { openTalentSlots } from './rules.ts';
	import type { Vocation } from './sheet.ts';

	/** Une Vocation : son nom, son niveau et ses Talents. */
	interface Props {
		vocation: Vocation;
		label: string;
		lists: ScionData['lists'];
	}
	let { vocation: v, label, lists }: Props = $props();

	const names = $derived(vocationOptions(lists));
	const list = $derived(talentsOf(lists, v.name));
	const slots = $derived(openTalentSlots(v, immortalOf(lists, v.name)));

	function pick(name: string) {
		const next = talentsOf(lists, name);
		v.name = name;
		v.talents = v.talents.map((t) => (next.some((x) => x.nom === t) ? t : ''));
	}
	/** Un Talent gardé dans un emplacement fermé le quitte s'il est repris ailleurs. */
	const choose = (slot: number, name: string) => (v.talents = v.talents.map((t, i) => (i === slot ? name : t === name ? '' : t)));
</script>

<div class="linked"><Choice {label} value={v.name} options={names} placeholder="— Vocation —" onpick={pick} /><CodexLink tab="vocations" name={v.name} /></div>
<Levels label="Niveau, {label}" value={v.level} onpick={(n) => (v.level = n)} />
{#if v.name}
	{#each slots as slot (slot)}
		<div class="field">
			Talent, niveau {slot + 1}
			<div class="linked"><Choice
				label="Talent {slot + 1} de {v.name}"
				value={v.talents[slot]}
				options={list.map((t) => ({ ...t.option, disabled: slots.some((i) => v.talents[i] === t.nom) }))}
				onpick={(name) => choose(slot, name)}
			/><CodexLink tab="talents" name={v.talents[slot]} within={v.name} /></div>
		</div>
	{/each}
{/if}

<style>
	.linked {
		display: flex;
		align-items: center;
		gap: 4px;
		min-width: 0;
	}
</style>
