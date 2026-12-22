<script lang="ts">
	import { characterName } from '#lib/fiche/types.ts';
	import type { TableCharacter } from '#lib/supabase/tables.ts';

	interface Props {
		/** Personnages visibles de la table (ceux que tous les joueurs voient). */
		characters: TableCharacter[];
	}
	let { characters }: Props = $props();

	interface Contact {
		nom?: string;
		lienDestin?: string;
		lienDestinNiveau?: number;
	}

	const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

	// Les Liens du Destin des fiches (onglet Contacts) qui visent un autre personnage visible de la table.
	const links = $derived.by(() => {
		const byName = new Map(characters.map((c) => [norm(characterName(c)), c]));
		const out: { from: string; to: string; type: string; level: number; key: string }[] = [];
		for (const c of characters) {
			const contacts = (c.data?.contacts as Contact[] | undefined) ?? [];
			contacts.forEach((ct, i) => {
				const target = ct.nom ? byName.get(norm(ct.nom)) : undefined;
				if (!target || target.id === c.id || !ct.lienDestin) return;
				out.push({ from: characterName(c), to: characterName(target), type: ct.lienDestin, level: ct.lienDestinNiveau ?? 0, key: `${c.id}-${i}` });
			});
		}
		return out;
	});
</script>

<section class="fate surface" aria-labelledby="fate-title">
	<h2 id="fate-title">Liens du Destin</h2>
	{#if links.length === 0}
		<p class="faint">Aucun Lien du Destin entre les personnages visibles. Ils viennent des Contacts de chaque fiche, quand le nom du contact est celui d’un autre personnage de la table.</p>
	{:else}
		<ul>
			{#each links as l (l.key)}
				<li><strong>{l.from}</strong> → <strong>{l.to}</strong> <span class="type">{l.type}{l.level ? ` · ${l.level}` : ''}</span></li>
			{/each}
		</ul>
	{/if}
</section>

<style>
	.fate {
		padding: 22px 24px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h2 {
		font-size: 28px;
		color: var(--acc2);
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	strong {
		font-weight: 600;
		color: var(--text);
	}
	.type {
		display: inline-block;
		white-space: nowrap;
		margin-left: 6px;
		padding: 2px 10px;
		border-radius: 999px;
		background: var(--chip);
		color: var(--text2);
		font-size: 13px;
	}
	.faint {
		margin: 0;
		color: var(--muted);
		font-size: 14px;
	}
</style>
