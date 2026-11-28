import { MultiPolygon, Point, Polygon, Position } from "./types";

/**
 * Even-odd ray casting: counts how many times a horizontal ray from the point
 * crosses the ring's edges. Handles convex and concave rings; holes must be
 * tested separately (see `isPointInPolygon`).
 */
function pointInRing([lng, lat]: Position, ring: Position[]): boolean {
	let inside = false;

	for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
		const [xi, yi] = ring[i];
		const [xj, yj] = ring[j];

		const crosses = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;

		if (crosses) inside = !inside;
	}

	return inside;
}

function pointInPolygonRings(coordinates: Position, rings: Position[][]): boolean {
	if (rings.length === 0) return false;

	if (!pointInRing(coordinates, rings[0])) return false;

	// A point inside any hole of the polygon is outside it
	return !rings.slice(1).some((hole) => pointInRing(coordinates, hole));
}

/**
 * Tests whether a point lies inside a polygon (or any polygon of a multi-polygon),
 * honoring holes via the even-odd rule.
 */
export function isPointInPolygon(point: Point, polygon: Polygon | MultiPolygon): boolean {
	if (polygon.type === "MultiPolygon") return polygon.coordinates.some((rings) => pointInPolygonRings(point.coordinates, rings));

	return pointInPolygonRings(point.coordinates, polygon.coordinates);
}
