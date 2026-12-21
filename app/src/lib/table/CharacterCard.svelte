<script lang="ts">
	import { characterName, parentage, RANG_LABELS, type CharacterRow } from '#lib/fiche/types.ts';
	import { deleteCharacter, setCharacterVisible } from '#lib/supabase/tables.ts';
	import { relativeTime } from '#lib/time.ts';

	interface Props {
		row: CharacterRow;
		href: string;
		mine: boolean;
		ownerName?: string;
		ondeleted?: (id: string) => void;
	}
	let { row, href, mine, ownerName, ondeleted }: Props = $props();

	// Valeur de départ seulement : ensuite la case suit les clics (et revient en arrière si la base refuse).
	// svelte-ignore state_referenced_locally
	let visible = $state(!!row.visible);
	let busy = $state(false);
	let error = $state('');
	let confirming = $state(false);

	const d = $derived(row.data ?? {});
	const line = $derived([RANG_LABELS[d.rangTier ?? ''], d.pantheon, parentage(d)].filter(Boolean).join(' · '));

	async function toggle() {
		const wanted = !visible;
		visible = wanted; // affiché tout de suite, annulé si la base refuse
		busy = true;
		error = '';
		try {
			await setCharacterVisible(row.id, wanted);
			row.visible = wanted;
		} catch (e) {
			visible = !wanted;
			error = `Visibilité non modifiée : ${(e as Error).message}`;
		}
		busy = false;
	}

	async function remove() {
		if (!confirming) {
			confirming = true;
			return;
		}
		busy = true;
		error = '';
		try {
			await deleteCharacter(row.id);
			ondeleted?.(row.id);
		} catch (e) {
			error = `Suppression impossible : ${(e as Error).message}`;
			confirming = false;
		}
		busy = false;
	}
</script>

<article class="card surface">
	<a class="main" {href}>
		<span class="ring" aria-hidden="true">{d.legendTotal ?? 0}</span>
		<span class="body">
			<span class="name">{characterName(row)}</span>
			{#if line}<span class="meta">{line}</span>{/if}
			<span class="meta faint">
				{#if ownerName}{ownerName} ·{/if}
				{#if row.updated_at}modifiée {relativeTime(row.updated_at)}{:else}jamais modifiée{/if}
			</span>
		</span>
	</a>

	{#if mine}
		<div class="actions">
			<button
				type="button"
				class={['switch', { on: visible }]}
				role="switch"
				aria-checked={visible}
				disabled={busy}
				title="Visible : les autres joueurs de la table peuvent consulter ce personnage, sans le modifier."
				onclick={toggle}
			>
				<span class="knob" aria-hidden="true"></span>
				{visible ? 'Visible' : 'Masqué'}
			</button>
			<span class="spacer"></span>
			{#if confirming}
				<button type="button" class="ghost" onclick={() => (confirming = false)} disabled={busy}>Annuler</button>
			{/if}
			<button type="button" class={['ghost', { danger: confirming }]} onclick={remove} disabled={busy}>
				{confirming ? 'Supprimer définitivement' : 'Supprimer'}
			</button>
		</div>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</article>

<style>
	.card {
		display: flex;
		flex-direction: column;
		transition:
			transform 0.35s var(--ease-out),
			box-shadow 0.35s,
			border-color 0.35s;
	}
	.card:hover {
		transform: translateY(-3px);
		border-color: color-mix(in srgb, var(--acc) 50%, var(--line));
		box-shadow: 0 18px 40px -12px color-mix(in srgb, var(--acc) 27%, transparent);
	}
	.main {
		display: flex;
		gap: 18px;
		align-items: center;
		padding: 22px;
		color: inherit;
		text-decoration: none;
	}
	.ring {
		width: 64px;
		height: 64px;
		flex-shrink: 0;
		border-radius: 50%;
		border: 1px dashed var(--line2);
		display: grid;
		place-items: center;
		font: 400 26px var(--disp);
		font-variant-numeric: lining-nums;
		color: var(--acc);
	}
	.body {
		display: flex;
		flex-direction: column;
		gap: 4px;
		min-width: 0;
	}
	.name {
		font: 400 24px/1.15 var(--disp);
		color: var(--text);
	}
	.meta {
		font-size: 14px;
		color: var(--sub);
	}
	.faint {
		color: var(--muted);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 8px;
		padding: 10px 16px;
		border-top: 1px solid var(--line);
	}
	.spacer {
		flex: 1;
	}
	button {
		min-height: 44px;
		border-radius: 999px;
		cursor: pointer;
		font-size: 13px;
	}
	button:disabled {
		opacity: 0.6;
		cursor: progress;
	}
	.switch {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding: 0 14px 0 6px;
		border: 1px solid var(--line);
		background: none;
		color: var(--sub);
	}
	.knob {
		position: relative;
		width: 34px;
		height: 20px;
		border-radius: 999px;
		background: var(--dotoff);
		transition: background-color 0.3s;
	}
	.knob::after {
		content: '';
		position: absolute;
		top: 3px;
		left: 3px;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--text2);
		transition: transform 0.35s var(--ease-spring);
	}
	.switch.on {
		color: var(--text);
	}
	.switch.on .knob {
		background: var(--acc);
	}
	.switch.on .knob::after {
		transform: translateX(14px);
		background: var(--onacc);
	}
	.ghost {
		padding: 0 14px;
		border: 1px solid transparent;
		background: none;
		color: var(--muted);
	}
	.ghost:hover {
		color: var(--text);
		border-color: var(--line);
	}
	.ghost.danger {
		color: var(--onacc);
		background: var(--acc);
	}
	.error {
		margin: 0;
		padding: 0 16px 14px;
		font-size: 14px;
		color: var(--acc2);
	}
</style>
