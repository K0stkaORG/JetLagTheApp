import { StrictMultiPolygon, type LobbyListResponse, type Point, type Polygon } from "@jetlag/shared-types";
import { Image } from "expo-image";
import * as Location from "expo-location";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, Linking, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Action, Badge, fonts, gameClock, logo, themedStyles, useTheme } from "./Design";
import GameMap from "./GameMap";
import OfflineMapDownload from "./OfflineMapDownload";
import { setBackgroundLocation, supportsBackgroundLocation } from "./background-location";
import { openGameSession, type GameAccessRejection, type GameSessionView } from "./game-session";
import { areaBounds } from "./map-camera";
import { visibleMapOverlays, type MapOverlay } from "./map-overlays";
import type { MapPlan } from "./offline-map-plan";
import { saveableView, type SelectedGame } from "./saved-game";
import { loadSavedGame, storeSavedGame } from "./settings";

export default function GameScreen({
	onOpenSettings,
	server,
	token,
	nickname,
	game,
	summary,
	onBack,
	onAccessLoss,
	onSwitchServer,
	recoveryError,
}: {
	onOpenSettings: () => void;
	server: string;
	token: string;
	nickname: string;
	game: SelectedGame;
	summary?: LobbyListResponse[number];
	onBack: () => void;
	onSwitchServer: () => void;
	recoveryError: string;
	onAccessLoss: (reason: GameAccessRejection) => void;
}) {
	const styles = useStyles();
	const { colors } = useTheme();
	const { top } = useSafeAreaInsets();
	const [
		{ snapshot, error, clockReceivedAt, live, syncedAt, rejection, locationMessage, lastPositionConfirmedAt },
		setView,
	] = useState<GameSessionView>({
		snapshot: null,
		error: null,
		clockReceivedAt: 0,
		live: false,
		syncedAt: null,
	});
	const session = useRef<ReturnType<typeof openGameSession> | null>(null);
	const [backgroundStatus, setBackgroundStatus] = useState("Location sharing is limited to when JetLag is open.");
	const requestBackground = useRef<() => void>(undefined);
	const [offlineStatus, setOfflineStatus] = useState("Not downloaded");
	const [mapPlan, setMapPlan] = useState<MapPlan | null>(null);
	const [gameArea, setGameArea] = useState<Polygon | null>(null);
	const [bottomOverlay, setBottomOverlay] = useState(0);
	const [cameraMessage, setCameraMessage] = useState("");
	const possibleGeometry = snapshot?.game.type === "hideAndSeek" ? snapshot.state.allPossibleHidingSpots : null;
	const possibleArea = useMemo(() => StrictMultiPolygon.safeParse(possibleGeometry).data, [possibleGeometry]);
	const [openMapCredits, setOpenMapCredits] = useState<(() => void) | null>(null);
	const onCreditsAvailable = useCallback((open: (() => void) | null) => setOpenMapCredits(() => open), []);
	const [panel, setPanel] = useState<"menu" | "offline" | "debug" | null>(null);
	const [overlayVisibility, setOverlayVisibility] = useState<Partial<Record<MapOverlay, boolean>>>({});
	const hasPossibleArea = useMemo(() => Boolean(areaBounds(possibleArea)), [possibleArea]);
	const visible = visibleMapOverlays(overlayVisibility, hasPossibleArea);
	const overlayOptions: { id: MapOverlay; label: string }[] = [
		{ id: "gameArea", label: "Game area" },
		{ id: "playerMarkers", label: "Player markers" },
	];
	if (hasPossibleArea) overlayOptions.push({ id: "possibleArea", label: "Possible hiding area" });
	const [now, setNow] = useState(() => performance.now());
	const running = snapshot?.timeline.phase === "in-progress";

	useEffect(() => {
		let active = true;
		let requestPermission = true;
		let backgroundEligible = false;
		let refreshingBackground = false;

		async function refreshBackground(request = false) {
			const current = session.current;
			if (!supportsBackgroundLocation || !current || !backgroundEligible || refreshingBackground) return;
			const isCurrent = () => active && current === session.current && backgroundEligible;
			const limited = "Location sharing is limited to when JetLag is open.";
			const unavailable = "Background location is unavailable. Sharing can continue while JetLag is open.";
			const disable = (status: string) => {
				if (!isCurrent()) return;
				current.setLocationBackgroundAllowed(false);
				setBackgroundStatus(status);
			};
			refreshingBackground = true;
			try {
				const foregroundPermission = await Location.getForegroundPermissionsAsync();
				let permission = await Location.getBackgroundPermissionsAsync();
				if (!isCurrent()) return;
				if (request && AppState.currentState === "active") {
					if (foregroundPermission.granted && !permission.granted && permission.canAskAgain) {
						permission = await Location.requestBackgroundPermissionsAsync();
					} else {
						await Linking.openSettings();
					}
				}
				if (!isCurrent()) return;
				if (!foregroundPermission.granted || !permission.granted) {
					disable(limited);
					await setBackgroundLocation();
					return;
				}
				if (!(await Location.hasServicesEnabledAsync())) {
					if (!isCurrent()) return;
					disable(unavailable);
					await setBackgroundLocation();
					return;
				}
				if (!isCurrent()) return;
				const started = await setBackgroundLocation({
					onError: () => disable(unavailable),
					async receiveFix(fix) {
						if (!isCurrent()) return;
						try {
							const permission = await Location.getBackgroundPermissionsAsync();
							if (!isCurrent()) return;
							if (!permission.granted) {
								disable(limited);
								await setBackgroundLocation();
								return;
							}
							await current.shareBackgroundPosition(
								{ type: "Point", coordinates: [fix.coords.longitude, fix.coords.latitude] },
								fix.timestamp,
							);
						} catch {
							// A fix without verifiable permission is dropped.
						}
					},
				});
				if (!isCurrent()) return;
				current.setLocationBackgroundAllowed(started);
				setBackgroundStatus(started ? "Background location is enabled during live play." : limited);
			} catch {
				if (!isCurrent()) return;
				disable(unavailable);
				await setBackgroundLocation().catch(() => undefined);
			} finally {
				refreshingBackground = false;
			}
		}

		requestBackground.current = () => void refreshBackground(true);
		const scope = { server, nickname, game };
		void loadSavedGame(scope).then((saved) => {
			if (!active) return;
			session.current = openGameSession(
				server,
				token,
				game.id,
				(view) => {
					if (!active) return;
					setView(view);
					if (view.rejection || view.snapshot?.timeline.phase === "ended") {
						if (backgroundEligible) {
							backgroundEligible = false;
							session.current?.setLocationBackgroundAllowed(false);
							void setBackgroundLocation().catch(() => undefined);
						}
					} else if (view.live && view.snapshot?.timeline.phase === "in-progress" && !backgroundEligible) {
						// Keep the native listener through pauses and reconnects so delivery can resume
						// while backgrounded. The session rejects fixes outside live running play.
						backgroundEligible = true;
						void refreshBackground();
					}
					if (view.rejection) {
						onAccessLoss(view.rejection);
						return;
					}
					const savedView = saveableView(view, scope);
					if (savedView) storeSavedGame(savedView);
				},
				saved,
				nickname,
				async (signal) => {
					let permission = await Location.getForegroundPermissionsAsync();
					if (!signal.aborted && !permission.granted && permission.canAskAgain && requestPermission) {
						requestPermission = false;
						permission = await Location.requestForegroundPermissionsAsync();
					}
					if (!permission.granted) throw new Error("Allow location access to share your position.");
					return readFreshPosition(signal);
				},
			);
			session.current.setLocationForeground(AppState.currentState === "active");
		});
		const foreground = AppState.addEventListener("change", (state) => {
			session.current?.setLocationForeground(state === "active");
			if (state === "active") {
				session.current?.retryIfWaiting();
				void refreshBackground();
			}
		});
		return () => {
			active = false;
			foreground.remove();
			requestBackground.current = undefined;
			void setBackgroundLocation().catch(() => undefined);
			session.current?.close();
			session.current = null;
		};
	}, [server, token, nickname, game, onAccessLoss]);

	useEffect(() => {
		const back = BackHandler.addEventListener("hardwareBackPress", () => {
			if (panel) setPanel(null);
			else onBack();
			return true;
		});
		return () => back.remove();
	}, [onBack, panel]);

	useEffect(() => {
		if (!running) return;
		const timer = setInterval(() => setNow(performance.now()), 1000);
		return () => clearInterval(timer);
	}, [running]);

	const elapsed = snapshot ? snapshot.timeline.gameTime + (running ? Math.max(0, now - clockReceivedAt) : 0) : 0;
	const phase = snapshot?.state.gamePhase;
	const players = snapshot
		? { online: snapshot.players.filter((player) => player.isOnline).length, total: snapshot.players.length }
		: summary?.players;

	const connectionError = recoveryError || error;
	const title = game.type === "hideAndSeek" ? "Hide and Seek" : "Roundabout";

	return (
		<View style={styles.screen}>
			{(snapshot || mapPlan || gameArea) && (
				<GameMap
					players={snapshot?.players ?? []}
					plan={mapPlan}
					gameArea={gameArea ?? mapPlan?.area}
					possibleArea={possibleArea}
					overlayVisibility={overlayVisibility}
					bottomOverlay={bottomOverlay}
					onCameraMessage={setCameraMessage}
					onCreditsAvailable={onCreditsAvailable}
					mode="full"
				/>
			)}
			{!snapshot && (
				<View
					pointerEvents="none"
					style={styles.joining}>
					<Image
						source={logo}
						style={styles.logo}
					/>
					<Text
						accessibilityLiveRegion="polite"
						style={styles.joiningTitle}>
						{error ? "Reconnecting…" : "Joining a game…"}
					</Text>
				</View>
			)}
			<View
				pointerEvents="none"
				style={[styles.statusBar, { height: top }]}
			/>
			<SafeAreaView
				pointerEvents="box-none"
				style={styles.overlay}>
				<View pointerEvents="box-none">
					<View
						pointerEvents="box-none"
						style={styles.toolbar}>
						<Action
							title={panel === "menu" ? "Close game menu" : "Open game menu"}
							variant="icon"
							icon={require("../assets/images/menu.svg")}
							iconTint={colors.ink}
							style={styles.menuButton}
							onPress={() => setPanel(panel === "menu" ? null : "menu")}
						/>
						{players && (
							<View style={styles.badges}>
								<Badge icon="players">
									{players.online}/{players.total}
								</Badge>
								<Badge icon="clock">
									{gameClock(snapshot ? elapsed : (summary?.gameTime ?? 0))}
									{!live && running ? " (est.)" : ""}
								</Badge>
							</View>
						)}
					</View>
					{panel === "menu" && (
						<View style={styles.menu}>
							{running && live && !locationMessage && lastPositionConfirmedAt != null && (
								<Text style={styles.caption}>
									Location shared at {new Date(lastPositionConfirmedAt).toLocaleTimeString()}
								</Text>
							)}
							{running && live && supportsBackgroundLocation && (
								<>
									<Text style={styles.caption}>{backgroundStatus}</Text>
									<Text style={styles.caption}>
										Allow background location to keep sharing during live play when you lock your
										phone or use another app.
									</Text>
									<Action
										title="Background location settings"
										onPress={() => requestBackground.current?.()}
									/>
								</>
							)}
							<Action
								title={
									offlineStatus === "Not downloaded"
										? "Offline map"
										: `Offline map · ${offlineStatus === "Ready offline" ? "✓" : offlineStatus}`
								}
								accessibilityLabel={
									offlineStatus === "Not downloaded" ? "Offline map" : `Offline map, ${offlineStatus}`
								}
								onPress={() => setPanel("offline")}
							/>
							{openMapCredits && (
								<Action
									title="Map credits"
									onPress={() => {
										setPanel(null);
										openMapCredits();
									}}
								/>
							)}
							<Action title="Settings" onPress={onOpenSettings} />
							<Action
								title="Debug"
								onPress={() => setPanel("debug")}
							/>
							<Action
								title="Leave game"
								onPress={onBack}
							/>
						</View>
					)}
				</View>
				<View
					style={styles.bottom}
					onLayout={({ nativeEvent }) => setBottomOverlay(nativeEvent.layout.height + 12)}>
					{!live && snapshot && (
						<Text
							accessibilityLiveRegion="polite"
							style={styles.notice}>
							Reconnecting · Saved game view{running ? " · Time estimated" : ""}
						</Text>
					)}
					{(connectionError || (!live && snapshot)) && (
						<View style={styles.recovery}>
							{connectionError && (
								<Text
									accessibilityRole="alert"
									style={styles.error}>
									{connectionError}
								</Text>
							)}
							{!live && (
								<View style={styles.recoveryActions}>
									<Action
										title="Retry connection"
										onPress={() => (rejection ? onAccessLoss(rejection) : session.current?.retry())}
									/>
									<Action
										title="Switch server"
										onPress={onSwitchServer}
									/>
								</View>
							)}
						</View>
					)}
					{panel === "debug" && (
						<View style={styles.details}>
							<ScrollView contentContainerStyle={styles.detailsContent}>
								<Text style={styles.heading}>Debug</Text>
								<Text style={styles.heading}>
									Game {game.id} · {title}
								</Text>
								{snapshot && (
									<>
										<Text style={styles.caption}>
											Timeline · {snapshot.timeline.phase} · {gameClock(elapsed)}
											{!live && running ? " (est.)" : ""}
										</Text>
										{syncedAt !== null && (
											<Text style={styles.caption}>
												Last synced {new Date(syncedAt).toLocaleString()}
											</Text>
										)}
										{(phase === "hiding" || phase === "seeking") && (
											<Text style={styles.label}>
												{phase === "hiding" ? "Hiding phase" : "Seeking phase"}
											</Text>
										)}
										<Text style={styles.label}>Players</Text>
										{snapshot.players.map((player) => (
											<Text
												key={player.id}
												style={styles.caption}>
												{player.nickname} · {player.isOnline ? "Online" : "Offline"}
											</Text>
										))}
									</>
								)}
								{overlayOptions.map(({ id, label }) => (
									<View
										key={id}
										style={styles.overlayOption}>
										<Text style={[styles.label, styles.overlayLabel]}>{label}</Text>
										<Switch
											trackColor={{ false: colors.border, true: colors.purple }}
											accessibilityLabel={label}
											value={visible[id]}
											onValueChange={(value) =>
												setOverlayVisibility((current) => ({ ...current, [id]: value }))
											}
										/>
									</View>
								))}
								<Action
									title="Close Debug"
									onPress={() => setPanel(null)}
								/>
							</ScrollView>
						</View>
					)}
					<View style={[styles.details, panel !== "offline" && styles.hidden]}>
						<ScrollView contentContainerStyle={styles.detailsContent}>
							<Text style={styles.heading}>Offline map</Text>
							{game.datasetId === undefined ? (
								<Text style={styles.caption}>This game has no downloadable dataset.</Text>
							) : (
								<OfflineMapDownload
									server={server}
									nickname={nickname}
									token={token}
									datasetId={game.datasetId}
									onPlan={setMapPlan}
									onArea={setGameArea}
									onStatus={setOfflineStatus}
									loadArea
									open={panel === "offline"}
								/>
							)}
							<Action
								title="Close offline map"
								onPress={() => setPanel(null)}
							/>
						</ScrollView>
					</View>
					{cameraMessage ? (
						<Text
							accessibilityLiveRegion="polite"
							style={styles.notice}>
							{cameraMessage}
						</Text>
					) : null}
					{running && (locationMessage || !live) && (
						<Text
							accessibilityLiveRegion="polite"
							style={styles.notice}>
							{live ? locationMessage : "Location sharing is waiting for the game connection."}
							{lastPositionConfirmedAt != null &&
								` Last confirmed at ${new Date(lastPositionConfirmedAt).toLocaleTimeString()}.`}
						</Text>
					)}
				</View>
			</SafeAreaView>
		</View>
	);
}

