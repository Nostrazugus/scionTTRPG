import { isAuthRetryableFetchError, type AuthError, type Session, type User } from '@supabase/supabase-js';
import { resolve } from '$app/paths';
import { dropCopies } from '#lib/fiche/offline.ts';
import { SESSION_KEY, supabase } from './client.ts';
import { accountFailure } from './failure.ts';

/** Page à rouvrir après la connexion Google, qui ramène toujours à l'accueil. */
const RETURN_KEY = 'scion:retour';
/** Table à rejoindre une fois l'e-mail ouvert : son lien s'ouvre dans un autre onglet, parfois des jours après. */
const INVITE_KEY = 'scion:invitation';
const INVITE_MS = 7 * 24 * 3600_000;
/** Ce que dit l'adresse quand on arrive d'un e-mail ou de Google. Lu avant que supabase-js l'efface. */
const arrival = new URLSearchParams(globalThis.location?.hash.slice(1));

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
	/** Arrivé par « Mot de passe oublié ? » : il reste à en choisir un nouveau. */
	renewing = $state(arrival.get('type') === 'recovery');
	/** Le lien reçu par e-mail n'a pas marché. */
	refused = $state(arrival.has('error') ? accountFailure({ code: `${arrival.get('error_code')} ${arrival.get('error')}`, message: arrival.get('error_description') ?? '' }) : '');
	user = $derived<User | null>(this.session?.user ?? null);

	#started = false;

	init() {
		if (this.#started) return;
		this.#started = true;
		if (this.refused) history.replaceState(history.state, '', location.pathname + location.search);
		// La connexion gardée ici sert tout de suite ; Supabase la confirme ou la ferme juste après.
		if (!arrival.has('access_token')) {
			this.session = savedSession();
			this.ready = !!this.session;
		}
		const set = (session: Session | null) => {
			// Même connexion, même compte : rien ne se recharge.
			if (session?.access_token !== this.session?.access_token || session?.user.updated_at !== this.session?.user.updated_at) this.session = session;
			this.ready = true;
		};
		const check = () =>
			supabase.auth.getSession().then(({ data, error }) =>
				// Renouvellement impossible faute de réseau : la connexion n'est pas perdue pour autant.
				set(data.session ?? (error && isAuthRetryableFetchError(error) ? savedSession() : null))
			);
		void check();
		addEventListener('online', () => void check());
		supabase.auth.onAuthStateChange((event, session) => {
			if (event === 'PASSWORD_RECOVERY') this.renewing = true;
			// Sans connexion au démarrage, c'est getSession qui dit pourquoi.
			if (event !== 'INITIAL_SESSION' || session) set(session);
		});
	}

	/** Nom affiché : pseudo choisi sur le site, sinon nom Google, sinon début de l'e-mail. */
	get displayName(): string {
		const u = this.user;
		if (!u) return '';
		const meta = u.user_metadata ?? {};
		return meta.display_name || meta.full_name || meta.name || (u.email ? u.email.split('@')[0] : 'Joueur');
	}

	/* Chaque geste échoue avec une phrase à montrer telle quelle. */
	async signIn(email: string, password: string) {
		ensure(await supabase.auth.signInWithPassword({ email, password }));
	}

	/** Vrai si le compte attend encore d'être confirmé par e-mail. */
	async signUp(email: string, password: string, invite: string): Promise<boolean> {
		keepInvite(invite);
		const res = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: home(invite) } });
		ensure(res);
		// Supabase ne dit pas qu'un compte existe déjà : il n'y met simplement aucune identité.
		if (res.data.user?.identities?.length === 0) throw new Error(accountFailure({ message: '', code: 'user_already_exists' }));
		return !res.data.session;
	}

	/** Envoie un e-mail dont le lien ouvre une page pour choisir un nouveau mot de passe. */
	async forgot(email: string, invite: string) {
		keepInvite(invite);
		ensure(await supabase.auth.resetPasswordForEmail(email, { redirectTo: home(invite) }));
	}
	async renew(password: string) {
		ensure(await supabase.auth.updateUser({ password }));
		this.renewing = false;
	}

	async signInWithGoogle() {
		const { pathname, search, hash } = window.location;
		try {
			sessionStorage.setItem(RETURN_KEY, pathname + search + hash);
		} catch {
			/* stockage indisponible : on arrive sur l'accueil */
		}
		ensure(await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() } }));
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

	/** Invitation à suivre après un e-mail, une seule fois. */
	takeInvite(): string {
		try {
			const kept = JSON.parse(localStorage.getItem(INVITE_KEY) ?? 'null') as { code: string; at: number } | null;
			localStorage.removeItem(INVITE_KEY);
			return kept && Date.now() - kept.at < INVITE_MS ? kept.code : '';
		} catch {
			return '';
		}
	}

	async signOut() {
		await supabase.auth.signOut();
		dropCopies();
	}
}

const home = (invite = '') => `${location.origin}${resolve('/')}${invite && `?join=${encodeURIComponent(invite)}`}`;
function ensure({ error }: { error: AuthError | null }) {
	if (error) throw new Error(accountFailure(error));
}
function keepInvite(code: string) {
	if (!code) return;
	try {
		localStorage.setItem(INVITE_KEY, JSON.stringify({ code, at: Date.now() }));
	} catch {
		/* stockage indisponible : le lien de l'e-mail porte aussi l'invitation */
	}
}

export const auth = new AuthState();
