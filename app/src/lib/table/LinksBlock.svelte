<script lang="ts">
	import { characterName } from '#lib/fiche/types.ts';
	import type { TableCharacter } from '#lib/supabase/tables.ts';

	interface Props {
		/** Tous les personnages de la table, masqués compris : ce bloc n'est montré qu'au MJ. */
		characters: TableCharacter[];
	}
	let { characters }: Props = $props();

	/** Une ligne de l'onglet Contacts de la fiche. */
	interface Contact {
		nom?: string;
		lienType?: string;
		lienNiveau?: number;
		lienDestin?: string;
		lienDestinNiveau?: number;
	}

	const label = (type: string | undefined, level: number | undefined, fallback: string) =>
		type || level ? `${type || fallback}${level ? ` · ${level}` : ''}` : '';

	// Le contact peut être un autre personnage ou un PNJ sans fiche : seul son nom compte.
	const groups = $derived(
		characters
			.map((c) => ({
				id: c.id,
				name: characterName(c),
				links: ((c.data?.contacts as Contact[] | undefined) ?? [])
					.map((ct) => ({
						to: ct.nom?.trim() || 'Contact sans nom',
						bond: label(ct.lienType, ct.lienNiveau, 'Lien'),
						fate: label(ct.lienDestin, ct.lienDestinNiveau, 'sans type')
					}))
					.filter((l) => l.bond || l.fate)
			}))
			.filter((g) => g.links.length)
	);
</script>

<section class="links surface" aria-labelledby="links-title">
	<h2 id="links-title">Liens des personnages</h2>
	<p class="faint">Visible par toi seul, en tant que MJ.</p>
	{#if groups.length === 0}
		<p class="faint">Aucun lien pour l’instant. Ils viennent de l’onglet Contacts des fiches.</p>
	{:else}
		<div class="groups">
			{#each groups as g (g.id)}
				<div>
					<h3>{g.name}</h3>
					<ul>
						{#each g.links as l, i (i)}
							<li>
								<span class="to">{l.to}</span>
								{#if l.bond}<span class="type">{l.bond}</span>{/if}
								{#if l.fate}<span class="type fate">Destin : {l.fate}</span>{/if}
							</li>
						{/each}
					</ul>
				</div>
			{/each}
		</div>
	{/if}
</section>

<style>
	.links {
		padding: 22px 24px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	h2 {
		font-size: 1.75rem;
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
	.groups {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr));
		gap: 20px 28px;
	}
	h3 {
		margin: 0 0 8px;
		font-size: 0.9375rem;
		font-weight: 600;
		color: var(--sub);
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
	}
	.to {
		margin-right: 4px;
		color: var(--text);
	}
	.type {
		display: inline-block;
		white-space: nowrap;
		padding: 2px 10px;
		border-radius: 999px;
		background: var(--chip);
		color: var(--text2);
		font-size: 0.8125rem;
	}
	.type.fate {
		background: none;
		box-shadow: inset 0 0 0 1px var(--acc);
		color: var(--acc2);
	}
	.faint {
		margin: 0;
		color: var(--muted);
		font-size: 0.875rem;
	}
</style>
