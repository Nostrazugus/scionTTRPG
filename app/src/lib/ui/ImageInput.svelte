<script lang="ts">
	/** Bouton qui ouvre le choix d'une image. */
	interface Props {
		label: string;
		/** Pendant l'envoi. */
		busy?: boolean;
		quiet?: boolean;
		onpick: (file: File) => void;
	}
	let { label, busy = false, quiet = false, onpick }: Props = $props();
	function choose(e: Event & { currentTarget: HTMLInputElement }) {
		const file = e.currentTarget.files?.[0];
		// La même image peut être choisie une seconde fois.
		e.currentTarget.value = '';
		if (file) onpick(file);
	}
</script>

<label class={['btn', { quiet, busy }]}>{busy ? 'Envoi…' : label}<input type="file" accept="image/*" disabled={busy} onchange={choose} /></label>

<style>
	label {
		position: relative;
		display: inline-flex;
		align-items: center;
		cursor: pointer;
	}
	.busy {
		opacity: 0.6;
		cursor: progress;
	}
	input {
		position: absolute;
		inset: 0;
		opacity: 0;
		cursor: inherit;
	}
	label:focus-within {
		outline: 2px solid var(--acc);
		outline-offset: 2px;
	}
</style>
