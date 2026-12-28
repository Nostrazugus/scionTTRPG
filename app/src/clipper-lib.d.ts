/** Le peu qu'on utilise de clipper-lib, livré sans types. */
declare module 'clipper-lib' {
	type Path = { X: number; Y: number }[];
	const lib: {
		Clipper: {
			new (): { AddPaths(paths: Path[], type: number, closed: boolean): boolean; Execute(how: number, out: Path[], subject: number, clip: number): boolean };
			Area(path: Path): number;
			SimplifyPolygon(path: Path, fill: number): Path[];
		};
		PolyType: { ptSubject: number; ptClip: number };
		ClipType: { ctIntersection: number; ctDifference: number };
		PolyFillType: { pftNonZero: number };
	};
	export default lib;
}
