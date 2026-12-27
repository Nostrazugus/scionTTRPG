<script lang="ts">
	import type { Campaign } from './campaign.svelte.ts';
	import { citations } from './registre.ts';

	/** Notes que seul le MJ lit, toujours modifiables sur place. */
	interface Note {
		notes: string;
		secrets: string;
		pistes: string;
	}
	let { c, e, onwrite }: { c: Campaign; e: Note; onwrite: (patch: Partial<Note>) => void } = $props();
	const FIELDS = [['secrets', 'Ce que les PJ ignorent'], ['pistes', 'Pistes et idées'], ['notes', 'Notes']] as const;
	const cited = $derived([...new Set(citations([e.secrets, e.pistes, e.notes].join('\n')).filter((p) => p.cited).map((p) => p.text))].flatMap((n) => c.named(n) ?? []));
</script>

<section class="card">
	<div class="head"><h2>Notes du MJ</h2><span class="chip secret">Toi seul</span></div>
	{#each FIELDS as [key, label] (key)}
		<label class="field">{label} <textarea rows="2" readonly={c.archived} bind:value={() => e[key], (v) => onwrite({ [key]: v })}></textarea></label>
	{/each}
	{#if cited.length}
		<div class="row" aria-label="Cités dans ces notes">
			{#each cited as i (i.id)}<button type="button" class="chip" onclick={() => c.go(i.kind, i.id)}>{i.title}</button>{/each}
		</div>
	{:else if !c.archived}
		<p class="sub">Écris un nom entre doubles crochets, [[comme ceci]], pour en faire un lien.</p>
	{/if}
</section>
