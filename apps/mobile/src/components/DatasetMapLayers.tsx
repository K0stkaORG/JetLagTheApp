import { buildOverlayLayers, getLayerSwatch, type MapOverlayLayer } from "@/lib/datasetLayers";
import type { GetDatasetResponse } from "@jetlag/shared-types";
import type { PressEventWithFeatures } from "@maplibre/maplibre-react-native";
import { GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import type { Feature } from "geojson";
import { useMemo } from "react";
import type { NativeSyntheticEvent } from "react-native";

type DatasetMapLayersProps = {
	dataset: GetDatasetResponse;
	/** Mode-specific live game state (`gameState.state`) used for live layers. */
	liveState: Record<string, unknown> | null | undefined;
	/** Ids of the overlay layers currently toggled on. */
	visibleIds: ReadonlySet<string>;
	/** Called when the player taps a hiding zone center feature. */
	onPickHidingZoneCenter?: (centerId: number) => void;
	/** Center id of the currently picked hiding zone, drawn highlighted. */
	pickedCenterId?: number | null;
};

const POINT_RADIUS = 7;
const PICKED_RADIUS = 11;

function polygonLayerView(layer: MapOverlayLayer) {
	const color = layer.colorMode === "fixed" ? layer.color : (["get", "color"] as never);
	return (
		<GeoJSONSource
			key={layer.id}
			id={`overlay-${layer.id}`}
			data={layer.featureCollection}>
			<Layer
				id={`overlay-${layer.id}-fill`}
				type="fill"
				paint={{
					"fill-color": color,
					"fill-opacity": 0.15,
				}}
			/>
			<Layer
				id={`overlay-${layer.id}-outline`}
				type="line"
				paint={{
					"line-color": color,
					"line-width": 2,
				}}
			/>
		</GeoJSONSource>
	);
}

function pointLayerView(layer: MapOverlayLayer) {
	const color = layer.colorMode === "fixed" ? layer.color : (["get", "color"] as never);
	return (
		<GeoJSONSource
			key={layer.id}
			id={`overlay-${layer.id}`}
			data={layer.featureCollection}>
			<Layer
				id={`overlay-${layer.id}-circle`}
				type="circle"
				paint={{
					"circle-radius": POINT_RADIUS,
					"circle-color": color,
					"circle-stroke-color": "#ffffff",
					"circle-stroke-width": 2,
				}}
			/>
		</GeoJSONSource>
	);
}

/**
 * Renders the dataset geometry and live game state as toggleable map layers:
 * polygons (fill + outline) first, points on top of them, and the picked
 * hiding zone center above everything else. Player markers rendered after
 * this component stay topmost.
 */
export default function DatasetMapLayers({
	dataset,
	liveState,
	visibleIds,
	onPickHidingZoneCenter,
	pickedCenterId = null,
}: DatasetMapLayersProps) {
	// liveState changes identity only when the mode state itself changes —
	// position updates touch `gameState.players` and keep the reference stable.
	const layers = useMemo(() => buildOverlayLayers(dataset, liveState), [dataset, liveState]);

	const visibleLayers = layers.filter((layer) => visibleIds.has(layer.id));
	const polygonLayers = visibleLayers.filter((layer) => layer.kind === "polygon");
	const pointLayers = visibleLayers.filter((layer) => layer.kind === "point");

	const centersLayer = layers.find((layer) => layer.id === "hiding-zone-centers");
	const pickedFeature =
		pickedCenterId != null
			? (centersLayer?.featureCollection.features.find(
					(feature) => feature.properties?.centerId === pickedCenterId,
				) ?? null)
			: null;

	const handleCentersPress = (event: NativeSyntheticEvent<PressEventWithFeatures>) => {
		const centerId = event.nativeEvent.features.find(
			(feature: Feature) => typeof feature.properties?.centerId === "number",
		)?.properties?.centerId;

		if (!onPickHidingZoneCenter || typeof centerId !== "number") return;

		// Keep the tap from also reaching the Map-level onPress (hiding spot picking)
		event.stopPropagation();
		onPickHidingZoneCenter(centerId);
	};

	if (visibleLayers.length === 0 && !pickedFeature) return null;

	return (
		<>
			{polygonLayers.map(polygonLayerView)}
			{pointLayers.map((layer) =>
				layer.pickable && onPickHidingZoneCenter ? (
					<GeoJSONSource
						key={layer.id}
						id={`overlay-${layer.id}`}
						data={layer.featureCollection}
						onPress={handleCentersPress}>
						<Layer
							id={`overlay-${layer.id}-circle`}
							type="circle"
							paint={{
								"circle-radius": POINT_RADIUS,
								"circle-color": getLayerSwatch(layer),
								"circle-stroke-color": "#ffffff",
								"circle-stroke-width": 2,
							}}
						/>
					</GeoJSONSource>
				) : (
					pointLayerView(layer)
				),
			)}
			{pickedFeature && (
				<GeoJSONSource
					id="picked-hiding-zone-center"
					data={{ type: "FeatureCollection", features: [pickedFeature] }}>
					<Layer
						id="picked-hiding-zone-center-circle"
						type="circle"
						paint={{
							"circle-radius": PICKED_RADIUS,
							"circle-color": getLayerSwatch(centersLayer!),
							"circle-stroke-color": "#ffffff",
							"circle-stroke-width": 3,
						}}
					/>
				</GeoJSONSource>
			)}
		</>
	);
}
