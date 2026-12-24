import { createClient } from '@supabase/supabase-js';

// Mêmes réglages que les pages actuelles (clé publique « anon », protégée par les règles d'accès Supabase).
const SUPABASE_URL = 'https://nlskjszxwipbgosxvjkq.supabase.co';
const SUPABASE_ANON_KEY =
	'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im5sc2tqc3p4d2lwYmdvc3h2amtxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg3ODE0NjEsImV4cCI6MjEwNDM1NzQ2MX0.VFjq8YaaCpVG8OK4DY9lDJw0JkQtBeOoEZhPeCbpz0c';

/** Où supabase-js garde la connexion dans ce navigateur. */
export const SESSION_KEY = `sb-${new URL(SUPABASE_URL).hostname.split('.')[0]}-auth-token`;

/** Une lecture qui échoue en route est retentée deux fois. Sans réseau, l'échec est immédiat : la page le dit tout de suite. */
async function steady(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const reading = !init?.method || init.method === 'GET' || init.method === 'HEAD';
	for (let pause = 400; ; pause *= 3) {
		const last = !reading || pause > 1200;
		try {
			const res = await fetch(input, init);
			// 503, 520 : le serveur se relève.
			if (last || (res.status !== 503 && res.status !== 520)) return res;
		} catch (e) {
			if (last || !navigator.onLine) throw e;
		}
		await new Promise((ok) => setTimeout(ok, pause));
	}
}

/** Client Supabase unique, partagé par toutes les pages. */
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { global: { fetch: steady }, db: { retry: false } });
