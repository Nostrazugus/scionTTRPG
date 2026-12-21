<script lang="ts">
	import { auth } from '#lib/supabase/auth.svelte.ts';
</script>

<div class="user">
	<span class="name">{auth.displayName}</span>
	<button type="button" onclick={() => auth.signOut()}>Se déconnecter</button>
</div>

<style>
	.user {
		display: flex;
		align-items: center;
		gap: 12px;
		font-size: 13px;
		color: var(--sub);
	}
	.name {
		color: var(--text2);
	}
	button {
		min-height: 44px;
		padding: 0 14px;
		border-radius: 999px;
		border: 1px solid var(--line);
		background: none;
		color: var(--sub);
		cursor: pointer;
		font-size: 13px;
	}
	button:hover {
		color: var(--text);
	}
</style>
