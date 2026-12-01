import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFonts } from "expo-font";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, ScrollView, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { Action, BrandBackground, DarkModeContext, fonts, themedStyles, useTheme } from "./Design";
import GameScreen from "./GameScreen";
import Lobby, { type LobbySample, type LobbySelection } from "./Lobby";
import { FormCard, FormField } from "./SignInForm";
import type { GameAccessRejection } from "./game-session";
import { getLobby, register, rejectedSession, revalidate, serverAddress, signIn, verifyServer } from "./server";
import { clearSavedGame, readSettings, saveSettings, type Settings } from "./settings";

function MobileApp({ onOpenSettings, appearanceSettings }: { onOpenSettings: () => void; appearanceSettings: ReactNode }) {
	const styles = useStyles();
	const { colors } = useTheme();
	const [settings, setSettings] = useState<Settings | null>(null);

	const [lobby, setLobby] = useState<LobbySample | null>(null);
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
	const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);
	const formScroll = useRef<ComponentRef<typeof ScrollView>>(null);
	const { top } = useSafeAreaInsets();

	const revealFocusedField = useCallback(() => {
		const field = TextInput.State.currentlyFocusedInput();
		if (field && Keyboard.isVisible()) {
			formScroll.current?.scrollResponderScrollNativeHandleToKeyboard(field, top + 12, true);
		}
	}, [top]);

	useEffect(() => {
		const keyboard = Keyboard.addListener("keyboardDidShow", revealFocusedField);
		return () => keyboard.remove();
	}, [revealFocusedField]);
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
		async (current: Settings, selection?: LobbySelection) => {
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
				const games = await getLobby(server, token);
				setLobby({ games, receivedAt: Date.now(), selection });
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

	const canChooseServer = !busy && Boolean(address.trim());
	const canAuthenticate = !busy && Boolean(nickname.trim() && password);

	const chooseServer = () =>
		canChooseServer &&
		run(async () => {
			const server = serverAddress(address);
			await verifyServer(server);
			Keyboard.dismiss();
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
		canAuthenticate &&
		run(async () => {
			if (!settings) return;
			const name = nickname.trim();
			if (creatingAccount) {
				await register(settings.server, name, password);
				setCreatingAccount(false);
			}
			const result = await signIn(settings.server, name, password);
			Keyboard.dismiss();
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
				setLobby(
					(current) =>
						current && {
							...current,
							games: current.games.filter((game) => game.id !== settings.selectedGame?.id),
						},
				);
				setNotice("You no longer have access to that game.");
				await loadLobby(next);
			}),
		[settings, run, save, loadLobby, expireSession],
	);

	const switchServer = () => {
		setAddress("");
		setError("");
		setSwitchingServer(true);
	};

	const selectedGame = settings?.selectedGame;
	const signedIn = settings?.session;
	if (selectedGame && settings?.session && !switchingServer) {
		return (
			<GameScreen
				onOpenSettings={onOpenSettings}
				key={selectedGame.selectionId}
				game={selectedGame}
				summary={lobby?.games.find(({ id }) => id === selectedGame.id)}
				server={settings.server}
				token={settings.session.token}
				nickname={settings.session.nickname}
				onAccessLoss={handleAccessLoss}
				recoveryError={error}
				onSwitchServer={switchServer}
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

	const inLobby = Boolean(signedIn && !switchingServer);
	const choosingServer = !settings || switchingServer;
	const canGoBack = !starting && (switchingServer || (settings && !signedIn));
	const goBack = () => {
		setError("");
		if (switchingServer) setSwitchingServer(false);
		else if (creatingAccount) setCreatingAccount(false);
		else void leave(null);
	};

	return (
		<View style={styles.screen}>
			<BrandBackground lobby={inLobby} />
			<SafeAreaView style={styles.flex}>
				<KeyboardAvoidingView
					style={styles.flex}
					behavior="padding"
					enabled={!inLobby}>
					<ScrollView
						ref={formScroll}
						onLayout={inLobby ? undefined : revealFocusedField}
						contentContainerStyle={[styles.content, inLobby ? styles.lobbyContent : styles.authContent]}
						keyboardShouldPersistTaps="handled">
						{canGoBack && (
							<Action
								title="Back"
								variant="back"
								style={styles.back}
								icon={require("../assets/images/back.svg")}
								iconSize={20.17}
								onPress={goBack}
								disabled={busy}
							/>
						)}
						{starting ? (
							error ? (
								<Action
									title="Retry"
									onPress={restore}
									disabled={busy}
								/>
							) : (
								<ActivityIndicator
									color={colors.accent}
									accessibilityLabel="Restoring sign-in"
								/>
							)
						) : choosingServer ? (
							<FormCard
								title="Server address"
								subtitle="Enter the address of your Jet Lag server.">
								<FormField
									label="Server address"
									value={address}
									onChangeText={setAddress}
									placeholder="jetlag.example.com"
									returnKeyType="go"
									submitBehavior="submit"
									onSubmitEditing={chooseServer}
									onFocus={revealFocusedField}
									autoCapitalize="none"
									autoCorrect={false}
									keyboardType="url"
									autoComplete="url"
									editable={!busy}
								/>
								<Action
									title="Continue"
									variant="primary"
									icon={require("../assets/images/continue.svg")}
									iconSize={28.543}
									onPress={chooseServer}
									disabled={!canChooseServer}
								/>
							</FormCard>
						) : !signedIn ? (
							<>
								<FormCard
									title={creatingAccount ? "Create account" : "Log in"}
									subtitle={
										creatingAccount
											? "Choose a nickname and password."
											: "Please enter your credentials."
									}>
									<FormField
										label="Your nickname"
										value={nickname}
										onChangeText={setNickname}
										autoCapitalize="none"
										autoCorrect={false}
										autoComplete="username"
										returnKeyType="next"
										submitBehavior="submit"
										onSubmitEditing={() => passwordInput.current?.focus()}
										onFocus={revealFocusedField}
										editable={!busy}
									/>
									<FormField
										label="Your password"
										ref={passwordInput}
										returnKeyType="go"
										submitBehavior="submit"
										onSubmitEditing={authenticate}
										onFocus={revealFocusedField}
										value={password}
										onChangeText={setPassword}
										secureTextEntry
										autoComplete={creatingAccount ? "new-password" : "current-password"}
										editable={!busy}
									/>
									{creatingAccount && (
										<Text style={styles.hint}>
											Use at least 8 characters with upper and lowercase letters and a number.
										</Text>
									)}
									<Action
										title="Continue"
										variant="primary"
										icon={require("../assets/images/continue.svg")}
										iconSize={28.543}
										onPress={authenticate}
										disabled={!canAuthenticate}
									/>
								</FormCard>
								<Action
									title={creatingAccount ? "Log in" : "Create account"}
									disabled={busy}
									onPress={() => {
										setCreatingAccount(!creatingAccount);
										setError("");
									}}
								/>
							</>
						) : (
							<Lobby
								appearanceSettings={appearanceSettings}
								sample={lobby}
								server={settings.server}
								nickname={signedIn.nickname}
								token={signedIn.token}
								busy={busy}
								error={error}
								notice={notice}
								onRefresh={(selection) => run(() => loadLobby(settings, selection))}
								onSignOut={() => leave({ server: settings.server })}
								onSwitchServer={switchServer}
								onJoin={(game) =>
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
						)}
						{busy && !starting && !inLobby && (
							<ActivityIndicator
								color={colors.accent}
								accessibilityLabel="Loading"
							/>
						)}
						{error && !inLobby && (
							<Text
								accessibilityRole="alert"
								style={styles.error}>
								{error}
							</Text>
						)}
					</ScrollView>
				</KeyboardAvoidingView>
			</SafeAreaView>
		</View>
	);
}

const darkModeKey = "jetlag_mobile_dark_mode";

export default function App() {
	const [darkMode, setDarkMode] = useState<boolean | null>(null);
	const [preferenceReady, setPreferenceReady] = useState(false);

	useEffect(() => {
		void AsyncStorage.getItem(darkModeKey)
			.then((saved) => {
				if (saved === "true" || saved === "false") setDarkMode(saved === "true");
			})
			.catch(() => {})
			.finally(() => setPreferenceReady(true));
	}, []);

	return (
		<DarkModeContext.Provider value={darkMode}>
			<AppContent
				preferenceReady={preferenceReady}
				onDarkModeChange={async (enabled) => {
					await AsyncStorage.setItem(darkModeKey, String(enabled));
					setDarkMode(enabled);
				}}
			/>
		</DarkModeContext.Provider>
	);
}

function AppContent({
	preferenceReady,
	onDarkModeChange,
}: {
	preferenceReady: boolean;
	onDarkModeChange: (enabled: boolean) => Promise<void>;
}) {
	const [showSettings, setShowSettings] = useState(false);
	const [saving, setSaving] = useState(false);
	const [themeError, setThemeError] = useState("");
	const closeSettings = () => setShowSettings(false);

	const changeDarkMode = async (enabled: boolean) => {
		setSaving(true);
		setThemeError("");
		try {
			await onDarkModeChange(enabled);
		} catch {
			setThemeError("Could not save your appearance preference. Try again.");
		} finally {
			setSaving(false);
		}
	};

	const styles = useStyles();
	const { isDark } = useTheme();
	const [loaded, fontError] = useFonts({
		[fonts.light]: require("../assets/fonts/Nunito-Light.ttf"),
		[fonts.bold]: require("../assets/fonts/Nunito-ExtraBold.ttf"),
	});
	const appearanceSettings = (
		<View>
			<View style={styles.settingsRow}>
				<Text style={styles.settingsLabel}>Dark mode</Text>
				<Switch
					accessibilityLabel="Dark mode"
					value={isDark}
					disabled={saving}
					onValueChange={changeDarkMode}
				/>
			</View>
			{themeError ? <Text accessibilityRole="alert" style={styles.error}>{themeError}</Text> : null}
		</View>
	);

	return (
		<SafeAreaProvider>
			<StatusBar style={isDark ? "light" : "dark"} />
			{preferenceReady && (loaded || fontError) ? (
				<MobileApp onOpenSettings={() => setShowSettings(true)} appearanceSettings={appearanceSettings} />
			) : <View style={styles.screen} />}
			<Modal visible={showSettings} animationType="slide" onRequestClose={closeSettings}>
				<SafeAreaView style={styles.screen}>
					<View style={styles.settings}>
						<Text accessibilityRole="header" style={styles.settingsTitle}>Settings</Text>
						{appearanceSettings}
						<Action title="Done" onPress={closeSettings} />
					</View>
				</SafeAreaView>
			</Modal>
		</SafeAreaProvider>
	);
}

const useStyles = themedStyles((colors) => ({
	screen: { flex: 1, backgroundColor: colors.background, overflow: "hidden" },
	settings: { padding: 24, gap: 20 },
	settingsTitle: { color: colors.ink, fontFamily: fonts.bold, fontSize: 24 },
	settingsLabel: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16 },
	settingsRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
	flex: { flex: 1 },
	content: { flexGrow: 1, alignItems: "center", gap: 11, paddingBottom: 28 },
	authContent: { justifyContent: "center", paddingTop: 60, paddingHorizontal: 28 },
	lobbyContent: { paddingTop: 58 },
	back: { position: "absolute", top: 32, left: 32 },
	hint: { color: colors.muted, fontFamily: fonts.light, fontSize: 14 },
	error: {
		color: colors.error,
		backgroundColor: colors.surface,
		padding: 12,
		borderRadius: 12,
		fontFamily: fonts.bold,
		fontSize: 16,
	},
}));
