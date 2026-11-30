import type { MultiPolygon, Polygon } from "@jetlag/shared-types";

export function areaBounds(area: Polygon | MultiPolygon | null | undefined): [number, number, number, number] | null {
	if (!area) return null;
	let west = Infinity;
	let south = Infinity;
	let east = -Infinity;
	let north = -Infinity;
	for (const polygon of area.type === "Polygon" ? [area.coordinates] : area.coordinates) {
		for (const ring of polygon) {
			for (const [longitude, latitude] of ring) {
				west = Math.min(west, longitude);
				south = Math.min(south, latitude);
				east = Math.max(east, longitude);
				north = Math.max(north, latitude);
			}
		}
	}
	return west < east && south < north ? [west, south, east, north] : null;
}
