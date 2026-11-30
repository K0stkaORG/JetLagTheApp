import { StrictPolygon, type GetDatasetResponse, type Polygon } from "@jetlag/shared-types";

export const ONLINE_MAP_STYLE = "https://tiles.openfreemap.org/styles/bright";
export const CONFIGURED_MAP_STYLE = process.env.EXPO_PUBLIC_OFFLINE_MAP_STYLE_URL?.trim();
export const BRIGHT_MAX_TILES = 3000;
export const BRIGHT_MAX_BYTES = 50_000_000;
export const MAP_MARGIN_METERS = 500;
const MERCATOR_LIMIT = 85.05112878;

export type MapPlan = {
	area: Polygon;
	bounds: [number, number, number, number];
	minZoom: number;
	maxZoom: number;
};

export type DatasetMapScope = { server: string; nickname: string; datasetId: number };
export type OfflineMapInfo = {
	plan: MapPlan | null;
	status: "Not downloaded" | "Downloading" | "Ready offline" | "Incomplete";
	percentage?: number;
	version?: number;
};

export function offlineMapStatus(
	info: OfflineMapInfo,
	version: number | undefined,
	plan: MapPlan | null,
	failed = false,
) {
	if (failed && info.status !== "Ready offline") return "Incomplete";
	if (info.status !== "Ready offline" || version === undefined) return info.status;
	const saved = info.plan;
	return version === info.version &&
		plan &&
		saved &&
		plan.minZoom === saved.minZoom &&
		plan.maxZoom === saved.maxZoom &&
		plan.bounds.every((coordinate, index) => coordinate === saved.bounds[index])
		? "Ready offline"
		: "Incomplete";
}

export function datasetGameArea(dataset: GetDatasetResponse): Polygon | null {
	const data = dataset.data;
	if (!data || typeof data !== "object" || !("gameArea" in data)) return null;
	return StrictPolygon.safeParse(data.gameArea?.polygon).data ?? null;
}

export function planOfflineMap(dataset: GetDatasetResponse): MapPlan | null {
	const area = datasetGameArea(dataset);
	if (!area) return null;
	let west = 180,
		east = -180,
		south = MERCATOR_LIMIT,
		north = -MERCATOR_LIMIT;
	for (const ring of area.coordinates) {
		for (const [lon, lat] of ring) {
			if (Math.abs(lon) > 180 || Math.abs(lat) >= MERCATOR_LIMIT) return null;
			west = Math.min(west, lon);
			east = Math.max(east, lon);
			south = Math.min(south, lat);
			north = Math.max(north, lat);
		}
	}
	if (east <= west || north <= south || east - west > 180) return null;
	const latitudeMargin = MAP_MARGIN_METERS / 111_320;
	const longitudeMargin = latitudeMargin / Math.cos((Math.max(Math.abs(south), Math.abs(north)) * Math.PI) / 180);
	const bounds: MapPlan["bounds"] = [
		Math.max(-180, west - longitudeMargin),
		Math.max(-MERCATOR_LIMIT, south - latitudeMargin),
		Math.min(180, east + longitudeMargin),
		Math.min(MERCATOR_LIMIT, north + latitudeMargin),
	];
	const minZoom = 10;
	for (let maxZoom = 15; maxZoom >= minZoom; maxZoom--) {
		let tiles = 0;
		for (let zoom = minZoom; zoom <= maxZoom; zoom++) tiles += countTiles(bounds, zoom);
		if (tiles <= 1500) return { area, bounds, minZoom, maxZoom };
	}
	return null;
}

function countTiles([west, south, east, north]: MapPlan["bounds"], zoom: number) {
	const size = 2 ** zoom;
	const x = (lon: number) => Math.min(size - 1, Math.floor(((lon + 180) / 360) * size));
	const y = (lat: number) => {
		const radians = (lat * Math.PI) / 180;
		const value = Math.floor(((1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2) * size);
		return Math.max(0, Math.min(size - 1, value));
	};
	return (x(east) - x(west) + 1) * (y(south) - y(north) + 1);
}

export type OfflineMapListItem = {
	id: string;
	name: string;
	version: number;
	status: OfflineMapInfo["status"];
	updateStatus?: "Downloading" | "Incomplete";
};

export function basemapStyle(baseStyle: string, dark: boolean, connected: boolean) {
	return dark && connected && baseStyle === ONLINE_MAP_STYLE
		? "https://tiles.openfreemap.org/styles/dark"
		: baseStyle;
}
