import type { ReactNode } from "react";
import type { LobbyListResponse } from "@jetlag/shared-types";
import { Image } from "expo-image";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
	ActivityIndicator,
	AppState,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	useWindowDimensions,
	View,
} from "react-native";
import { Action, Badge, fonts, gameClock, logo, themedStyles, underline, useTheme } from "./Design";
import GameMap from "./GameMap";
import OfflineMapDownload from "./OfflineMapDownload";
import OfflineMapsList from "./OfflineMapsList";
import { lobbyClock } from "./lobby-clock";
import { offlineMapsSupported } from "./offline-maps";

export type LobbySelection = { id: number };
export type LobbySample = {
	games: LobbyListResponse;
	receivedAt: number;
	selection?: LobbySelection;
};

function LobbyClock({
	game,
	receivedAt,
	highlighted,
}: {
	game: LobbyListResponse[number];
	receivedAt: number;
	highlighted: boolean;
}) {
	const styles = useStyles();
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		if (game.phase !== "in-progress" && game.phase !== "not-started") return;
		const timer = setInterval(() => setNow(Date.now()), 250);
		return () => clearInterval(timer);
	}, [game.phase]);

	const time = gameClock(lobbyClock(game, receivedAt, Math.max(now, receivedAt)));
	return (
		<View style={highlighted ? styles.freshClock : undefined}>
			<Badge icon="clock">{game.phase === "not-started" ? `Starts in ${time}` : time}</Badge>
		</View>
	);
}

