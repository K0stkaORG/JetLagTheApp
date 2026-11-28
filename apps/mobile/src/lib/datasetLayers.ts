import { getQuestionsList } from "@/lib/questions";
import type {
	GetDatasetResponse,
	HideAndSeekDatasetInputFormat,
	HideAndSeekGameStateSaveFormat,
	RoundaboutDatasetInputFormat,
} from "@jetlag/shared-types";
import type {
	Feature,
	FeatureCollection,
	MultiPolygon as GeoJSONMultiPolygon,
	Polygon as GeoJSONPolygon,
	Position,
} from "geojson";

export type MapOverlayLayer = {
	id: string;
	label: string;
	/** Polygons render as fill + outline, points as circles (points render on top). */
	kind: "polygon" | "point";
	featureCollection: FeatureCollection;
	/** "fixed" styles with `color`; "feature" reads the per-feature `color` property. */
	colorMode: "fixed" | "feature";
	color?: string;
	defaultVisible: boolean;
	/** Hiding zone centers — tappable to pick a zone during the hiding phase. */
	pickable?: boolean;
	/** Color shown for this layer in the toggle panel (defaults to `color`). */
	swatch?: string;
};

export type MapBounds = { ne: Position; sw: Position };

export const OVERLAY_COLORS = {
	gameArea: "#3b82f6",
	hidingZones: "#fe8019",
	activeHidingZone: "#a855f7",
	hidingSpot: "#ef4444",
	hidingZoneCenters: "#f59e0b",
	startLocation: "#22c55e",
	spawns: "#3b82f6",
} as const;

/** Gruvbox-style palette for question geometry without dataset-provided colors. */
export const QUESTION_PALETTE = [
	"#fe8019",
	"#b8bb26",
	"#83a598",
	"#d3869b",
	"#fabd2f",
	"#ea696c",
	"#8ec07c",
	"#d79921",
	"#458588",
	"#b16286",
] as const;

type GeoJSONGeometry = GeoJSONPolygon | GeoJSONMultiPolygon | { type: "Point"; coordinates: Position };

/** Input game area plus the `allPossibleHidingSpots` field the server adds when parsing. */
type HideAndSeekGameArea = HideAndSeekDatasetInputFormat["gameArea"] & {
	allPossibleHidingSpots?: GeoJSONMultiPolygon;
};

function featureCollection(features: Feature[]): FeatureCollection {
	return { type: "FeatureCollection", features };
}

function geometryFeature(geometry: GeoJSONGeometry, properties: Record<string, unknown> = {}): Feature {
	return { type: "Feature", properties, geometry };
}

function pointFeatures(
	points: { type: "Point"; coordinates: Position }[],
	propertiesFor?: (point: { type: "Point"; coordinates: Position }, index: number) => Record<string, unknown>,
): Feature[] {
	return points.map((point, index) => geometryFeature(point, propertiesFor?.(point, index) ?? {}));
}

function multiPolygonFeatures(
	multiPolygons: { type: "MultiPolygon"; coordinates: number[][][][] }[],
	colors: string[],
): Feature[] {
	return multiPolygons.map((geometry, index) =>
		geometryFeature(geometry as never, { color: colors[index % colors.length] }),
	);
}

function firstFeatureColor(layer: MapOverlayLayer): string {
	const color = layer.featureCollection.features[0]?.properties?.color;
	return typeof color === "string" ? color : "#888888";
}

/** Swatch color shown for a layer in the toggle panel. */
export function getLayerSwatch(layer: MapOverlayLayer): string {
	return layer.swatch ?? layer.color ?? firstFeatureColor(layer);
}

/**
 * Builds the toggleable map overlay layers for a dataset, enriched with live
 * game state (active hiding zone / hiding spot are only ever sent to hiders).
 *
 * `liveState` is the mode-specific `gameState.state` from the socket context.
 */
