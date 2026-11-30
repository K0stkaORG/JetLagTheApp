import { isPointValid, type JoinGameDataPacket } from "@jetlag/shared-types";
import { Camera, GeoJSONSource, Layer, Map } from "@maplibre/maplibre-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ONLINE_MAP_STYLE, type MapPlan } from "./offline-map-plan";
import { offlineMapStyle } from "./offline-maps";

export default function GameMap({
	players,
	plan,
	mode,
}: {
	players: JoinGameDataPacket["players"];
	plan?: MapPlan | null;
	mode?: "card" | "full";
}) {
	const [failed, setFailed] = useState(false);
	const located = players.filter((player) => isPointValid(player.position.cords));
	const center = located[0]?.position.cords.coordinates;
	const [west, south, east, north] = plan?.bounds ?? [0, 0, 0, 0];

	return (
		<View style={mode ? styles.fill : styles.frame}>
			<Map
				style={styles.map}
				androidView={mode ? "texture" : "surface"}
				dragPan={mode !== "card"}
				touchZoom={mode !== "card"}
				doubleTapZoom={mode !== "card"}
				touchPitch={mode !== "card"}
				touchRotate={mode !== "card"}
				mapStyle={offlineMapStyle ?? ONLINE_MAP_STYLE}
				onDidFailLoadingMap={() => setFailed(true)}
				onDidFinishLoadingMap={() => setFailed(false)}>
				<Camera
					initialViewState={
						plan
							? { bounds: plan.bounds, padding: { top: 24, bottom: 24, left: 24, right: 24 } }
							: { center: center ?? [0, 20], zoom: center ? 13 : 2 }
					}
				/>
				{plan && (
					<GeoJSONSource
						id="game-area"
						data={plan.area}>
						<Layer
							type="fill"
							paint={{ "fill-color": "#624be3", "fill-opacity": 0.36 }}
						/>
						<Layer
							type="line"
							paint={{ "line-color": "#624be3", "line-width": 2 }}
						/>
					</GeoJSONSource>
				)}
				{plan && !mode && (
					<GeoJSONSource
						id="offline-coverage"
						data={{
							type: "Polygon",
							coordinates: [
								[
									[west, south],
									[east, south],
									[east, north],
									[west, north],
									[west, south],
								],
							],
						}}>
						<Layer
							type="line"
							paint={{ "line-color": "#624be3", "line-width": 2, "line-dasharray": [3, 3] }}
						/>
					</GeoJSONSource>
				)}
				<GeoJSONSource
					id="players"
					data={{
						type: "FeatureCollection",
						features: located.map((player) => ({
							type: "Feature",
							id: player.id,
							geometry: player.position.cords,
							properties: { nickname: player.nickname },
						})),
					}}>
					<Layer
						type="circle"
						paint={{
							"circle-radius": 7,
							"circle-color": "#624be3",
							"circle-stroke-width": 2,
							"circle-stroke-color": "#fff",
						}}
					/>
				</GeoJSONSource>
			</Map>
			{failed && <Text style={styles.message}>Could not load the map.</Text>}
		</View>
	);
}

const styles = StyleSheet.create({
	frame: { height: 320, overflow: "hidden", borderRadius: 8 },
	fill: { ...StyleSheet.absoluteFill, overflow: "hidden" },
	map: { flex: 1 },
	message: { position: "absolute", top: 8, left: 8, padding: 8, color: "#fff", backgroundColor: "#1e2b42" },
});
