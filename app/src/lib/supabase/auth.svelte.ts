import type { Session, User } from '@supabase/supabase-js';
import { resolve } from '$app/paths';
import { supabase } from './client.ts';

/** Page à rouvrir après la connexion Google, qui ramène toujours à l'accueil. */
const RETURN_KEY = 'scion:retour';

/**
 * Connexion : e-mail + mot de passe, ou Google.
 * Mêmes comptes, mêmes données. Aucune liste d'adresses ici.
 */
class AuthState {
	session = $state<Session | null>(null);
	ready = $state(false);
	user = $derived<User | null>(this.session?.user ?? null);

	#started = false;

	init() {
		if (this.#started) return;
		this.#started = true;
		supabase.auth.getSession().then(({ data }) => {
			this.session = data.session;
			this.ready = true;
		});
		supabase.auth.onAuthStateChange((_event, session) => {
			this.session = session;
			this.ready = true;
		});
	}

	/** Nom affiché : pseudo choisi sur le site, sinon nom Google, sinon début de l'e-mail. */
	get displayName(): string {
		const u = this.user;
		if (!u) return '';
		const meta = u.user_metadata ?? {};
		return meta.display_name || meta.full_name || meta.name || (u.email ? u.email.split('@')[0] : 'Joueur');
	}

	async signIn(email: string, password: string) {
		const { error } = await supabase.auth.signInWithPassword({ email, password });
		return error ? traduire(error.message) : null;
	}

	async signUp(email: string, password: string) {
		const { data, error } = await supabase.auth.signUp({ email, password });
		if (error) return traduire(error.message);
		if (!data.session) return 'Compte créé : confirme-le depuis ta boîte mail, puis reviens te connecter.';
		return null;
	}

	async signInWithGoogle() {
		const { origin, pathname, search, hash } = window.location;
		const redirectTo = origin + resolve('/');
		try {
			sessionStorage.setItem(RETURN_KEY, pathname + search + hash);
		} catch {
			/* stockage indisponible : on arrive sur l'accueil */
		}
		const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo } });
		return error ? traduire(error.message) : null;
	}

	/** Adresse quittée pour se connecter avec Google, une seule fois. */
	takeReturn(): string | null {
		try {
			const to = sessionStorage.getItem(RETURN_KEY);
			sessionStorage.removeItem(RETURN_KEY);
			return to?.startsWith(resolve('/')) && to !== resolve('/') ? to : null;
		} catch {
			return null;
		}
	}

	async signOut() {
		await supabase.auth.signOut();
	}
}

function traduire(message: string): string {
	if (/invalid login credentials/i.test(message)) return 'E-mail ou mot de passe incorrect.';
	if (/email not confirmed/i.test(message)) return 'Adresse pas encore confirmée : regarde ta boîte mail.';
	if (/already registered/i.test(message)) return 'Un compte existe déjà avec cette adresse.';
	if (/password should be at least/i.test(message)) return 'Mot de passe trop court (6 caractères minimum).';
	return message;
}

export const auth = new AuthState();
