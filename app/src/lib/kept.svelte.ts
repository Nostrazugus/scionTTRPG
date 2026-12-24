const PREFIX = 'scion-en-cours ';
const held = new Map<string, object>();

/**
 * Une saisie en cours, gardée dans ce navigateur tant qu'elle n'est ni envoyée ni vidée : fermer sa fenêtre,
 * changer de page ou recharger ne la perd pas. À appeler à l'ouverture d'un composant.
 */
export function keep<T extends object>(key: string, blank: T): T {
	const known = held.get(key) as T | undefined;
	if (known) return known;
	let saved: Partial<T> = {};
	try {
		saved = JSON.parse(localStorage.getItem(PREFIX + key) ?? '{}') ?? {};
	} catch {
		// Rien de lisible : on repart de zéro.
	}
	const empty = JSON.stringify(blank);
	const made: T = $state({ ...blank, ...saved });
	$effect.root(() => {
		$effect(() => {
			const now = JSON.stringify(made);
			try {
				if (now === empty) localStorage.removeItem(PREFIX + key);
				else localStorage.setItem(PREFIX + key, now);
			} catch {
				// Navigation privée ou navigateur plein : gardé le temps de la visite.
			}
		});
	});
	held.set(key, made);
	return made;
}