export default function Lobby({
	sample,
	server,
	nickname,
	token,
	busy,
	error,
	notice,
	onJoin,
	onRefresh,
	onSignOut,
	onSwitchServer,
	appearanceSettings,
}: {
	sample: LobbySample | null;
	server: string;
	nickname: string;
	token: string;
	busy: boolean;
	error: string;
	notice: string;
	onJoin: (game: LobbyListResponse[number]) => void;
	onRefresh: (selection?: LobbySelection) => void;
	onSignOut: () => void;
	onSwitchServer: () => void;
	appearanceSettings: ReactNode;
}) {
	const styles = useStyles();
	const { colors, isDark } = useTheme();
	const { width } = useWindowDimensions();
	const cardWidth = Math.min(356, width - 48);
	const carousel = useRef<ComponentRef<typeof ScrollView>>(null);
	const draggingPager = useRef<string | null>(null);
	const games = sample?.games;
	const [selection, setSelection] = useState<LobbySelection | null>(() => (games?.[0] ? { id: games[0].id } : null));
	const [expiredHighlight, setExpiredHighlight] = useState<LobbySelection>();
	const pending = useRef<LobbySelection | null>(null);
	const [foregroundRefresh, setForegroundRefresh] = useState(0);
	const handledForeground = useRef(0);
	const [menu, setMenu] = useState<"menu" | "settings" | null>(null);
	const [showSavedMaps, setShowSavedMaps] = useState(false);
	const [mapRevision, setMapRevision] = useState(0);
	const active = Math.max(0, games?.findIndex(({ id }) => id === selection?.id) ?? 0);
	const activeId = games?.[active]?.id;
	const refresh = useRef(onRefresh);
	useEffect(() => {
		refresh.current = onRefresh;
	}, [onRefresh]);

	// Keep a pending selection until the preceding request finishes.
	useEffect(() => {
		if (busy) return;
		const next = pending.current;
		pending.current = null;
		const returned = foregroundRefresh !== handledForeground.current;
		handledForeground.current = foregroundRefresh;
		if (next && next.id === activeId) refresh.current(next);
		else if (returned) refresh.current();
	}, [activeId, busy, foregroundRefresh, selection]);

	useEffect(() => {
		const subscription = AppState.addEventListener("change", (state) => {
			if (state === "active") setForegroundRefresh((count) => count + 1);
		});
		const timer = setInterval(() => {
			if (AppState.currentState === "active") refresh.current();
		}, 15_000);
		return () => {
			subscription.remove();
			clearInterval(timer);
		};
	}, []);

	const highlight =
		sample?.selection === selection && selection?.id === activeId && selection !== expiredHighlight
			? selection
			: null;
	useEffect(() => {
		if (!highlight) return;
		const timer = setTimeout(() => setExpiredHighlight(highlight), 950);
		return () => clearTimeout(timer);
	}, [highlight]);

	const pagerKey = JSON.stringify([cardWidth, games?.map(({ id }) => id)]);
	const [previousPagerKey, setPreviousPagerKey] = useState(pagerKey);
	if (previousPagerKey !== pagerKey) {
		setPreviousPagerKey(pagerKey);
		if (selection?.id !== activeId) setSelection(activeId === undefined ? null : { id: activeId });
	}

	function select(index: number) {
		const game = games?.[index];
		if (!game || game.id === activeId) return;
		const next = { id: game.id };
		pending.current = next;
		setSelection(next);
	}

	return (
		<View style={[styles.lobby, { width: cardWidth }]}>
			<View style={styles.toolbar}>
				<Action
					title={error ? "Retry" : "Refresh games"}
					variant="icon"
					disabled={busy}
					icon={require("../assets/images/refresh.svg")}
					iconTint={isDark ? colors.ink : undefined}
					iconSize={25}
					style={styles.refresh}
					onPress={() => onRefresh()}
				/>
				<Action
					title={menu ? "Close lobby menu" : "Open lobby menu"}
					variant="icon"
					icon={require("../assets/images/menu.svg")}
					iconTint={colors.ink}
					iconSize={23}
					onPress={() => setMenu(menu ? null : "menu")}
				/>
			</View>
			{menu && (
				<View style={styles.menu}>
					{menu === "settings" ? (
						<>
							<Text
								accessibilityRole="header"
								style={styles.caption}>
								Settings
							</Text>
							<Text style={styles.caption}>Server: {server}</Text>
							{appearanceSettings}
							<Action
								title="Switch server"
								disabled={busy}
								onPress={onSwitchServer}
							/>
							<Action
								title="Back to lobby menu"
								onPress={() => setMenu("menu")}
							/>
						</>
					) : (
						<>
							<Action
								title="Settings"
								onPress={() => setMenu("settings")}
							/>
							{offlineMapsSupported && (
								<Action
									title="Saved maps"
									onPress={() => {
										setMenu(null);
										setShowSavedMaps(true);
									}}
								/>
							)}
							<Action
								title="Sign out"
								disabled={busy}
								onPress={onSignOut}
							/>
						</>
					)}
				</View>
			)}
			<View style={styles.header}>
				<Image
					source={require("../assets/images/lobby-header.svg")}
					style={styles.headerBacking}
					tintColor={isDark ? colors.surface : undefined}
					contentFit="fill"
				/>
				<Image
					source={logo}
					style={styles.headerLogo}
				/>
				<View style={styles.headerText}>
					<Text
						accessibilityRole="header"
						style={styles.title}>
						Join a game
					</Text>
					<Text style={styles.caption}>
						You are currently logged in as <Text style={styles.bold}>{nickname}</Text>
					</Text>
				</View>
			</View>
			{notice ? <Text style={styles.message}>{notice}</Text> : null}
			{sample && games?.length ? (
				<>
					<ScrollView
						key={pagerKey}
						ref={carousel}
						horizontal
						pagingEnabled
						showsHorizontalScrollIndicator={false}
						contentOffset={{ x: active * cardWidth, y: 0 }}
						onMomentumScrollEnd={(event) =>
							select(Math.round(event.nativeEvent.contentOffset.x / cardWidth))
						}
						onScrollBeginDrag={() => {
							draggingPager.current = pagerKey;
						}}
						onScrollEndDrag={(event) => {
							if (draggingPager.current !== pagerKey) return;
							draggingPager.current = null;
							const x = event.nativeEvent.contentOffset.x;
							if (
								Math.abs(x - Math.round(x / cardWidth) * cardWidth) < 1 &&
								Math.abs(event.nativeEvent.velocity?.x ?? 0) < 0.01
							) {
								select(Math.round(x / cardWidth));
							}
						}}>
						{games.map((game, index) => (
							<View
								key={game.id}
								style={[styles.card, { width: cardWidth }]}>
								<OfflineMapDownload
									key={mapRevision}
									server={server}
									nickname={nickname}
									token={token}
									datasetId={game.datasetId}
									renderPreview={(plan, name, offlineAction) => (
										<>
											<View style={styles.preview}>
												{Math.abs(index - active) <= 1 && (
													<GameMap
														key={plan?.bounds.join(",")}
														players={[]}
														plan={plan}
														mode="card"
													/>
												)}
												<View style={styles.badges}>
													<Badge icon="players">
														{game.players.online}/{game.players.total}
													</Badge>
													<LobbyClock
														game={game}
														receivedAt={sample.receivedAt}
														highlighted={highlight?.id === game.id}
													/>
												</View>
												{offlineAction && (
													<View style={styles.offlineAction}>{offlineAction}</View>
												)}
											</View>
											<View>
												<Text
													accessibilityRole="header"
													style={styles.title}>
													{name ?? `Dataset ${game.datasetId}`}
												</Text>
												<Image
													source={underline}
													style={styles.underline}
												/>
												<Text style={styles.gameType}>
													{game.type === "hideAndSeek"
														? "Hide and Seek"
														: game.type === "roundabout"
															? "Roundabout"
															: game.type}
												</Text>
											</View>
											<View style={styles.cardActions}>
												<Action
													title="Join"
													accessibilityLabel={`Join game ${game.id}`}
													variant="primary"
													icon={require("../assets/images/join.svg")}
													iconSize={23}
													disabled={busy}
													style={styles.join}
													onPress={() => onJoin(game)}
												/>
											</View>
										</>
									)}
								/>
							</View>
						))}
					</ScrollView>
					{games.length > 1 && (
						<View style={styles.pages}>
							{games.map((game, index) => (
								<Pressable
									key={game.id}
									accessibilityRole="button"
									accessibilityLabel={`Show game ${index + 1} of ${games.length}`}
									accessibilityState={{ selected: active === index }}
									style={styles.pageTarget}
									onPress={() => {
										draggingPager.current = null;
										select(index);
										carousel.current?.scrollTo({ x: index * cardWidth, animated: false });
									}}>
									<View style={[styles.dot, active === index && styles.activeDot]} />
								</Pressable>
							))}
						</View>
					)}
				</>
			) : busy ? (
				<ActivityIndicator
					color={colors.accent}
					accessibilityLabel="Loading games"
					style={styles.loading}
				/>
			) : games ? (
				<Text style={styles.message}>No games are available for this account.</Text>
			) : null}
			{error ? (
				<Text
					accessibilityRole="alert"
					style={[styles.message, styles.error]}>
					{error}
				</Text>
			) : null}
			{showSavedMaps && (
				<OfflineMapsList
					server={server}
					nickname={nickname}
					onRemoved={() => setMapRevision((value) => value + 1)}
					onClose={() => setShowSavedMaps(false)}
				/>
			)}
		</View>
	);
}

