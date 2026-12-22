/** Un paragraphe d'un texte du Sheet, et sa place dans ce texte (les liens y sont repérés par position). */
export interface Paragraph {
	start: number;
	text: string;
}

/** Une ligne plus courte est une ligne de détail (« Durée : Indéfinie »), pas un paragraphe. */
const SHORT = 60;

/** Découpe un texte en paragraphes. Une liste à puces reste avec la phrase qui l'annonce. */
export function paragraphs(text: string): Paragraph[] {
	const lines = [...text.matchAll(/[^\n]+/g)].map((m) => ({ start: m.index, end: m.index + m[0].length, text: m[0].trim() })).filter((l) => l.text);
	const out: { start: number; end: number }[] = [];
	lines.forEach((line, i) => {
		const before = lines[i - 1];
		const blank = !!before && text.slice(before.end, line.start).includes('\n\n');
		const bullet = line.text.startsWith('•');
		const after = !!before?.text.startsWith('•');
		const detail = !!before && !blank && !after && before.text.length < SHORT;
		if (before && (bullet || detail)) out[out.length - 1].end = line.end;
		else out.push({ start: line.start, end: line.end });
	});
	return out.map(({ start, end }) => ({ start, text: text.slice(start, end) }));
}