export function buildOverlayLayers(
	dataset: GetDatasetResponse,
	liveState: Record<string, unknown> | null | undefined,
): MapOverlayLayer[] {
	const data = dataset.data as Record<string, unknown>;

	const gameArea = data.gameArea as HideAndSeekGameArea | undefined;
	if (gameArea) return buildHideAndSeekLayers(dataset, data, gameArea, liveState);

	if (data.startingPoint || data.spawns) {
		return buildRoundaboutLayers(data as unknown as RoundaboutDatasetInputFormat);
	}

	return [];
}

function buildHideAndSeekLayers(
	dataset: GetDatasetResponse,
	data: Record<string, unknown>,
	gameArea: HideAndSeekGameArea,
	liveState: Record<string, unknown> | null | undefined,
): MapOverlayLayer[] {
	const layers: MapOverlayLayer[] = [];

	layers.push({
		id: "game-area",
		label: "Game area",
		kind: "polygon",
		colorMode: "fixed",
		color: OVERLAY_COLORS.gameArea,
		defaultVisible: true,
		featureCollection: featureCollection([geometryFeature(gameArea.polygon as never)]),
	});

	if (gameArea.allPossibleHidingSpots) {
		layers.push({
			id: "hiding-zones",
			label: "Hiding zones",
			kind: "polygon",
			colorMode: "fixed",
			color: OVERLAY_COLORS.hidingZones,
			defaultVisible: true,
			featureCollection: featureCollection([geometryFeature(gameArea.allPossibleHidingSpots as never)]),
		});
	}

	const state = liveState as Partial<HideAndSeekGameStateSaveFormat> | undefined;

	if (state?.hidingZone) {
		layers.push({
			id: "active-hiding-zone",
			label: "Active hiding zone",
			kind: "polygon",
			colorMode: "fixed",
			color: OVERLAY_COLORS.activeHidingZone,
			defaultVisible: true,
			featureCollection: featureCollection([geometryFeature(state.hidingZone as never)]),
		});
	}

	if (state?.hidingSpot) {
		layers.push({
			id: "hiding-spot",
			label: "Hiding spot",
			kind: "point",
			colorMode: "fixed",
			color: OVERLAY_COLORS.hidingSpot,
			defaultVisible: true,
			featureCollection: featureCollection([geometryFeature(state.hidingSpot as never)]),
		});
	}

	layers.push({
		id: "hiding-zone-centers",
		label: "Hiding zone centers",
		kind: "point",
		colorMode: "fixed",
		color: OVERLAY_COLORS.hidingZoneCenters,
		defaultVisible: true,
		pickable: true,
		featureCollection: featureCollection(
			pointFeatures(gameArea.hidingZoneCenters, (_point, index) => ({ centerId: index })),
		),
	});

	layers.push({
		id: "start-location",
		label: "Start location",
		kind: "point",
		colorMode: "fixed",
		color: OVERLAY_COLORS.startLocation,
		defaultVisible: true,
		featureCollection: featureCollection([geometryFeature(gameArea.startLocation as never)]),
	});

	layers.push(...buildQuestionLayers(dataset, data));

	return layers;
}

