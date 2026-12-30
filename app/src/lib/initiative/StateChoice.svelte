<script lang="ts">
	import { tell, type Fighter, type Track } from './initiative.ts';

	/** Pour le MJ : montrer aux joueurs l'état d'un adversaire, ou de tous. Rien pour qui n'a pas de cases de santé. */
	interface Props {
		track: Track;
		/** État de chaque PNJ du registre. */
		states: Map<string, string>;
		/** Sans lui : tous les adversaires. */
		who?: Fighter;
		onchange: (t: Track) => void;
	}
	let { track, states, who, onchange }: Props = $props();
	const foes = $derived(track.fighters.filter((f) => f.side === 'pnj' && states.get(f.id)));
	const all = $derived(foes.every((f) => f.state !== undefined));
	const set = (list: Fighter[], on: boolean) => onchange(tell(track, new Map(list.map((f) => [f.id, on ? states.get(f.id)! : null]))));
</script>

{#if !who}
	{#if foes.length > 1}<button type="button" class="btn quiet" onclick={() => set(foes, !all)}>{all ? 'Cacher l’état de tous' : 'Montrer l’état de tous'}</button>{/if}
{:else if foes.includes(who)}
	<label><input type="checkbox" checked={who.state !== undefined} onchange={(e) => set([who], e.currentTarget.checked)} /> Montrer son état aux joueurs</label>
{/if}

<style>
	label {
		display: flex;
		align-items: center;
		gap: 12px;
		min-height: 44px;
		font-size: 0.9375rem;
		color: var(--text2);
		cursor: pointer;
	}
	input {
		width: 22px;
		height: 22px;
		margin: 0;
		accent-color: var(--acc);
	}
</style>
