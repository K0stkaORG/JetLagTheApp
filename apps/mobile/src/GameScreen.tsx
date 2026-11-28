import * as Location from "expo-location";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Button, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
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
	onBack,
	onAccessLoss,
	onSwitchServer,
	recoveryError,
}: {
	server: string;
	token: string;
	nickname: string;
	game: SelectedGame;
	onBack: () => void;
	onSwitchServer: () => void;
	recoveryError: string;
	onAccessLoss: (reason: GameAccessRejection) => void;
}) {
	const [{ snapshot, error, clockReceivedAt, live, syncedAt, rejection }, setView] = useState<GameSessionView>({
		snapshot: null,
		error: null,
		clockReceivedAt: 0,
		live: false,
		syncedAt: null,
	});
	const session = useRef<ReturnType<typeof openGameSession> | null>(null);
	const [mapPlan, setMapPlan] = useState<MapPlan | null>(null);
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

	return (
		<SafeAreaView style={styles.screen}>
			<ScrollView contentContainerStyle={styles.content}>
				<Button
					title="Back to lobby"
					onPress={onBack}
				/>
				<Text style={styles.heading}>
					Game {game.id} · {game.type === "hideAndSeek" ? "Hide and Seek" : game.type}
				</Text>
				{snapshot ? (
					<>
						<Text style={styles.caption}>
							{live ? "Live" : "Reconnecting"} · {snapshot.timeline.phase} · {Math.floor(elapsed / 1000)}s
							elapsed
							{!live && running ? " (estimated)" : ""}
						</Text>
						{!live && syncedAt !== null && (
							<Text style={styles.caption}>Last synced {new Date(syncedAt).toLocaleString()}</Text>
						)}
						{(phase === "hiding" || phase === "seeking") && (
							<Text style={styles.label}>{phase === "hiding" ? "Hiding phase" : "Seeking phase"}</Text>
						)}
						<GameMap
							key={mapPlan?.bounds.join(",")}
							players={snapshot.players}
							plan={mapPlan}
						/>
						<Text style={styles.label}>Players</Text>
						{snapshot.players.map((player) => (
							<Text
								key={player.id}
								style={styles.caption}>
								{player.nickname} · {player.isOnline ? "Online" : "Offline"}
							</Text>
						))}
					</>
				) : (
					<View style={styles.joining}>
						{!error && <ActivityIndicator color="#a6bbff" />}
						<Text
							accessibilityLiveRegion="polite"
							style={styles.caption}>
							{error ? "Reconnecting…" : "Joining game…"}
						</Text>
					</View>
				)}
				{game.datasetId !== undefined && (
					<OfflineMapDownload
						server={server}
						nickname={nickname}
						token={token}
						datasetId={game.datasetId}
						onPlan={setMapPlan}
						preview={!snapshot}
					/>
				)}
				{!live && (
					<Button
						title="Retry connection"
						onPress={() => (rejection ? onAccessLoss(rejection) : session.current?.retry())}
					/>
				)}
				{!live && (
					<Button
						title="Switch server"
						onPress={onSwitchServer}
					/>
				)}
				{(recoveryError || error) && (
					<Text
						accessibilityRole="alert"
						style={styles.error}>
						{recoveryError || error}
					</Text>
				)}
				<Button
					title="Share my position"
					onPress={sharePosition}
					disabled={!live || !running || sharing}
				/>
				{locationMessage ? <Text style={styles.caption}>{locationMessage}</Text> : null}
			</ScrollView>
		</SafeAreaView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#101726" },
	content: { width: "100%", maxWidth: 680, alignSelf: "center", padding: 24, gap: 16 },
	heading: { color: "#f4f7ff", fontSize: 24, fontWeight: "700" },
	label: { color: "#f4f7ff", fontSize: 16, fontWeight: "600" },
	caption: { color: "#b9c5da", fontSize: 15 },
	error: { color: "#ffb9b9", fontSize: 16 },
	joining: { gap: 12, alignItems: "flex-start" },
});