function buildQuestionLayers(dataset: GetDatasetResponse, data: Record<string, unknown>): MapOverlayLayer[] {
	const layers: MapOverlayLayer[] = [];
	// Handles both the parsed IdMap wire format and raw input format (see getQuestionsList)
	const questions = getQuestionsList(dataset);
	// Raw districts (color + polygon) only exist in the raw input format; on the
	// parsed wire format the district question carries polygons without colors.
	const rawMatching = (data.questions as HideAndSeekDatasetInputFormat["questions"] | undefined)?.matching;

	for (const { id, question } of questions) {
		if (question.type !== "matching") continue;

		if (
			question.subtype === "district" &&
			rawMatching &&
			Array.isArray(rawMatching.districts) &&
			rawMatching.districts.length
		) {
			layers.push({
				id: "districts",
				label: "Districts",
				kind: "polygon",
				colorMode: "feature",
				defaultVisible: true,
				swatch: rawMatching.districts[0]?.color,
				featureCollection: featureCollection(
					rawMatching.districts.map((district) =>
						geometryFeature(district.polygon as never, { color: district.color }),
					),
				),
			});
		} else if (question.subtype === "district" && question.districts.length) {
			layers.push({
				id: "districts",
				label: "Districts",
				kind: "polygon",
				colorMode: "feature",
				defaultVisible: true,
				featureCollection: featureCollection(
					multiPolygonFeatures(
						question.districts.map((polygon) => ({
							type: "MultiPolygon" as const,
							coordinates: [polygon.coordinates],
						})),
						[...QUESTION_PALETTE],
					),
				),
			});
		}

		if (question.subtype === "districtColor") {
			const colors = Object.keys(question.zones);
			layers.push({
				id: "district-color-zones",
				label: "District colors",
				kind: "polygon",
				colorMode: "feature",
				defaultVisible: false,
				swatch: colors[0],
				featureCollection: featureCollection(
					colors.map((color) => geometryFeature(question.zones[color] as never, { color })),
				),
			});
		}

		if (question.subtype === "closest") {
			layers.push({
				id: `closest-${id}`,
				label: question.name,
				kind: "polygon",
				colorMode: "feature",
				defaultVisible: false,
				swatch: QUESTION_PALETTE[0],
				featureCollection: featureCollection(
					multiPolygonFeatures(
						question.voronoi.map((cell) => cell.zone),
						[...QUESTION_PALETTE],
					),
				),
			});
		}
	}

	return layers;
}

function buildRoundaboutLayers(data: RoundaboutDatasetInputFormat): MapOverlayLayer[] {
	const layers: MapOverlayLayer[] = [
		{
			id: "starting-point",
			label: "Starting point",
			kind: "point",
			colorMode: "fixed",
			color: OVERLAY_COLORS.startLocation,
			defaultVisible: true,
			featureCollection: featureCollection([geometryFeature(data.startingPoint as never)]),
		},
	];

	if (data.spawns.length > 0) {
		layers.push({
			id: "spawns",
			label: "Spawn points",
			kind: "point",
			colorMode: "fixed",
			color: OVERLAY_COLORS.spawns,
			defaultVisible: true,
			featureCollection: featureCollection(pointFeatures(data.spawns)),
		});
	}

	return layers;
}

/**
 * Bounding box over the dataset geometry, used to fit the map camera on load.
 */
export function getDatasetBounds(dataset: GetDatasetResponse): MapBounds | null {
	const data = dataset.data as Record<string, unknown>;
	const positions: Position[] = [];

	const gameArea = data.gameArea as HideAndSeekDatasetInputFormat["gameArea"] | undefined;
	if (gameArea) {
		for (const ring of gameArea.polygon.coordinates) positions.push(...ring);
		positions.push(
			gameArea.startLocation.coordinates,
			...gameArea.hidingZoneCenters.map((point) => point.coordinates),
		);
	} else {
		const startingPoint = data.startingPoint as RoundaboutDatasetInputFormat["startingPoint"] | undefined;
		if (startingPoint) positions.push(startingPoint.coordinates);

		const spawns = data.spawns as RoundaboutDatasetInputFormat["spawns"] | undefined;
		if (Array.isArray(spawns)) positions.push(...spawns.map((point) => point.coordinates));
	}

	if (positions.length === 0) return null;

	let minLng = positions[0][0];
	let maxLng = positions[0][0];
	let minLat = positions[0][1];
	let maxLat = positions[0][1];

	for (const [lng, lat] of positions) {
		minLng = Math.min(minLng, lng);
		maxLng = Math.max(maxLng, lng);
		minLat = Math.min(minLat, lat);
		maxLat = Math.max(maxLat, lat);
	}

	return { sw: [minLng, minLat], ne: [maxLng, maxLat] };
}
