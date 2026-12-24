/** Une erreur telle que Supabase la renvoie. */
export interface Refusal {
	message: string;
	code?: string | null;
}

export const OFFLINE = 'pas de connexion. Réessaie quand le réseau revient';
const BUSY = 'le serveur ne répond pas. Réessaie dans un instant';

/** Messages d'origine, en anglais, et ce qu'on en dit. Lus dans « code message ». */
const RULES: [RegExp, string][] = [
	[/failed to fetch|networkerror|load failed|network request failed|fetch failed/i, OFFLINE],
	[/PGRST30\d|jwt|refresh token/i, 'ta connexion a expiré. Reconnecte-toi'],
	[/row-level security|permission denied|not authorized|unauthorized/i, 'tu n’as pas le droit de faire ça'],
	[/PGRST00\d|timeout|timed out|bad gateway|service unavailable|upstream|<html|<!doctype/i, BUSY],
	[/violates foreign key/i, 'l’élément a été supprimé entre-temps'],
	[/duplicate key/i, 'ça existe déjà'],
	[/violates check constraint|value too long/i, 'texte trop long, ou valeur refusée'],
	[/maximum allowed size|too large/i, 'le fichier est trop lourd'],
	[/mime type/i, 'ce type de fichier n’est pas accepté'],
	[/rate limit|too many requests/i, 'trop d’essais d’affilée. Attends une minute']
];
/** Codes des refus écrits en français dans nos scripts SQL. */
const OURS = ['42501', '23503', '22023', 'P0001'];

/** Ce qui s'est passé et quoi faire, en français, à placer après « Non enregistré : ». Sans point final. */
export function french({ message, code }: Refusal): string {
	const known = RULES.find(([r]) => r.test(`${code ?? ''} ${message}`));
	if (known) return known[1];
	const text = message.trim().replace(/\.$/, '');
	if (OURS.includes(code ?? '')) return text[0].toLowerCase() + text.slice(1);
	return text ? `erreur du serveur (${text})` : BUSY;
}

/** Table, colonne, lien ou fonction inconnus : un script Supabase n'a pas été lancé. */
export const missing = (e: Refusal) => /^(PGRST20[0245]|42P01|42703)$/.test(e.code ?? '');

/** `script` : « des versions », pour dire lequel manque. */
export const failure = (e: Refusal, script = '') => new Error(script && missing(e) ? `le script Supabase ${script} n’a pas encore été lancé` : french(e));

/** En phrase : majuscule au début, point à la fin. */
export const sentence = (text: string) => text && text[0].toUpperCase() + text.slice(1) + (/[.!?…]$/.test(text) ? '' : '.');

/** Pour ouvrir une page : sans réseau, on le dit tout de suite au lieu d'attendre l'échec. */
export const connected = <T>(job: () => Promise<T>): Promise<T> => (navigator.onLine ? job() : Promise.reject(new Error(OFFLINE)));

/** Messages de la connexion et des comptes. */
const ACCOUNT: [RegExp, string][] = [
	[/otp_expired|invalid or has expired/i, 'Ce lien a expiré, ou il a déjà servi. Demandes-en un autre.'],
	[/access_denied/i, 'Connexion annulée. Réessaie.'],
	[/invalid.login.credentials|invalid_credentials/i, 'E-mail ou mot de passe incorrect.'],
	[/email.not.confirmed/i, 'Adresse pas encore confirmée : clique sur le lien reçu par e-mail (regarde aussi dans les indésirables).'],
	[/already.(been )?registered|user_already_exists|email_exists/i, 'Un compte existe déjà avec cette adresse : connecte-toi.'],
	[/different from the old|same_password/i, 'C’est déjà ton mot de passe. Choisis-en un autre.'],
	[/password.should|weak_password/i, 'Mot de passe trop simple.'],
	[/email_address_invalid|validate email|invalid format|email.* is invalid/i, 'Cette adresse e-mail n’est pas valable. Vérifie qu’elle est entière, comme « prenom@exemple.fr ».'],
	[/email.address.not.authorized|cannot be used as it is not authorized/i, 'Le site ne peut pas encore écrire à cette adresse. Préviens ton MJ.'],
	[/only request this after/i, 'Un e-mail vient déjà de partir. Attends une minute avant d’en demander un autre.'],
	[/email.*rate.limit/i, 'Trop d’e-mails sont partis depuis une heure. Réessaie plus tard.'],
	[/signup_disabled|signups not allowed/i, 'La création de compte est fermée. Préviens ton MJ.'],
	[/user_banned|user is banned/i, 'Ce compte est bloqué. Préviens ton MJ.']
];
/** Phrase entière, à montrer telle quelle. */
export function accountFailure(e: Refusal): string {
	const text = `${e.code ?? ''} ${e.message}`;
	const least = /at least (\d+) characters/i.exec(text);
	if (least) return `Mot de passe trop court : ${least[1]} caractères au moins.`;
	return ACCOUNT.find(([r]) => r.test(text))?.[1] ?? sentence(french(e));
}
