<script lang="ts">
	import type { Row } from '#lib/data/scion-data.ts';
	import Choice from './Choice.svelte';
	import Entry from './Entry.svelte';
	import { codexOption, powerKey } from './powers.ts';
	import type { Named } from './sheet.ts';
	import type { Answer } from './xp.ts';

	/** Liste de noms choisis dans le Codex (Dons, Sorts, Talents d'Échelle), chacun avec ses détails. */
	interface Props {
		items: Named[];
		rows: Row[];
		/** « Don », « Sort »… */
		what: string;
		/** Onglet du Codex, et champ qui départage deux noms identiques. */
		codex: [tab: string, by: string];
		label?: (row: Row) => string;
		facts?: [label: string, field: string][];
		texts?: [title: string, field: string][];
		/** Plusieurs façons de supprimer `nom`, une fois `act` donné (voir RemoveButton). */
		answers?: (nom: string, act: () => void) => Answer[] | undefined;
	}
	let { items = $bindable(), rows, what, codex, label = (r) => String(r.nom), facts = [], texts = [['', 'description']], answers }: Props = $props();
	const options = $derived(rows.map((r) => codexOption(r, { label: label(r), disabled: items.some((i) => i.nom === r.nom) })));
</script>

{#each items as item, i (item)}
	{const drop = () => (items = items.filter((x) => x !== item))}
	{const row = $derived(rows.find((r) => r.nom === item.nom))}
	<Entry
		name={item.nom}
		what={item.nom || `ce ${what}`}
		facts={facts.map(([l, f]) => [l, row?.[f]])}
		texts={texts.map(([t, f]) => [t, row?.[f]])}
		codex={[codex[0], String(row?.[codex[1]] ?? '')]}
		power={powerKey(what, String(row?.[codex[1]] ?? ''), item.nom)}
		onremove={drop}
		answers={() => answers?.(item.nom, drop)}
	>
		{#snippet head()}
			<Choice label="{what} {i + 1}" value={item.nom} {options} placeholder="— {what} —" onpick={(nom) => (item.nom = nom)} />
		{/snippet}
	</Entry>
{/each}
<button type="button" class="btn edit-only" onclick={() => (items = [...items, { nom: '' }])}>Ajouter un {what}</button>

<style>
	.btn {
		align-self: flex-start;
	}
</style>
