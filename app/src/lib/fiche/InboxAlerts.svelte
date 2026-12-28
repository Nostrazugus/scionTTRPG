<script lang="ts">
	import { tick } from 'svelte';
	import { slide } from 'svelte/transition';
	import Go from './Go.svelte';
	import { freeSegments } from './rules.ts';
	import type { HealthMark } from './sheet.ts';
	import type { Inbox } from './inbox.svelte.ts';

	/** Ce que le MJ vient d'envoyer : l'XP et les blessures à prendre en compte, et les Conditions pas encore lues. */
	interface Props {
		inbox: Inbox;
		ongoto: (section: string) => void;
	}
	let { inbox, ongoto }: Props = $props();
	/** L'onglet est loin sous l'alerte sur un téléphone. */
	async function read(section: string) {
		ongoto(section);
		await tick();
		document.getElementById('section-panel')?.scrollIntoView({ block: 'start' });
	}
	let busy = $state(false);
	async function take(id: string, amount: number, label: string, add: boolean) {
		busy = true;
		await inbox.take(id, amount, label, add);
		busy = false;
	}
	async function hurt(id: string, mark?: HealthMark) {
		busy = true;
		await inbox.hurt(id, mark);
		busy = false;
	}
</script>

{#if inbox.xp.length || inbox.fresh.length || inbox.hurts.length}
	<ul aria-label="Envoyé par le MJ" aria-live="polite" transition:slide={{ duration: 250 }}>
		{#each inbox.hurts as h (h.id)}
			{const free = $derived(freeSegments(inbox.data, h.sante))}
			<li>
				<p><b class="hurt">{h.sante}</b> {[h.name, h.from && `de la part de ${h.from}`].filter(Boolean).join(', ')}{#if !free.length}<small>Aucune case « {h.sante} » libre. Coche celle qui convient, puis touche « C’est fait ».</small>{/if}</p>
				<div class="acts">
					<button type="button" class="quiet" disabled={busy} onclick={() => hurt(h.id)}>{free.length ? 'Déjà cochée' : 'C’est fait'}</button>
					{#each free as f, i (i)}<button type="button" class="btn" disabled={busy} onclick={() => hurt(h.id, f.mark)}>{free.length > 1 ? `Cocher sur ${f.label}` : 'Cocher la case'}</button>{/each}
				</div>
			</li>
		{/each}
		{#each inbox.fresh as c (c.mj!.id)}
			<li>
				<p><b>Nouvelle Condition</b> {c.name}</p>
				<Go to="conditions" ongoto={read}>Lire</Go>
			</li>
		{/each}
		{#each inbox.xp as x (x.id)}
			<li>
				<p><b>+{x.amount} XP</b> {x.label}</p>
				<div class="acts">
					<button type="button" class="quiet" disabled={busy} onclick={() => take(x.id, x.amount, x.label, false)}>Déjà comptée</button>
					<button type="button" class="btn" disabled={busy} onclick={() => take(x.id, x.amount, x.label, true)}>Ajouter à mon total</button>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		margin: 0;
		padding: 4px 20px;
		list-style: none;
		border: 1px solid color-mix(in srgb, var(--acc) 55%, var(--line));
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--acc) 8%, var(--panel));
	}
	li {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 0 24px;
		min-height: 60px;
		padding-block: 6px;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	p {
		margin: 0;
		line-height: 1.45;
		color: var(--text2);
		overflow-wrap: anywhere;
	}
	b {
		margin-right: 8px;
		font-weight: 600;
		color: var(--acc);
	}
	.hurt {
		color: var(--bad);
	}
	small {
		display: block;
		font-size: 0.875rem;
		color: var(--sub);
	}
	.acts {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 20px;
	}
	.quiet {
		min-height: 44px;
		padding: 0;
		border: 0;
		background: none;
		font-size: 0.9375rem;
		color: var(--sub);
		cursor: pointer;
	}
	.quiet:hover {
		color: var(--text);
	}
</style>
