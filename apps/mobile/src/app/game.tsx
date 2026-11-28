import { CardShelf } from "@/components/CardShelf";
import { DatasetLayersPanel } from "@/components/DatasetLayersPanel";
import DatasetMapLayers from "@/components/DatasetMapLayers";
import { FloatingPressable, floatingSurface } from "@/components/floating";
import GameTime from "@/components/GameTime";
import Map, { type MapPressEvent } from "@/components/map";
import { PickConfirmSheet, type PickConfirmSheetResult } from "@/components/PickConfirmSheet";
import { DEFAULT_STYLE } from "@/constants/map";
import { useAuth } from "@/context/AuthContext";
import { useSocket } from "@/context/SocketContext";
import { useTheme } from "@/hooks/use-theme";
import { resolveCards } from "@/lib/cards";
import { buildOverlayLayers, getDatasetBounds, OVERLAY_COLORS } from "@/lib/datasetLayers";
import { getTeam } from "@/lib/questions";
import { Storage } from "@/lib/storage";
import type { Point, TimelinePhase } from "@jetlag/shared-types";
import { GeoJSONSource, Layer } from "@maplibre/maplibre-react-native";
import { useRouter } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, {
	cancelAnimation,
	createAnimatedComponent,
	FadeInDown,
	FadeOutUp,
	useAnimatedStyle,
	useSharedValue,
	withRepeat,
	withTiming,
} from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const phaseColors: Record<TimelinePhase, string> = {
	"not-started": "#888888",
	"in-progress": "#22c55e",
	paused: "#f59e0b",
	ended: "#ef4444",
};

const AnimatedScrollView = createAnimatedComponent(ScrollView);

const PANEL_ENTERING = FadeInDown.duration(220);
const PANEL_EXITING = FadeOutUp.duration(150);

/** Phase indicator dot; gently pulses while the game is running. */
function PhaseDot({ color, pulsing, style }: { color: string; pulsing: boolean; style?: StyleProp<ViewStyle> }) {
	const opacity = useSharedValue(1);

	useEffect(() => {
		if (pulsing) {
			opacity.value = withRepeat(withTiming(0.35, { duration: 900 }), -1, true);
		} else {
			cancelAnimation(opacity);
			opacity.value = withTiming(1, { duration: 150 });
		}
	}, [pulsing, opacity]);

	const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

	return <Animated.View style={[style, { backgroundColor: color }, animatedStyle]} />;
}

function formatNotificationTime(timestamp: number): string {
	const date = new Date(timestamp);
	return `${date.getHours().toString().padStart(2, "0")}:${date.getMinutes().toString().padStart(2, "0")}:${date.getSeconds().toString().padStart(2, "0")}`;
}

type FloatingPanel = "info" | "layers" | null;

type LayerOverrides = Record<string, boolean>;

/** Content of the pick confirmation bottom sheet; null hides the sheet. */
type PickSheetState = {
	title: string;
	message?: string;
	confirmLabel: string;
	/** Confirm button color; defaults to the sheet's green. */
	accentColor?: string;
	onConfirm: () => void;
	/** Extra cleanup when the sheet is dismissed without confirming. */
	onDismiss?: () => void;
};

