import type { LobbyListResponse } from "@jetlag/shared-types";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	ActivityIndicator,
	Button,
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	StyleSheet,
	Text,
	TextInput,
	View,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import GameScreen from "./GameScreen";
import OfflineMapDownload from "./OfflineMapDownload";
import OfflineMapsList from "./OfflineMapsList";
import type { GameAccessRejection } from "./game-session";
import { getLobby, register, rejectedSession, revalidate, serverAddress, signIn, verifyServer } from "./server";
import { clearSavedGame, readSettings, saveSettings, type Settings } from "./settings";

function MobileApp() {
	const [settings, setSettings] = useState<Settings | null>(null);

	const [mapRevision, setMapRevision] = useState(0);
	const [lobby, setLobby] = useState<LobbyListResponse | null>(null);
	const [switchingServer, setSwitchingServer] = useState(false);
	const [notice, setNotice] = useState("");
	const [address, setAddress] = useState("");
	const [nickname, setNickname] = useState("");
	const [password, setPassword] = useState("");
	const [creatingAccount, setCreatingAccount] = useState(false);
	const [starting, setStarting] = useState(true);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const running = useRef(false);
	const needsRevalidation = useRef(false);

	const save = useCallback(async (next: Settings | null) => {
		await saveSettings(next);
		setSettings(next);
	}, []);

	const expireSession = useCallback(
		async (server: string) => {
			await save({ server });
			await clearSavedGame();
			needsRevalidation.current = false;
			setLobby(null);
			setNotice("");
			throw new Error("Your session expired. Sign in again.");
		},
		[save],
	);

	const loadLobby = useCallback(
		async (current: Settings) => {
			if (!current.session) return;
			const { server, session } = current;
			let token = session.token;
			try {
				if (needsRevalidation.current) {
					const refreshed = await revalidate(server, token);
					token = refreshed.token;
					await save({ server, session: { ...session, token } });
					needsRevalidation.current = false;
				}
				setLobby(await getLobby(server, token));
			} catch (error) {
				if (!rejectedSession(error)) {
					throw new Error("Could not refresh the lobby. Reconnect and try again.");
				}
				await expireSession(server);
			}
		},
		[save, expireSession],
	);

	const run = useCallback(async (task: () => Promise<void>) => {
		if (running.current) return;
		running.current = true;
		setBusy(true);
		setError("");
		try {
			await task();
		} catch (error) {
			setError(error instanceof Error ? error.message : "Something went wrong. Try again.");
		} finally {
			running.current = false;
			setBusy(false);
		}
	}, []);

	const restore = useCallback(
		() =>
			run(async () => {
				const saved = await readSettings().catch(() => {
					throw new Error("Could not open your saved sign-in. Try again.");
				});
				setSettings(saved);
				setStarting(false);
				if (saved?.session) {
					needsRevalidation.current = true;
					if (!saved.selectedGame) await loadLobby(saved);
				}
			}),
		[loadLobby, run],
	);

	useEffect(() => {
		void restore();
	}, [restore]);

	const chooseServer = () =>
		run(async () => {
			const server = serverAddress(address);
			await verifyServer(server);
			await save({ server });
			await clearSavedGame();
			setSwitchingServer(false);
			setLobby(null);
			setNotice("");
			setPassword("");
			setNickname("");
			setCreatingAccount(false);
			needsRevalidation.current = false;
		});

	const authenticate = () =>
		run(async () => {
			if (!settings) return;
			const name = nickname.trim();
			if (creatingAccount) {
				await register(settings.server, name, password);
				setCreatingAccount(false);
			}
			const result = await signIn(settings.server, name, password);
			const next = { server: settings.server, session: { token: result.token, nickname: result.user.nickname } };
			await save(next);
			setPassword("");
			needsRevalidation.current = false;
			await loadLobby(next);
		});

	const leave = (next: Settings | null) =>
		run(async () => {
			await save(next);
			await clearSavedGame();
			setNotice("");
			needsRevalidation.current = false;
			setLobby(null);
			setPassword("");
			setCreatingAccount(false);
		});

	const handleAccessLoss = useCallback(
		(reason: GameAccessRejection) =>
			run(async () => {
				if (!settings?.selectedGame) return;
				const server = settings.server;
				if (reason === "session-rejected") {
					await expireSession(server);
					return;
				}
				const next = { ...settings, selectedGame: undefined };
				await save(next);
				await clearSavedGame();
				setLobby((current) => current?.filter((game) => game.id !== settings.selectedGame?.id) ?? null);
				setNotice("You no longer have access to that game.");
				await loadLobby(next);
			}),
		[settings, run, save, loadLobby, expireSession],
	);

	const selectedGame = settings?.selectedGame;
	const signedIn = settings?.session;
	if (selectedGame && settings?.session && !switchingServer) {
		return (
			<GameScreen
				key={selectedGame.selectionId}
				game={selectedGame}
				server={settings.server}
				token={settings.session.token}
				nickname={settings.session.nickname}
				onAccessLoss={handleAccessLoss}
				recoveryError={error}
				onSwitchServer={() => {
					setAddress("");
					setError("");
					setSwitchingServer(true);
				}}
				onBack={() =>
					run(async () => {
						const next = { ...settings, selectedGame: undefined };
						await save(next);
						await loadLobby(next);
					})
				}
			/>
		);
	}

	return (
		<SafeAreaView style={styles.screen}>
			<KeyboardAvoidingView
				style={styles.screen}
				behavior={Platform.OS === "ios" ? "padding" : undefined}>
				<ScrollView
					contentContainerStyle={styles.content}
					keyboardShouldPersistTaps="handled">
					<Text style={styles.brand}>JET LAG</Text>
					{starting ? (
						error ? (
							<Button
								title="Retry"
								onPress={restore}
								disabled={busy}
							/>
						) : (
							<ActivityIndicator
								color="#a6bbff"
								accessibilityLabel="Restoring sign-in"
							/>
						)
					) : !settings || switchingServer ? (
						<View style={styles.panel}>
							<Text style={styles.heading}>Connect to a server</Text>
							<Text style={styles.label}>Server address</Text>
							<TextInput
								style={styles.input}
								value={address}
								onChangeText={setAddress}
								placeholder="https://jetlag.example.com"
								placeholderTextColor="#9ba9c0"
								accessibilityLabel="Server address"
								autoCapitalize="none"
								autoCorrect={false}
								keyboardType="url"
								autoComplete="url"
								editable={!busy}
							/>
							<Button
								title="Verify server"
								onPress={chooseServer}
								disabled={busy || !address.trim()}
							/>
							{switchingServer && (
								<Button
									title="Cancel"
									disabled={busy}
									onPress={() => {
										setError("");
										setSwitchingServer(false);
									}}
								/>
							)}
						</View>
					) : !signedIn ? (
						<View style={styles.panel}>
							<Text style={styles.heading}>{creatingAccount ? "Create an account" : "Sign in"}</Text>
							<Text style={styles.caption}>{settings.server}</Text>
							<Text style={styles.label}>Nickname</Text>
							<TextInput
								style={styles.input}
								value={nickname}
								onChangeText={setNickname}
								accessibilityLabel="Nickname"
								autoCapitalize="none"
								autoCorrect={false}
								autoComplete="username"
								editable={!busy}
							/>
							<Text style={styles.label}>Password</Text>
							<TextInput
								style={styles.input}
								value={password}
								onChangeText={setPassword}
								accessibilityLabel="Password"
								secureTextEntry
								autoComplete={creatingAccount ? "new-password" : "current-password"}
								editable={!busy}
							/>
							{creatingAccount && (
								<Text style={styles.caption}>
									Use at least 8 characters with upper and lowercase letters and a number.
								</Text>
							)}
							<Button
								title={creatingAccount ? "Register" : "Sign in"}
								onPress={authenticate}
								disabled={busy || !nickname.trim() || !password}
							/>
							<Button
								title={creatingAccount ? "Back to sign in" : "Create an account"}
								disabled={busy}
								onPress={() => {
									setCreatingAccount(!creatingAccount);
									setError("");
								}}
							/>
							<Button
								title="Change server"
								disabled={busy}
								onPress={() => leave(null)}
							/>
						</View>
					) : (
						<View style={styles.panel}>
							<Text style={styles.heading}>Lobby</Text>
							{notice ? <Text style={styles.caption}>{notice}</Text> : null}
							<Text style={styles.caption}>Signed in as {signedIn.nickname}</Text>
							<OfflineMapsList
								key={JSON.stringify([settings.server, signedIn.nickname])}
								server={settings.server}
								nickname={signedIn.nickname}
								onRemoved={() => setMapRevision((value) => value + 1)}
							/>
							{lobby?.map((game) => (
								<View
									key={game.id}
									style={styles.game}>
									<Text style={styles.label}>
										Game {game.id} · {game.type === "hideAndSeek" ? "Hide and Seek" : game.type}
									</Text>
									<Text style={styles.caption}>Dataset {game.datasetId}</Text>
									<Text style={styles.caption}>
										{game.players.online}/{game.players.total} online ·{" "}
										{Math.floor(game.gameTime / 1000)}s elapsed
									</Text>
									<Button
										title="Join game"
										disabled={busy}
										onPress={() =>
											run(() =>
												save({
													...settings,
													selectedGame: {
														id: game.id,
														datasetId: game.datasetId,
														type: game.type,
														selectionId: `${Date.now()}-${Math.random()}`,
													},
												}),
											)
										}
									/>
									<OfflineMapDownload
										key={JSON.stringify([
											settings.server,
											signedIn.nickname,
											game.datasetId,
											mapRevision,
										])}
										server={settings.server}
										nickname={signedIn.nickname}
										token={signedIn.token}
										datasetId={game.datasetId}
										preview
									/>
								</View>
							))}
							{lobby?.length === 0 && (
								<Text style={styles.caption}>No games are available for this account.</Text>
							)}
							<Button
								title={error ? "Retry" : "Refresh games"}
								disabled={busy}
								onPress={() => run(() => loadLobby(settings))}
							/>
							<Button
								title="Sign out"
								disabled={busy}
								onPress={() => leave({ server: settings.server })}
							/>
						</View>
					)}
					{busy && !starting && (
						<ActivityIndicator
							color="#a6bbff"
							accessibilityLabel="Loading"
						/>
					)}
					{error ? (
						<Text
							accessibilityRole="alert"
							style={styles.error}>
							{error}
						</Text>
					) : null}
				</ScrollView>
			</KeyboardAvoidingView>
		</SafeAreaView>
	);
}

export default function App() {
	return (
		<SafeAreaProvider>
			<StatusBar style="light" />
			<MobileApp />
		</SafeAreaProvider>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: "#101726" },
	content: { width: "100%", maxWidth: 520, alignSelf: "center", padding: 24, gap: 20 },
	brand: { color: "#a6bbff", fontSize: 16, fontWeight: "800", letterSpacing: 3, marginTop: 24 },
	panel: { gap: 12 },
	heading: { color: "#f4f7ff", fontSize: 28, fontWeight: "700" },
	label: { color: "#f4f7ff", fontSize: 16, fontWeight: "600" },
	caption: { color: "#b9c5da", fontSize: 15 },
	input: {
		backgroundColor: "#1e2b42",
		borderColor: "#60708d",
		borderWidth: 1,
		borderRadius: 8,
		padding: 12,
		color: "#f4f7ff",
		fontSize: 16,
	},
	error: { color: "#ffb9b9", fontSize: 16 },
	game: { backgroundColor: "#1e2b42", borderRadius: 8, padding: 12, gap: 5 },
});
