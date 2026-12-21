const rtf = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
	['year', 365 * 24 * 3600],
	['month', 30 * 24 * 3600],
	['week', 7 * 24 * 3600],
	['day', 24 * 3600],
	['hour', 3600],
	['minute', 60]
];

/** « il y a 2 heures », « hier », « à l'instant »… */
export function relativeTime(iso: string | null | undefined): string {
	if (!iso) return '';
	const seconds = (new Date(iso).getTime() - Date.now()) / 1000;
	for (const [unit, size] of STEPS) {
		if (Math.abs(seconds) >= size) return rtf.format(Math.round(seconds / size), unit);
	}
	return 'à l’instant';
}
