import { distanceMeters, isPointValid, toPoint } from "@jetlag/shared-types";
import { Camera, GeoJSONSource, Layer, Map, type CameraRef, type MapRef } from "@maplibre/maplibre-react-native";
import * as Location from "expo-location";
import { useNetworkState } from "expo-network";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "./Design";
import type { GameMapProps } from "./GameMap";
import MapCameraControls, { type AreaTarget } from "./MapCameraControls";
import { areaBounds } from "./map-camera";
import { visibleMapOverlays } from "./map-overlays";
import { basemapStyle, ONLINE_MAP_STYLE } from "./offline-map-plan";
import { offlineMapStyle } from "./offline-maps";

const locationMaxAge = 30_000;
const locationOptions = { accuracy: Location.Accuracy.High, timeInterval: 3000 };

export default function GameMap({
	players,
	plan,
	mode,
	gameArea = plan?.area,
	possibleArea,
	overlayVisibility,
	bottomOverlay = 0,
	deferInitialCredits = false,
	onCameraMessage,
}: GameMapProps) {
	const { colors, isDark } = useTheme();
	const { isConnected, isInternetReachable } = useNetworkState();
	const baseStyle = offlineMapStyle ?? ONLINE_MAP_STYLE;
	const preferredStyle = basemapStyle(baseStyle, isDark, isConnected === true && isInternetReachable !== false);
	const [load, setLoad] = useState({ preferredStyle, failed: false, fallback: false });
	if (load.preferredStyle !== preferredStyle) {
		setLoad({ preferredStyle, failed: false, fallback: false });
	}
	const mapStyle = load.preferredStyle === preferredStyle && load.fallback ? baseStyle : preferredStyle;
	const darkMap = mapStyle !== baseStyle;
	const areaColor = darkMap ? "#b7a8ff" : "#624be3";
	const [creditsReady, setCreditsReady] = useState(false);
	const creditsShown = useRef(false);
	const [appState, setAppState] = useState(AppState.currentState);
	const [permissionChecked, setPermissionChecked] = useState(false);
	const [centered, setCentered] = useState(false);
	const camera = useRef<CameraRef>(null);
	const map = useRef<MapRef>(null);
	const locating = useRef<number>(null);
	const cameraAction = useRef(0);
	const viewingArea = useRef(false);
	const deviceFix = useRef<Location.LocationObject>(null);
	const insets = useSafeAreaInsets();
	const bottom = insets.bottom + bottomOverlay + 12;
	const right = insets.right + 12;
	const creditsPosition = mode === "full" ? { bottom, left: insets.left + 12 } : { bottom: 8, left: 8 };
	// MapLibre adds the system insets when positioning its compass.
	const compassPosition = { bottom: bottomOverlay + 12 + 48 + 8, right: 12 };
	const gameBounds = useMemo(() => areaBounds(gameArea), [gameArea]);
	const possibleBounds = useMemo(() => areaBounds(possibleArea), [possibleArea]);
	const visible = visibleMapOverlays(overlayVisibility, Boolean(possibleBounds));
	const areas: AreaTarget[] = [
		...(gameBounds ? ["game" as const] : []),
		...(possibleBounds ? ["possible" as const] : []),
	];

	useEffect(() => {
		if (mode !== "full") return;
		const listener = AppState.addEventListener("change", setAppState);
		return () => listener.remove();
	}, [mode]);

	useEffect(() => {
		if (mode !== "full" || (appState !== null && appState !== "active")) return;
		let active = true;
		let subscription: Location.LocationSubscription | undefined;
		async function watch() {
			const permission = await Location.getForegroundPermissionsAsync();
			if (!active) return;
			if (!permission.granted) {
				deviceFix.current = null;
				setCentered(false);
				return;
			}
			const watcher = await Location.watchPositionAsync(locationOptions, (fix) => {
				if (active) deviceFix.current = fix;
			});
			if (active) subscription = watcher;
			else watcher.remove();
		}
		void watch().catch(() => {
			// The camera button can still request a fix and report location errors.
		});
		return () => {
			active = false;
			subscription?.remove();
		};
	}, [mode, appState, permissionChecked]);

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
		if (locating.current === cameraAction.current) return;
		const action = ++cameraAction.current;
		locating.current = action;
		onCameraMessage?.("");
		try {
			let fix = deviceFix.current;
			if (!fix || Date.now() - fix.timestamp > locationMaxAge) {
				const permission = await Location.requestForegroundPermissionsAsync();
				if (!permission.granted) throw new Error("Allow location access to center on your device.");
				setPermissionChecked(true);
				if (cameraAction.current !== action || !map.current) return;
				fix = await Location.getLastKnownPositionAsync({ maxAge: locationMaxAge });
				if (cameraAction.current !== action || !map.current) return;
				if (!fix) {
					onCameraMessage?.("Finding your location…");
					fix = await Location.getCurrentPositionAsync(locationOptions);
				}
			}
			const { coords } = fix;
			if (!deviceFix.current || fix.timestamp >= deviceFix.current.timestamp) deviceFix.current = fix;
			const location = toPoint([coords.longitude, coords.latitude]);
			const view = await map.current?.getViewState();
			if (cameraAction.current !== action || !view || !camera.current) return;
			onCameraMessage?.("");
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
			if (locating.current === action) locating.current = null;
		}
	}
	const initialBounds = plan?.bounds ?? gameBounds;
	const initialBoundsApplied = useRef(Boolean(initialBounds));
	useEffect(() => {
		if (mode !== "full" || !initialBounds || initialBoundsApplied.current) return;
		initialBoundsApplied.current = true;
		if (cameraAction.current === 0)
			camera.current?.fitBounds(initialBounds, { padding: { top: 24, bottom: 24, left: 24, right: 24 } });
	}, [initialBounds, mode]);
	const located = players.filter((player) => isPointValid(player.position.cords));
	const center = located[0]?.position.cords.coordinates;
	const [west, south, east, north] = plan?.bounds ?? [0, 0, 0, 0];

	function showCredits() {
		void map.current?.showAttribution().catch(() => {
			// The map may have been removed before the native command ran.
		});
	}

	useEffect(() => {
		if (!creditsReady || deferInitialCredits || creditsShown.current) return;
		creditsShown.current = true;
		showCredits();
	}, [creditsReady, deferInitialCredits]);

	return (
		<View style={[mode ? styles.fill : styles.frame, { backgroundColor: colors.map }]}>
			<Map
				ref={map}
				logo={false}
				attribution={false}
				compass={mode === "full"}
				compassPosition={mode === "full" ? compassPosition : undefined}
				compassHiddenFacingNorth
				onRegionWillChange={
					mode === "full"
						? ({ nativeEvent }) => {
								if (!nativeEvent.userInteraction) return;
								cameraAction.current += 1;
								viewingArea.current = false;
								if (locating.current) onCameraMessage?.("");
							}
						: undefined
				}
				onRegionDidChange={
					mode === "full"
						? ({ nativeEvent }) => {
								const coords = deviceFix.current?.coords;
								setCentered(
									!viewingArea.current &&
										coords !== undefined &&
										nativeEvent.zoom >= 14 &&
										distanceMeters(
											toPoint([coords.longitude, coords.latitude]),
											toPoint(nativeEvent.center),
										) <= 15,
								);
							}
						: undefined
				}
				style={styles.map}
				androidView="texture"
				dragPan={mode !== "card"}
				touchZoom={mode !== "card"}
				doubleTapZoom={mode !== "card"}
				touchPitch={mode !== "card"}
				touchRotate={mode !== "card"}
				mapStyle={mapStyle}
				onDidFailLoadingMap={() =>
					setLoad({
						preferredStyle,
						fallback: mapStyle !== baseStyle || load.fallback,
						failed: mapStyle === baseStyle,
					})
				}
				onDidFinishLoadingMap={() => {
					setLoad({ ...load, failed: false });
					setCreditsReady(true);
				}}>
				<Camera
					ref={camera}
					initialViewState={
						initialBounds
							? { bounds: initialBounds, padding: { top: 24, bottom: 24, left: 24, right: 24 } }
							: { center: center ?? [0, 20], zoom: center ? 13 : 2 }
					}
				/>
				{visible.gameArea && gameArea && (
					<GeoJSONSource
						id="game-area"
						data={gameArea}>
						<Layer
							type="fill"
							paint={{ "fill-color": areaColor, "fill-opacity": darkMap ? 0.18 : 0.36 }}
						/>
						<Layer
							type="line"
							paint={{ "line-color": areaColor, "line-width": 2 }}
						/>
					</GeoJSONSource>
				)}
				{visible.possibleArea && possibleArea && (
					<GeoJSONSource
						id="possible-hiding-area"
						data={possibleArea}>
						<Layer
							type="fill"
							paint={{ "fill-color": "#e99e22", "fill-opacity": darkMap ? 0.18 : 0.35 }}
						/>
						<Layer
							type="line"
							paint={{ "line-color": darkMap ? "#ffd078" : "#995600", "line-width": 2 }}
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
							paint={{ "line-color": areaColor, "line-width": 2, "line-dasharray": [3, 3] }}
						/>
					</GeoJSONSource>
				)}
				{visible.playerMarkers && (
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
				)}
			</Map>
			{creditsReady && (
				<Pressable
					accessibilityRole="button"
					accessibilityLabel="Map credits"
					onPress={showCredits}
					style={[styles.creditsButton, creditsPosition, { backgroundColor: colors.surface }]}>
					<Text style={[styles.creditsIcon, { color: colors.ink }]}>ⓘ</Text>
				</Pressable>
			)}
			{mode === "full" && (
				<MapCameraControls
					areas={areas}
					primaryTarget={centered && possibleBounds ? "possible" : "location"}
					bottom={bottom}
					right={right}
					onTap={() => void locate("toggle")}
					onSelect={(target) => (target === "location" ? void locate("center") : fit(target))}
				/>
			)}
			{load.failed && <Text style={styles.message}>Could not load the map.</Text>}
		</View>
	);
}

const styles = StyleSheet.create({
	frame: { height: 320, overflow: "hidden", borderRadius: 8 },
	fill: { ...StyleSheet.absoluteFill, overflow: "hidden" },
	map: { flex: 1 },
	creditsButton: {
		position: "absolute",
		width: 44,
		height: 44,
		borderRadius: 22,
		alignItems: "center",
		justifyContent: "center",
	},
	creditsIcon: { fontSize: 23 },
	message: { position: "absolute", top: 8, left: 8, padding: 8, color: "#fff", backgroundColor: "#1e2b42" },
});
