<script lang="ts">
	import type { Entry } from './catalog.ts';

	/** Aide de jeu à distribuer : invisible à l'écran, seule sur le papier ou le PDF. */
	let { entries }: { entries: Entry[] } = $props();
</script>

<div class="sheet">
	{#each entries as e (e.id)}
		<article>
			<h2>{e.name}</h2>
			{#if e.sub}<p class="sub">{e.sub}</p>{/if}
			{#if e.facts.length}
				<p>{#each e.facts as f, i (i)}{i ? ' · ' : ''}<b>{f.label} :</b> {f.value}{/each}</p>
			{/if}
			{#each e.sections as x, i (i)}
				{#if x.links}<p><b>{x.label} :</b> {x.links.map((l) => l.label).join(', ')}</p>
				{:else if x.label}<h3>{x.label}</h3>{/if}
				{#if x.text}<p class="text">{x.text}</p>{/if}
				{#each x.items ?? [] as it, j (j)}
					<p class="text">{#if it.title}<b>{it.title}</b>{/if}{#if it.note}{' '}({it.note}){/if}{it.title || it.note ? ' : ' : ''}{it.text}</p>
				{/each}
			{/each}
			{#if e.ref}<p class="ref">{e.ref}</p>{/if}
		</article>
	{/each}
</div>

<style>
	.sheet {
		display: none;
	}
	@page {
		margin: 15mm;
	}
	@media print {
		:global(html),
		:global(body) {
			background: #fff !important;
			color: #000 !important;
		}
		.sheet {
			display: block;
			font: 11pt/1.45 var(--body);
		}
		article {
			padding-bottom: 14pt;
			margin-bottom: 14pt;
			border-bottom: 0.5pt solid #999;
		}
		article:last-child {
			border: 0;
		}
		h2 {
			font-size: 20pt;
		}
		h3 {
			margin-top: 8pt;
			font: 600 11pt var(--body);
		}
		h2,
		h3 {
			break-after: avoid;
		}
		p {
			margin: 4pt 0;
			orphans: 3;
			widows: 3;
		}
		.text {
			white-space: pre-line;
		}
		.sub,
		.ref {
			color: #444;
			font-size: 10pt;
		}
	}
</style>