const useStyles = themedStyles((colors) => ({
	lobby: { gap: 18, alignSelf: "center" },
	header: { minHeight: 138.635, flexDirection: "row", alignItems: "center", paddingRight: 18, gap: 9 },
	headerBacking: { ...StyleSheet.absoluteFill, height: 138.635, width: "100%" },
	headerLogo: { width: 130.656, height: 130.656, marginLeft: -3 },
	headerText: { flex: 1, paddingVertical: 12 },
	title: { fontFamily: fonts.bold, fontSize: 29, color: colors.ink },
	caption: { fontFamily: fonts.light, fontSize: 14, color: colors.ink },
	bold: { fontFamily: fonts.bold },
	card: { backgroundColor: colors.surface, borderRadius: 20, padding: 10 },
	preview: { height: 320, borderRadius: 14, overflow: "hidden", backgroundColor: colors.map },
	offlineAction: { position: "absolute", bottom: 28, right: 9 },
	badges: { position: "absolute", top: 9, right: 9, flexDirection: "row", gap: 4 },
	freshClock: { backgroundColor: colors.purple, borderRadius: 20, padding: 2, margin: -2 },
	underline: { width: 61.502, height: 3, marginTop: -5 },
	gameType: { fontFamily: fonts.light, fontSize: 21, color: colors.muted },
	cardActions: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "flex-end", gap: 8 },
	join: { marginVertical: 4 },
	pages: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignSelf: "center",
		justifyContent: "center",
		marginVertical: -10,
	},
	pageTarget: { minWidth: 25, minHeight: 36, alignItems: "center", justifyContent: "center" },
	dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
	activeDot: { width: 26, backgroundColor: colors.subtle },
	toolbar: {
		flexDirection: "row",
		alignSelf: "flex-end",
		alignItems: "center",
		borderRadius: 40,
		backgroundColor: colors.surface,
		paddingHorizontal: 6,
	},
	refresh: { transform: [{ rotate: "-45deg" }] },
	menu: { alignSelf: "flex-end", backgroundColor: colors.surface, borderRadius: 12, padding: 8, maxWidth: "100%" },
	loading: { height: 115 },
	message: {
		backgroundColor: colors.surface,
		padding: 12,
		borderRadius: 12,
		color: colors.muted,
		fontFamily: fonts.light,
		fontSize: 16,
	},
	error: { color: colors.error },
}));
