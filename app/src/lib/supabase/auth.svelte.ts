import { isAuthRetryableFetchError, type Session, type User } from '@supabase/supabase-js';
import { resolve } from '$app/paths';
import { dropCopies } from '#lib/fiche/offline.ts';
import { SESSION_KEY, supabase } from './client.ts';

/** Page à rouvrir après la connexion Google, qui ramène toujours à l'accueil. */
const RETURN_KEY = 'scion:retour';

/** Connexion gardée ici, même périmée : sans réseau, elle dit encore qui lit, sans donner accès à rien en ligne. */
function savedSession(): Session | null {
	try {
		const saved = JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null') as Session | null;
		return saved?.user?.id ? saved : null;
	} catch {
		return null;
	}
}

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
		const check = () =>
			supabase.auth.getSession().then(({ data, error }) => {
				// Renouvellement impossible faute de réseau : la connexion n'est pas perdue pour autant.
				this.session = data.session ?? (error && isAuthRetryableFetchError(error) ? savedSession() : null);
				this.ready = true;
			});
		if (!navigator.onLine) {
			this.session = savedSession();
			this.ready = !!this.session;
		}
		void check();
		addEventListener('online', () => void check());
		supabase.auth.onAuthStateChange((event, session) => {
			// Sans connexion au démarrage, c'est getSession qui dit pourquoi.
			if (event === 'INITIAL_SESSION' && !session) return;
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
		dropCopies();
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