async function readFreshPosition(signal: AbortSignal) {
	const startedAt = Date.now();
	const unavailable = "Device location is unavailable.";
	let subscription: Location.LocationSubscription | undefined;
	let finished = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let abort: (() => void) | undefined;
	try {
		return await new Promise<Point>((resolve, reject) => {
			abort = () => reject(new Error(unavailable));
			if (signal.aborted) return abort();
			signal.addEventListener("abort", abort);
			timer = setTimeout(abort, 15000);
			void Location.watchPositionAsync(
				{ accuracy: Location.Accuracy.Balanced },
				(fix) => {
					if (fix.timestamp < startedAt) return;
					resolve({ type: "Point", coordinates: [fix.coords.longitude, fix.coords.latitude] });
				},
				() => reject(new Error(unavailable)),
			).then(
				(watcher) => {
					if (finished) watcher.remove();
					else subscription = watcher;
				},
				() => reject(new Error(unavailable)),
			);
		});
	} finally {
		finished = true;
		clearTimeout(timer);
		if (abort) signal.removeEventListener("abort", abort);
		subscription?.remove();
	}
}

const useStyles = themedStyles((colors) => ({
	screen: { flex: 1, backgroundColor: colors.map },
	statusBar: { position: "absolute", top: 0, left: 0, right: 0, backgroundColor: colors.background },
	overlay: { ...StyleSheet.absoluteFill, justifyContent: "space-between" },
	toolbar: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		paddingHorizontal: 20,
		paddingTop: 8,
		gap: 8,
	},
	menuButton: { backgroundColor: colors.surface, borderRadius: 23 },
	menu: { alignSelf: "flex-start", marginLeft: 20, backgroundColor: colors.surface, borderRadius: 12, padding: 8 },
	overlayLabel: { flexShrink: 1 },
	overlayOption: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
	badges: { flexDirection: "row", flexShrink: 1, flexWrap: "wrap", justifyContent: "flex-end", gap: 4 },
	joining: { ...StyleSheet.absoluteFill, justifyContent: "center", alignItems: "center", gap: 12 },
	logo: { width: 154, height: 154 },
	joiningTitle: {
		color: colors.ink,
		fontFamily: fonts.bold,
		fontSize: 29,
		backgroundColor: colors.surface,
		borderRadius: 11,
		paddingHorizontal: 16,
		paddingVertical: 2,
		overflow: "hidden",
	},
	bottom: { margin: 12, gap: 6, maxHeight: "75%" },
	details: { maxHeight: 320, flexShrink: 1, borderRadius: 20, backgroundColor: colors.surface, overflow: "hidden" },
	hidden: { display: "none" },
	detailsContent: { padding: 16, gap: 8 },
	heading: { color: colors.ink, fontFamily: fonts.bold, fontSize: 24 },
	label: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16 },
	caption: { color: colors.muted, fontFamily: fonts.light, fontSize: 15 },
	notice: {
		color: colors.ink,
		fontFamily: fonts.bold,
		fontSize: 15,
		padding: 9,
		backgroundColor: colors.surface,
		borderRadius: 12,
	},
	recovery: { padding: 8, gap: 4, backgroundColor: colors.surface, borderRadius: 12 },
	recoveryActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
	error: { color: colors.error, fontFamily: fonts.bold, fontSize: 15 },
	share: { alignSelf: "center", transform: [{ rotate: "0deg" }] },
}));
