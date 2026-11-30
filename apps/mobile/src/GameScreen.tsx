import { StrictMultiPolygon, type LobbyListResponse, type Polygon } from "@jetlag/shared-types";
import { Image } from "expo-image";
import * as Location from "expo-location";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppState, BackHandler, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Action, Badge, fonts, gameClock, logo, themedStyles } from "./Design";
import GameMap from "./GameMap";
import OfflineMapDownload from "./OfflineMapDownload";
import { openGameSession, type GameAccessRejection, type GameSessionView } from "./game-session";
import type { MapPlan } from "./offline-map-plan";
import { saveableView, type SelectedGame } from "./saved-game";
import { loadSavedGame, storeSavedGame } from "./settings";

export default function GameScreen({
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
	const { top } = useSafeAreaInsets();
	const [{ snapshot, error, clockReceivedAt, live, syncedAt, rejection }, setView] = useState<GameSessionView>({
		snapshot: null,
		error: null,
		clockReceivedAt: 0,
		live: false,
		syncedAt: null,
	});
	const session = useRef<ReturnType<typeof openGameSession> | null>(null);
	const [mapPlan, setMapPlan] = useState<MapPlan | null>(null);
	const [gameArea, setGameArea] = useState<Polygon | null>(null);
	const [bottomOverlay, setBottomOverlay] = useState(0);
	const [cameraMessage, setCameraMessage] = useState("");
	const possibleGeometry = snapshot?.game.type === "hideAndSeek" ? snapshot.state.allPossibleHidingSpots : null;
	const possibleArea = useMemo(() => StrictMultiPolygon.safeParse(possibleGeometry).data, [possibleGeometry]);
	const [detailsOpen, setDetailsOpen] = useState(false);
	const [sharing, setSharing] = useState(false);
	const [locationMessage, setLocationMessage] = useState("");
	const [now, setNow] = useState(() => performance.now());
	const running = snapshot?.timeline.phase === "in-progress";

	useEffect(() => {
		let active = true;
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
					if (view.rejection) {
						onAccessLoss(view.rejection);
						return;
					}
					const savedView = saveableView(view, scope);
					if (savedView) storeSavedGame(savedView);
				},
				saved,
				nickname,
			);
		});
		const foreground = AppState.addEventListener("change", (state) => {
			if (state === "active") session.current?.retryIfWaiting();
		});
		return () => {
			active = false;
			foreground.remove();
			session.current?.close();
			session.current = null;
		};
	}, [server, token, nickname, game, onAccessLoss]);

	useEffect(() => {
		const back = BackHandler.addEventListener("hardwareBackPress", () => {
			onBack();
			return true;
		});
		return () => back.remove();
	}, [onBack]);

	useEffect(() => {
		if (!running) return;
		const timer = setInterval(() => setNow(performance.now()), 1000);
		return () => clearInterval(timer);
	}, [running]);

	const sharePosition = async () => {
		const current = session.current;
		if (!current || sharing) return;
		setSharing(true);
		setLocationMessage("");
		try {
			const sent = await current.sendPosition(async () => {
				const permission = await Location.requestForegroundPermissionsAsync();
				if (!permission.granted) throw new Error("Allow location access to share your position.");
				const { coords } = await Location.getCurrentPositionAsync();
				return { type: "Point", coordinates: [coords.longitude, coords.latitude] };
			});
			if (session.current === current) {
				if (sent === "unknown")
					setLocationMessage(
						"Position update outcome unknown. Check the refreshed game before trying again.",
					);
				else if (!sent) setLocationMessage("Position was not sent. Wait for the game to reconnect.");
			}
		} catch (error) {
			if (session.current === current)
				setLocationMessage(error instanceof Error ? error.message : "Could not read your position.");
		} finally {
			if (session.current === current) setSharing(false);
		}
	};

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
					bottomOverlay={bottomOverlay}
					onCameraMessage={setCameraMessage}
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
				<View
					pointerEvents="box-none"
					style={styles.toolbar}>
					<Action
						title="Back"
						variant="back"
						icon={require("../assets/images/back.svg")}
						iconSize={20.17}
						onPress={onBack}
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
					<View style={[styles.details, !detailsOpen && styles.hidden]}>
						<ScrollView contentContainerStyle={styles.detailsContent}>
							<Text style={styles.heading}>
								Game {game.id} · {title}
							</Text>
							{snapshot && (
								<>
									<Text style={styles.caption}>{snapshot.timeline.phase}</Text>
									{!live && syncedAt !== null && (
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
							{game.datasetId !== undefined && (
								<OfflineMapDownload
									server={server}
									nickname={nickname}
									token={token}
									datasetId={game.datasetId}
									onPlan={setMapPlan}
									onArea={setGameArea}
									preview={!snapshot}
									loadArea
								/>
							)}
							<Action
								title="Share my position"
								variant="primary"
								style={styles.share}
								onPress={sharePosition}
								disabled={!live || !running || sharing}
							/>
						</ScrollView>
					</View>
					<Action
						title={detailsOpen ? "Hide game details" : "Game details"}
						onPress={() => setDetailsOpen(!detailsOpen)}
					/>
					{cameraMessage ? (
						<Text
							accessibilityLiveRegion="polite"
							style={styles.notice}>
							{cameraMessage}
						</Text>
					) : null}
					{locationMessage ? <Text style={styles.notice}>{locationMessage}</Text> : null}
				</View>
			</SafeAreaView>
		</View>
	);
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
	bottom: { margin: 12, gap: 6 },
	details: { maxHeight: 320, borderRadius: 20, backgroundColor: colors.surface, overflow: "hidden" },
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
