<script lang="ts">
	import { AGAIN, outcome, rollDice, threshold, type Die, type Setup } from '#lib/fiche/dice.ts';
	import type { Entry } from './initiative.ts';

	/** Un PNJ, ou un groupe qui partage un emplacement : son résultat se tape, ou se lance. */
	interface Props {
		onadd: (e: Entry) => void;
		onroll: (name: string, dice: Die[], setup: Setup) => void;
		/** PNJ du registre, avec sa réserve d'Initiative. */
		known?: { id: string; name: string; pool: number };
	}
	let { onadd, onroll, known }: Props = $props();
	// Valeurs de départ seulement : le MJ peut les changer.
	// svelte-ignore state_referenced_locally
	let name = $state(known?.name ?? '');
	// svelte-ignore state_referenced_locally
	let pool = $state<number | null>(known?.pool || null);
	let score = $state<number | null>(null);

	function roll() {
		const n = Math.min(40, Math.floor(pool ?? 0));
		const setup: Setup = { pool: n, threshold: threshold(''), again: AGAIN.normal, divine: 0, difficulty: 1, enhancements: 0, complications: 0, momentum: 0, specialty: false };
		const dice = rollDice(n, AGAIN.normal);
		score = outcome(dice, setup).hits;
		onroll(name.trim() || 'PNJ', dice, setup);
	}
	function submit(e: SubmitEvent) {
		e.preventDefault();
		onadd({ id: known?.id, name: name.trim() || 'PNJ', side: 'pnj', shown: false, score: Math.max(0, Math.floor(score ?? 0)) });
		name = '';
		score = null;
	}
</script>

<form onsubmit={submit}>
	<label class="field">PNJ ou groupe <input type="text" maxlength="60" bind:value={name} placeholder="Gardes ×3" autocomplete="off" /></label>
	<div class="line">
		<label class="field">Dés <input type="number" min="1" max="40" inputmode="numeric" bind:value={pool} placeholder="6" /></label>
		<button type="button" class="btn" disabled={!((pool ?? 0) >= 1)} onclick={roll}>Lancer</button>
		<label class="field">Succès <input type="number" min="0" max="99" inputmode="numeric" bind:value={score} placeholder="0" /></label>
		<button class="btn" disabled={score === null}>Ajouter</button>
	</div>
</form>

<style>
	form {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.line {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto;
		align-items: end;
		gap: 8px;
	}
	.field input {
		width: 100%;
		min-width: 0;
	}
	.btn {
		padding-inline: 14px;
	}
	.btn:disabled {
		opacity: 0.45;
		cursor: default;
	}
</style>