export default function GameScreen() {
	const { lobby, datasets, user, activeGameId } = useAuth();
	const router = useRouter();
	const {
		status: socketStatus,
		error: socketError,
		gameState,
		notifications,
		locationStatus,
		locationError,
		emit,
		hidingZoneGPSCheckFailed,
		clearHidingZoneGPSCheckFailed,
		hidingSpotGPSCheckFailed,
		clearHidingSpotGPSCheckFailed,
	} = useSocket();
	const theme = useTheme();
	const styles = useMemo(() => createStyles(theme), [theme]);
	const insets = useSafeAreaInsets();
	const [openPanel, setOpenPanel] = useState<FloatingPanel>(null);
	/** Per-layer visibility overrides; null until loaded from storage. */
	const [layerOverrides, setLayerOverrides] = useState<LayerOverrides | null>(null);
	/** Hiding zone center awaiting confirmation (hiders, hiding phase). */
	const [pendingCenterId, setPendingCenterId] = useState<number | null>(null);
	/** Center id of the last pick attempt, used to correlate GPSCheckFailed events. */
	const [attemptedCenterId, setAttemptedCenterId] = useState<number | null>(null);
	/** Hiding spot awaiting confirmation (hiders, hiding phase, zone picked). */
	const [pendingSpotPoint, setPendingSpotPoint] = useState<Point | null>(null);
	/** Point of the last spot pick attempt, used to correlate GPSCheckFailed events. */
	const [attemptedSpotPoint, setAttemptedSpotPoint] = useState<Point | null>(null);

	const togglePanel = (panel: Exclude<FloatingPanel, null>) =>
		setOpenPanel((current) => (current === panel ? null : panel));

	// Chevron on the time pill rotates 180° instead of swapping icons
	const infoOpen = openPanel === "info";
	const chevronRotation = useSharedValue(0);
	useEffect(() => {
		chevronRotation.value = withTiming(infoOpen ? 180 : 0, { duration: 180 });
	}, [infoOpen, chevronRotation]);
	const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevronRotation.value}deg` }] }));

	const game = lobby?.find((item) => item.id === activeGameId) ?? lobby?.[0];
	const dataset = game ? datasets[game.datasetId] : undefined;

	// Map overlay: dataset geometry + live mode state as toggleable layers.
	// gameState.state changes identity only on state updates (not position updates).
	const liveState = gameState?.state;
	const overlayLayers = useMemo(() => (dataset ? buildOverlayLayers(dataset, liveState) : []), [dataset, liveState]);
	const bounds = useMemo(() => (dataset ? getDatasetBounds(dataset) : null), [dataset]);
	const cardPool = useMemo(() => (dataset ? resolveCards(dataset) : null), [dataset]);

	// Reset per-dataset state when the dataset changes. Done during render (comparing
	// against the previously seen dataset id) instead of in an effect to avoid a
	// cascading effect-driven update.
	const datasetId = game?.datasetId ?? null;
	const [prevDatasetId, setPrevDatasetId] = useState(datasetId);
	if (prevDatasetId !== datasetId) {
		setPrevDatasetId(datasetId);
		setLayerOverrides(null);
		setPendingCenterId(null);
		setAttemptedCenterId(null);
		setPendingSpotPoint(null);
		setAttemptedSpotPoint(null);
	}

	// Load saved layer visibility overrides for this dataset
	useEffect(() => {
		if (!game?.datasetId) return;
		let cancelled = false;
		Storage.getLayerVisibility().then((all) => {
			if (!cancelled) setLayerOverrides(all[String(game.datasetId)] ?? {});
		});
		return () => {
			cancelled = true;
		};
	}, [game?.datasetId]);

	// Persist overrides whenever they change (skipped until loaded, so an empty
	// initial state can't wipe the saved values)
	useEffect(() => {
		if (layerOverrides == null || !game?.datasetId) return;
		Storage.getLayerVisibility().then((all) => {
			all[String(game.datasetId)] = layerOverrides;
			Storage.setLayerVisibility(all);
		});
	}, [layerOverrides, game?.datasetId]);

	const { team, gamePhase } = getTeam(gameState, user);

	const rawPickedCenterId = (liveState as { hidingZoneCenterId?: unknown } | undefined)?.hidingZoneCenterId;
	const pickedCenterId = typeof rawPickedCenterId === "number" ? rawPickedCenterId : null;

	const rawPickedSpot = (liveState as { hidingSpot?: unknown } | undefined)?.hidingSpot;
	const pickedSpotPoint =
		rawPickedSpot && typeof rawPickedSpot === "object" && "coordinates" in rawPickedSpot
			? (rawPickedSpot as Point)
			: null;

	// A successful pick (hidingZoneCenterId / hidingSpot set on the server) invalidates
	// the pending and attempted picks by derivation — no clearing effects needed.
	const effectivePendingCenterId = pickedCenterId != null ? null : pendingCenterId;
	const effectivePendingSpotPoint = pickedSpotPoint ? null : pendingSpotPoint;
	const effectiveAttemptedCenterId = pickedCenterId != null ? null : attemptedCenterId;
	const effectiveAttemptedSpotPoint = pickedSpotPoint ? null : attemptedSpotPoint;

	// The confirmation sheet is derived from pending picks and socket GPS check
	// failures; GPS override prompts take precedence over pending pick confirmations.
	const gpsZoneSheet: PickSheetState | null = !hidingZoneGPSCheckFailed
		? null
		: {
				title: "GPS check failed",
				message:
					hidingZoneGPSCheckFailed.type === "outsideOfHidingZone"
						? "Your team's latest position is outside this hiding zone."
						: "Your team's position could not be determined.",
				confirmLabel: "Pick anyway",
				accentColor: "#f59e0b",
				onConfirm: () => {
					if (effectiveAttemptedCenterId != null) {
						emit("hideAndSeek.hiders.pickHidingZoneCenter.overrideGPS", {
							centerId: effectiveAttemptedCenterId,
						});
					}
					clearHidingZoneGPSCheckFailed();
				},
				onDismiss: clearHidingZoneGPSCheckFailed,
			};
	const gpsSpotSheet: PickSheetState | null = !hidingSpotGPSCheckFailed
		? null
		: {
				title: "GPS check failed",
				message:
					hidingSpotGPSCheckFailed.type === "tooFarFromHidingSpot"
						? "Your team's latest position is too far from this spot."
						: "Your team's position could not be determined.",
				confirmLabel: "Pick anyway",
				accentColor: "#f59e0b",
				onConfirm: () => {
					if (effectiveAttemptedSpotPoint) {
						emit("hideAndSeek.hiders.pickHidingSpot.overrideGPS", { point: effectiveAttemptedSpotPoint });
					}
					clearHidingSpotGPSCheckFailed();
				},
				onDismiss: clearHidingSpotGPSCheckFailed,
			};
	const zoneSheet: PickSheetState | null =
		effectivePendingCenterId == null
			? null
			: {
					title: "Pick hiding zone",
					message: `Do you want to hide in hiding zone #${effectivePendingCenterId + 1}?`,
					confirmLabel: "Pick",
					onConfirm: () => {
						emit("hideAndSeek.hiders.pickHidingZoneCenter", { centerId: effectivePendingCenterId });
						setAttemptedCenterId(effectivePendingCenterId);
						setPendingCenterId(null);
					},
					onDismiss: () => setPendingCenterId(null),
				};
	const spotSheet: PickSheetState | null =
		effectivePendingSpotPoint == null
			? null
			: {
					title: "Pick hiding spot",
					message: `Hide at ${effectivePendingSpotPoint.coordinates[1].toFixed(5)}, ${effectivePendingSpotPoint.coordinates[0].toFixed(5)}?`,
					confirmLabel: "Pick",
					onConfirm: () => {
						emit("hideAndSeek.hiders.pickHidingSpot", { point: effectivePendingSpotPoint });
						setAttemptedSpotPoint(effectivePendingSpotPoint);
						setPendingSpotPoint(null);
					},
					onDismiss: () => setPendingSpotPoint(null),
				};
	const pickSheet = gpsZoneSheet ?? gpsSpotSheet ?? zoneSheet ?? spotSheet;

	const effectiveVisibleIds = useMemo(
		() =>
			new Set(
				overlayLayers
					.filter((layer) => layerOverrides?.[layer.id] ?? layer.defaultVisible)
					.map((layer) => layer.id),
			),
		[overlayLayers, layerOverrides],
	);

	if (!game) {
		return (
			<SafeAreaView style={styles.container}>
				<FloatingPressable
					style={styles.backButton}
					onPress={() => router.replace("/lobby")}>
					<SymbolView
						name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }}
						size={20}
						weight="bold"
						tintColor={theme.text}
					/>
				</FloatingPressable>
				<View style={styles.emptyState}>
					<Text style={styles.title}>Game</Text>
					<Text style={styles.emptyText}>No game data available</Text>
				</View>
			</SafeAreaView>
		);
	}

	const statusColor =
		socketStatus === "connected" ? "#44ff44" : socketStatus === "connecting" ? "#ffaa00" : "#ff4444";

	// Prefer live game state; fall back to lobby snapshot while socket data hasn't arrived
	const timeline = gameState?.timeline ?? {
		sync: null,
		gameTime: game.gameTime,
		phase: game.phase,
	};

	// Timer color reflects the phase: amber while paused, red when over or in overtime,
	// dimmed before the game starts
	const timerColor =
		timeline.phase === "paused"
			? "#f59e0b"
			: timeline.phase === "ended" || (timeline.phase === "in-progress" && timeline.gameTime < 0)
				? "#ef4444"
				: timeline.phase === "not-started"
					? theme.textSecondary
					: theme.text;

	// Hiders pick a hiding zone center on the map during the hiding phase
	const isHiderPicking = team === "hiders" && gamePhase === "hiding" && timeline.phase === "in-progress";
	// The exact hiding spot is picked on the map once a zone center is chosen — the
	// spot must lie inside the picked zone, so picking is gated on it.
	const isHiderPickingSpot = isHiderPicking && pickedCenterId != null;

	// Hider card hand (live; only hiders ever receive `hand` from the server)
	const rawHand = (liveState as { hand?: unknown } | undefined)?.hand;
	const hand = Array.isArray(rawHand) ? rawHand.filter((id): id is number => typeof id === "number") : [];
	// Cards currently offered by the dealer (null = no pending offer)
	const rawOffered = (liveState as { offeredCards?: unknown } | undefined)?.offeredCards;
	const offeredCards = Array.isArray(rawOffered)
		? rawOffered.filter((id): id is number => typeof id === "number")
		: null;
	const showCardTray = game.type === "hideAndSeek" && team === "hiders";

	const handleToggleLayer = (id: string, visible: boolean) =>
		setLayerOverrides((prev) => ({ ...(prev ?? {}), [id]: visible }));

	const handleShowAll = () => setLayerOverrides(Object.fromEntries(overlayLayers.map((layer) => [layer.id, true])));
	const handleHideAll = () => setLayerOverrides(Object.fromEntries(overlayLayers.map((layer) => [layer.id, false])));

	const handlePickHidingZoneCenter = (centerId: number) => {
		setPendingCenterId(centerId);
	};

	const handleMapPress = (event: MapPressEvent) => {
		// Zone-center taps are handled by the centers layer, which stops propagation —
		// ignore any that still bubble through carrying a center feature.
		if (
			"features" in event.nativeEvent &&
			event.nativeEvent.features.some((feature) => typeof feature.properties?.centerId === "number")
		)
			return;

		if (!isHiderPickingSpot) return;

		const spot: Point = { type: "Point", coordinates: event.nativeEvent.lngLat };
		setPendingSpotPoint(spot);
	};

	const handleSheetClosed = (result: PickConfirmSheetResult) => {
		if (!pickSheet) return;
		if (result === "confirm") pickSheet.onConfirm();
		else pickSheet.onDismiss?.();
	};

	return (
		<SafeAreaView
			style={styles.container}
			edges={["left", "right"]}>
			<Map
				mapStyle={DEFAULT_STYLE}
				bounds={bounds}
				onPress={isHiderPickingSpot ? handleMapPress : undefined}>
				{dataset && (
					<DatasetMapLayers
						dataset={dataset}
						liveState={liveState}
						visibleIds={effectiveVisibleIds}
						onPickHidingZoneCenter={isHiderPicking ? handlePickHidingZoneCenter : undefined}
						pickedCenterId={pickedCenterId}
					/>
				)}
				{/* Hiding spot awaiting confirmation (semi-transparent until the server confirms) */}
				{pendingSpotPoint && (
					<GeoJSONSource
						id="pending-hiding-spot"
						data={pendingSpotPoint}>
						<Layer
							id="pending-hiding-spot-circle"
							type="circle"
							paint={{
								"circle-radius": 9,
								"circle-color": OVERLAY_COLORS.hidingSpot,
								"circle-opacity": 0.6,
								"circle-stroke-color": "#ffffff",
								"circle-stroke-width": 3,
							}}
						/>
					</GeoJSONSource>
				)}
				{gameState?.players.map((player) => (
					<GeoJSONSource
						key={player.id}
						id={`player-${player.id}`}
						data={player.position.cords}>
						<Layer
							type="circle"
							id={`player-circle-${player.id}`}
							paint={{
								"circle-radius": 8,
								"circle-color": player.colors.light,
								"circle-stroke-color": player.colors.dark,
								"circle-stroke-width": 3,
							}}
						/>
					</GeoJSONSource>
				))}
			</Map>

			<View
				style={styles.overlay}
				pointerEvents="box-none">
				{/* Floating top section: pills row + expandable panels */}
				<View
					style={[styles.topSection, { marginTop: insets.top + 8 }]}
					pointerEvents="box-none">
					<View
						style={styles.topRow}
						pointerEvents="box-none">
						<FloatingPressable
							style={[styles.backButton, styles.backButtonPosition]}
							onPress={() => router.push("/lobby")}>
							<SymbolView
								name={{ ios: "chevron.left", android: "chevron_left", web: "chevron_left" }}
								size={20}
								weight="bold"
								tintColor={theme.text}
							/>
						</FloatingPressable>

						{/* Right-side button: layers */}
						<View
							style={styles.rightButtons}
							pointerEvents="box-none">
							<FloatingPressable
								style={[styles.layersButton, openPanel === "layers" && styles.layersButtonActive]}
								onPress={() => togglePanel("layers")}>
								<SymbolView
									name={{ ios: "square.3.layers.3d", android: "layers", web: "layers" }}
									size={18}
									tintColor={theme.text}
								/>
							</FloatingPressable>
						</View>

						{/* Floating game time + phase pill. Declared last of the three absolute
						    zones so it always paints on top and the timer can never be covered. */}
						<View
							style={styles.timePillWrapper}
							pointerEvents="box-none">
							<FloatingPressable
								style={styles.timePill}
								pressScale={0.96}
								onPress={() => togglePanel("info")}>
								<PhaseDot
									color={phaseColors[timeline.phase]}
									pulsing={timeline.phase === "in-progress"}
									style={styles.phaseDot}
								/>
								<GameTime
									sync={timeline.sync}
									gameTime={timeline.gameTime}
									phase={timeline.phase}
									style={[styles.pillTime, { color: timerColor }]}
								/>
								<Animated.View style={chevronStyle}>
									<SymbolView
										name={{ ios: "chevron.down", android: "expand_more", web: "expand_more" }}
										size={14}
										weight="bold"
										tintColor={theme.textSecondary}
									/>
								</Animated.View>
							</FloatingPressable>
						</View>
					</View>

					{/* Expandable info panel (from the time pill) */}
					{openPanel === "info" && (
						<Animated.View
							entering={PANEL_ENTERING}
							exiting={PANEL_EXITING}
							style={[styles.floatingPanel, styles.infoPanel]}>
							<View style={styles.timeHeader}>
								<Text style={styles.sectionLabel}>Game Time</Text>
								<View style={[styles.phaseBadge, { backgroundColor: phaseColors[timeline.phase] }]}>
									<Text style={styles.phaseText}>{timeline.phase}</Text>
								</View>
							</View>
							<GameTime
								sync={timeline.sync}
								gameTime={timeline.gameTime}
								phase={timeline.phase}
								style={styles.timeDisplay}
							/>
							<Text style={styles.gameMeta}>
								Game #{game.id} · {game.type}
							</Text>
							<Text style={styles.gameMeta}>
								Location:{" "}
								{locationStatus === "sharing"
									? gamePhase === "hiding"
										? "sharing (hiding phase — tap the map to pick your spot)"
										: "sharing"
									: timeline.phase === "in-progress"
										? locationStatus
										: "not required until the game starts"}
							</Text>
							{datasets[game.datasetId] && (
								<Text style={styles.gameMeta}>
									Dataset: {datasets[game.datasetId].metadata.name} v
									{datasets[game.datasetId].version}
								</Text>
							)}
							{gameState?.state && Object.keys(gameState.state).length > 0 && gamePhase && (
								<Text style={styles.gameMeta}>Mode phase: {gamePhase}</Text>
							)}
							<View style={styles.statusRow}>
								<View style={[styles.statusDot, { backgroundColor: statusColor }]} />
								<Text style={styles.statusText}>
									{socketStatus.charAt(0).toUpperCase() + socketStatus.slice(1)}
								</Text>
							</View>
							{socketError && <Text style={styles.error}>{socketError}</Text>}
							{locationError && <Text style={styles.error}>{locationError}</Text>}
						</Animated.View>
					)}

					{/* Expandable layers panel */}
					{openPanel === "layers" && (
						<AnimatedScrollView
							entering={PANEL_ENTERING}
							exiting={PANEL_EXITING}
							style={[styles.floatingPanel, styles.layersPanel]}
							contentContainerStyle={styles.panelContent}>
							<DatasetLayersPanel
								layers={overlayLayers}
								visibleIds={effectiveVisibleIds}
								onToggle={handleToggleLayer}
								onShowAll={handleShowAll}
								onHideAll={handleHideAll}
							/>
						</AnimatedScrollView>
					)}
				</View>

				{/* Bottom section: hider picking hint + activity feed */}
				<View
					style={styles.bottomSection}
					pointerEvents="box-none">
					{isHiderPicking && (
						<View style={styles.pickingBar}>
							<SymbolView
								name={{ ios: "mappin.and.ellipse", android: "place", web: "place" }}
								size={16}
								tintColor={theme.text}
							/>
							<Text style={styles.pickingText}>
								{pickedSpotPoint
									? "Hiding spot set — tap the map to move it"
									: pickedCenterId != null
										? `Hiding zone #${pickedCenterId + 1} selected — tap the map to place your hiding spot`
										: "Tap a hiding zone center on the map to pick it"}
							</Text>
						</View>
					)}
					{notifications.length > 0 && (
						<View style={styles.bottomPanel}>
							<ScrollView
								style={styles.bottomScroll}
								contentContainerStyle={styles.bottomScrollContent}>
								<View style={styles.section}>
									<Text style={styles.sectionLabel}>Activity</Text>
									{notifications.map((note) => (
										<View
											key={note.id}
											style={styles.notificationRow}>
											<Text style={styles.notificationTime}>
												{formatNotificationTime(note.timestamp)}
											</Text>
											<Text style={styles.notificationMessage}>{note.message}</Text>
										</View>
									))}
								</View>
							</ScrollView>
						</View>
					)}
				</View>

				{/* Hider card shelf (bottom right) */}
				<CardShelf
					cardPool={cardPool}
					hand={hand}
					offered={offeredCards}
					onConfirmPick={(cardIds) => emit("hideAndSeek.hiders.pickCards", { cardIds })}
					visible={showCardTray}
				/>

				{/* Pick confirmation bottom sheet (hiding zone / hiding spot / GPS override) */}
				<PickConfirmSheet
					visible={pickSheet != null}
					title={pickSheet?.title ?? ""}
					message={pickSheet?.message}
					confirmLabel={pickSheet?.confirmLabel}
					accentColor={pickSheet?.accentColor}
					onClosed={handleSheetClosed}
				/>
			</View>
		</SafeAreaView>
	);
}

