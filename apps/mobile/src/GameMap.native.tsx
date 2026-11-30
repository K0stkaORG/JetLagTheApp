import { distanceMeters, isPointValid, toPoint } from "@jetlag/shared-types";
import { Camera, GeoJSONSource, Layer, Map, type CameraRef, type MapRef } from "@maplibre/maplibre-react-native";
import * as Location from "expo-location";
import { useMemo, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { GameMapProps } from "./GameMap";
import MapCameraControls, { type AreaTarget } from "./MapCameraControls";
import { areaBounds } from "./map-camera";
import { ONLINE_MAP_STYLE } from "./offline-map-plan";
import { offlineMapStyle } from "./offline-maps";

export default function GameMap({
	players,
	plan,
	mode,
	gameArea = plan?.area,
	possibleArea,
	bottomOverlay = 0,
	onCameraMessage,
}: GameMapProps) {
	const [failed, setFailed] = useState(false);
	const [bearing, setBearing] = useState(0);
	const [centered, setCentered] = useState(false);
	const camera = useRef<CameraRef>(null);
	const map = useRef<MapRef>(null);
	const locating = useRef(false);
	const cameraAction = useRef(0);
	const viewingArea = useRef(false);
	const deviceLocation = useRef<ReturnType<typeof toPoint>>(null);
	const insets = useSafeAreaInsets();
	const bottom = insets.bottom + bottomOverlay + 12;
	const right = insets.right + 12;
	const gameBounds = useMemo(() => areaBounds(gameArea), [gameArea]);
	const possibleBounds = useMemo(() => areaBounds(possibleArea), [possibleArea]);
	const areas: AreaTarget[] = [
		...(gameBounds ? ["game" as const] : []),
		...(possibleBounds ? ["possible" as const] : []),
	];

	function fit(target: AreaTarget) {
		const bounds = target === "game" ? gameBounds : possibleBounds;
		if (!bounds) return;
		cameraAction.current += 1;
		onCameraMessage?.("");
		viewingArea.current = true;
		setCentered(false);
		camera.current?.fitBounds(bounds, {
			bearing: 0,
			pitch: 0,
			padding: { top: insets.top + 64, bottom: bottom + 56, left: insets.left + 20, right: right + 56 },
			duration: 350,
		});
	}

	async function locate(actionType: "toggle" | "center") {
		if (actionType === "toggle" && centered && possibleBounds) {
			fit("possible");
			return;
		}
		if (locating.current) return;
		locating.current = true;
		const action = ++cameraAction.current;
		onCameraMessage?.("");
		try {
			const permission = await Location.requestForegroundPermissionsAsync();
			if (!permission.granted) throw new Error("Allow location access to center on your device.");
			const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
			const location = toPoint([coords.longitude, coords.latitude]);
			const view = await map.current?.getViewState();
			if (cameraAction.current !== action || !view || !camera.current) return;
			deviceLocation.current = location;
			if (
				actionType === "toggle" &&
				possibleBounds &&
				!viewingArea.current &&
				view.zoom >= 14 &&
				distanceMeters(location, toPoint(view.center)) <= 15
			) {
				fit("possible");
				return;
			}
			viewingArea.current = false;
			setCentered(true);
			camera.current.easeTo({
				center: location.coordinates,
				padding: { top: 0, bottom: 0, left: 0, right: 0 },
				zoom: Math.max(view.zoom, 14),
				duration: 350,
			});
		} catch (error) {
			if (map.current && cameraAction.current === action)
				onCameraMessage?.(error instanceof Error ? error.message : "Could not read your position.");
		} finally {
			locating.current = false;
		}
	}
	const initialBounds = plan?.bounds ?? gameBounds;
	const located = players.filter((player) => isPointValid(player.position.cords));
	const center = located[0]?.position.cords.coordinates;
	const [west, south, east, north] = plan?.bounds ?? [0, 0, 0, 0];

	return (
		<View style={mode ? styles.fill : styles.frame}>
			<Map
				ref={map}
				onRegionDidChange={
					mode === "full"
						? ({ nativeEvent }) => {
								setBearing(nativeEvent.bearing);
								if (nativeEvent.userInteraction) viewingArea.current = false;
								setCentered(
									!viewingArea.current &&
										deviceLocation.current !== null &&
										nativeEvent.zoom >= 14 &&
										distanceMeters(deviceLocation.current, toPoint(nativeEvent.center)) <= 15,
								);
							}
						: undefined
				}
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
					ref={camera}
					initialViewState={
						initialBounds
							? { bounds: initialBounds, padding: { top: 24, bottom: 24, left: 24, right: 24 } }
							: { center: center ?? [0, 20], zoom: center ? 13 : 2 }
					}
				/>
				{gameArea && (
					<GeoJSONSource
						id="game-area"
						data={gameArea}>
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
				{possibleBounds && possibleArea && (
					<GeoJSONSource
						id="possible-hiding-area"
						data={possibleArea}>
						<Layer
							type="fill"
							paint={{ "fill-color": "#e99e22", "fill-opacity": 0.35 }}
						/>
						<Layer
							type="line"
							paint={{ "line-color": "#995600", "line-width": 2 }}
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
			{mode === "full" && (
				<MapCameraControls
					areas={areas}
					primaryTarget={centered && possibleBounds ? "possible" : "location"}
					bottom={bottom}
					right={right}
					bearing={bearing}
					onNorth={() => camera.current?.setStop({ bearing: 0, duration: 250 })}
					onTap={() => void locate("toggle")}
					onSelect={(target) => (target === "location" ? void locate("center") : fit(target))}
				/>
			)}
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
