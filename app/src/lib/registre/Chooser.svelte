<script lang="ts">
	import { KINDS, type Campaign } from './campaign.svelte.ts';
	import type { Kind } from './registre.ts';

	/** Choisir un élément du registre parmi certains genres. */
	interface Props {
		c: Campaign;
		kinds: Kind[];
		label: string;
		/** Déjà pris, ou l'élément lui-même. */
		without?: string[];
		value?: string;
		/** Premier choix, vide. */
		none?: string;
		onpick: (id: string) => void;
	}
	let { c, kinds, label, without = [], value = '', none = 'Choisir…', onpick }: Props = $props();
	const groups = $derived(kinds.map((k) => ({ kind: k, items: c.of(k).filter((i) => !without.includes(i.id)).sort((a, b) => a.title.localeCompare(b.title, 'fr', { numeric: true })) })).filter((g) => g.items.length));
</script>

<label class="field">
	{label}
	<select {value} onchange={(e) => { onpick(e.currentTarget.value); e.currentTarget.value = value; }}>
		<option value="">{groups.length ? none : 'Rien à choisir pour l’instant'}</option>
		{#each groups as g (g.kind)}
			<optgroup label={KINDS[g.kind].many}>
				{#each g.items as i (i.id)}<option value={i.id}>{i.title}</option>{/each}
			</optgroup>
		{/each}
	</select>
</label>
