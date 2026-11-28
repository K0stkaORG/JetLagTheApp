import type { MapPlan } from "./offline-map-plan";

type Bounds = MapPlan["bounds"];
export type Coverage = Pick<MapPlan, "bounds" | "minZoom" | "maxZoom"> & { style: string; source?: string };
export type CoveragePack = { id: string; coverage: Coverage };

export function reuseCoverage(target: Coverage, packs: CoveragePack[]) {
	const ids = new Set<string>();
	const missing: Coverage[] = [];
	const compatible = packs.filter(({ coverage }) => coverage.style === target.style && coverage.source === target.source);
	const whole = compatible.find(
		({ coverage }) =>
			coverage.minZoom <= target.minZoom &&
			coverage.maxZoom >= target.maxZoom &&
			coverage.bounds[0] <= target.bounds[0] &&
			coverage.bounds[1] <= target.bounds[1] &&
			coverage.bounds[2] >= target.bounds[2] &&
			coverage.bounds[3] >= target.bounds[3],
	);
	if (whole) return { ids: [whole.id], missing };

	for (let zoom = target.minZoom; zoom <= target.maxZoom; zoom++) {
		let gaps = [target.bounds];
		for (const { id, coverage } of compatible) {
			if (zoom < coverage.minZoom || zoom > coverage.maxZoom) continue;
			gaps = gaps.flatMap((gap) => {
				const pieces = subtract(gap, coverage.bounds);
				if (pieces[0] !== gap) ids.add(id);
				return pieces;
			});
		}
		for (const bounds of gaps) {
			const previous = missing.find(
				(gap) =>
					gap.maxZoom === zoom - 1 && gap.bounds.every((coordinate, index) => coordinate === bounds[index]),
			);
			if (previous) previous.maxZoom = zoom;
			else missing.push({ ...target, bounds, minZoom: zoom, maxZoom: zoom });
		}
	}
	return { ids: [...ids], missing };
}

function subtract(bounds: Bounds, covered: Bounds): Bounds[] {
	const [west, south, east, north] = bounds;
	const left = Math.max(west, covered[0]);
	const bottom = Math.max(south, covered[1]);
	const right = Math.min(east, covered[2]);
	const top = Math.min(north, covered[3]);
	if (left >= right || bottom >= top) return [bounds];
	const pieces: Bounds[] = [
		[west, south, left, north],
		[right, south, east, north],
		[left, south, right, bottom],
		[left, top, right, north],
	];
	return pieces.filter(([x1, y1, x2, y2]) => x1 < x2 && y1 < y2);
}

export function unreferencedPacks(candidates: string[], references: string[][]) {
	const retained = new Set(references.flat());
	return [...new Set(candidates)].filter((id) => !retained.has(id));
}
