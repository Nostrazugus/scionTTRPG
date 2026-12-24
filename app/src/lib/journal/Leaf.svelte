<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { ArticleValues } from '#lib/supabase/journal.ts';
	import ArticleText from './ArticleText.svelte';
	import { loadLetterFont } from '#lib/theme/theme.svelte.ts';
	import Gallery from './Gallery.svelte';

	/** Titre, texte et images, dans le style du genre de l'article. */
	let { a, codex, byline }: { a: ArticleValues; codex: string; byline?: Snippet } = $props();
	/** Une vraie écriture de lettre : la police des titres peut n'avoir que des capitales. */
	$effect(() => {
		if (a.kind === 'lettre') loadLetterFont();
	});
</script>

<div class={['leaf', a.kind]}>
	{#if a.title}<h2>{a.title}</h2>{/if}
	{@render byline?.()}
	<Gallery images={a.images} name={a.title || 'Image de l’article'} part="first" />
	<div class="words"><ArticleText text={a.body} {codex} cap={a.kind === 'recit'} /></div>
	<Gallery images={a.images} name={a.title || 'Image de l’article'} part="rest" />
</div>

<style>
	.leaf {
		display: flex;
		flex-direction: column;
		gap: 18px;
		min-width: 0;
	}
	.leaf h2 {
		font: 400 clamp(1.75rem, 4vw, 2.375rem) / 1.15 var(--disp);
		color: var(--text);
		overflow-wrap: anywhere;
	}
	.words {
		max-width: 90ch;
		font-size: 1.0625rem;
		line-height: 1.7;
		color: var(--text2);
	}
	.leaf:not(.recit) {
		padding: clamp(18px, 3vw, 30px);
		border-radius: 16px;
	}
	.intime {
		background: color-mix(in srgb, #4a69c4 20%, var(--panel));
	}
	.intime .words {
		font: italic 400 1.1562rem/1.7 var(--read);
	}
	/* Papier clair, quel que soit le thème du joueur. */
	.lettre {
		--bg: #ece4d4;
		--chip: #ece4d4;
		--text: #1d1a16;
		--text2: #1d1a16;
		--sub: #5a5043;
		--acc: #a8321c;
		--acc2: #7a2a18;
		--onacc: #fff8ee;
		background: #f4efe4;
		color: var(--text);
	}
	.lettre .words {
		font: 400 1.25rem/1.6 'EB Garamond', Georgia, serif;
	}
	.note {
		border: 1px dashed var(--line2);
		background: var(--bg);
	}
	.note .words {
		font-size: 1rem;
	}
</style>