const createStyles = (theme: ReturnType<typeof useTheme>) => {
	const surface = floatingSurface(theme);

	return StyleSheet.create({
		container: {
			flex: 1,
			backgroundColor: theme.background,
		},
		overlay: {
			position: "absolute",
			left: 0,
			right: 0,
			top: 0,
			bottom: 0,
			paddingHorizontal: 16,
			paddingBottom: 16,
			justifyContent: "space-between",
			gap: 12,
		},
		// Top section: three absolutely positioned zones — the pill is declared last in
		// JSX so it paints above the side buttons and stays exactly screen-centered
		topSection: {
			gap: 8,
		},
		topRow: {
			height: 44,
		},
		backButtonPosition: {
			position: "absolute",
			left: 0,
			top: 2,
		},
		rightButtons: {
			position: "absolute",
			right: 0,
			top: 2,
			flexDirection: "row",
			alignItems: "center",
			gap: 8,
		},
		timePillWrapper: {
			position: "absolute",
			left: 0,
			right: 0,
			top: 0,
			bottom: 0,
			alignItems: "center",
			justifyContent: "center",
		},
		backButton: {
			...surface,
			width: 40,
			height: 40,
			borderRadius: 20,
			justifyContent: "center",
			alignItems: "center",
		},
		timePill: {
			...surface,
			flexDirection: "row",
			alignItems: "center",
			gap: 8,
			paddingHorizontal: 16,
			paddingVertical: 10,
			borderRadius: 22,
			maxWidth: "60%",
		},
		phaseDot: {
			width: 10,
			height: 10,
			borderRadius: 5,
		},
		pillTime: {
			fontSize: 20,
			lineHeight: 24,
			fontWeight: "700",
			fontVariant: ["tabular-nums"],
			color: theme.text,
			includeFontPadding: false,
		},
		layersButton: {
			...surface,
			justifyContent: "center",
			alignItems: "center",
			width: 40,
			height: 40,
			borderRadius: 20,
		},
		layersButtonActive: {
			backgroundColor: theme.backgroundSelected,
		},
		// Floating expandable panels
		floatingPanel: {
			...surface,
			borderRadius: 16,
			padding: 16,
			gap: 8,
			maxHeight: 320,
		},
		infoPanel: {
			alignSelf: "center",
			minWidth: "70%",
		},
		panelContent: {
			gap: 8,
		},
		layersPanel: {
			alignSelf: "flex-end",
			width: "70%",
		},
		bottomSection: {
			gap: 12,
		},
		pickingBar: {
			...surface,
			flexDirection: "row",
			alignItems: "center",
			gap: 8,
			paddingHorizontal: 14,
			paddingVertical: 10,
			borderRadius: 14,
		},
		pickingText: {
			flex: 1,
			fontSize: 13,
			color: theme.text,
		},
		bottomPanel: {
			...surface,
			borderRadius: 16,
			overflow: "hidden",
			maxHeight: "45%",
		},
		bottomScroll: {
			padding: 16,
		},
		bottomScrollContent: {
			paddingBottom: 8,
		},
		title: {
			fontSize: 28,
			fontWeight: "700",
			color: theme.text,
		},
		statusRow: {
			flexDirection: "row",
			alignItems: "center",
			gap: 8,
		},
		statusDot: {
			width: 10,
			height: 10,
			borderRadius: 5,
		},
		statusText: {
			fontSize: 14,
			fontWeight: "600",
			color: theme.text,
		},
		error: {
			color: "#ff4444",
			fontSize: 14,
		},
		emptyState: {
			flex: 1,
			justifyContent: "center",
			alignItems: "center",
			gap: 8,
		},
		emptyText: {
			fontSize: 16,
			color: theme.textSecondary,
			textAlign: "center",
			marginBottom: 16,
		},
		// Time info
		timeHeader: {
			flexDirection: "row",
			justifyContent: "space-between",
			alignItems: "center",
		},
		sectionLabel: {
			fontSize: 12,
			color: theme.textSecondary,
			textTransform: "uppercase",
			letterSpacing: 1,
			fontWeight: "600",
		},
		phaseBadge: {
			paddingHorizontal: 8,
			paddingVertical: 4,
			borderRadius: 6,
		},
		phaseText: {
			fontSize: 11,
			color: "#fff",
			fontWeight: "600",
			textTransform: "capitalize",
		},
		timeDisplay: {
			fontSize: 36,
			fontWeight: "700",
			fontVariant: ["tabular-nums"],
			color: theme.text,
		},
		gameMeta: {
			fontSize: 13,
			color: theme.textSecondary,
		},
		// Sections
		section: {
			gap: 8,
		},
		// Notifications
		notificationRow: {
			flexDirection: "row",
			gap: 8,
			paddingVertical: 6,
		},
		notificationTime: {
			fontSize: 12,
			color: theme.textSecondary,
			fontVariant: ["tabular-nums"],
		},
		notificationMessage: {
			fontSize: 14,
			color: theme.textSecondary,
			flex: 1,
		},
	});
};
