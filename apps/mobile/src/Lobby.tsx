import type { LobbyListResponse } from "@jetlag/shared-types";
import { Image } from "expo-image";
import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { Action, Badge, fonts, gameClock, logo, themedStyles, underline, useTheme } from "./Design";
import GameMap from "./GameMap";
import OfflineMapDownload from "./OfflineMapDownload";
import OfflineMapsList from "./OfflineMapsList";

export default function Lobby({
	games,
	server,
	nickname,
	token,
	busy,
	error,
	notice,
	onJoin,
	onRefresh,
	onSignOut,
}: {
	games: LobbyListResponse | null;
	server: string;
	nickname: string;
	token: string;
	busy: boolean;
	error: string;
	notice: string;
	onJoin: (game: LobbyListResponse[number]) => void;
	onRefresh: () => void;
	onSignOut: () => void;
}) {
	const styles = useStyles();
	const { colors, isDark } = useTheme();
	const { width } = useWindowDimensions();
	const cardWidth = Math.min(356, width - 48);
	const carousel = useRef<ScrollView>(null);
	const [page, setPage] = useState(0);
	const [mapRevision, setMapRevision] = useState(0);
	const active = Math.min(page, (games?.length ?? 1) - 1);

	// Remount the pager when a refresh changes its pages or the available width.
	const pagerKey = JSON.stringify([cardWidth, games?.map(({ id }) => id)]);
	const [previousPagerKey, setPreviousPagerKey] = useState(pagerKey);
	if (previousPagerKey !== pagerKey) {
		setPreviousPagerKey(pagerKey);
		setPage(0);
	}

	return (
		<View style={[styles.lobby, { width: cardWidth }]}>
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
			{games?.length ? (
				<>
					<ScrollView
						key={pagerKey}
						ref={carousel}
						horizontal
						pagingEnabled
						showsHorizontalScrollIndicator={false}
						onScroll={(event) => setPage(Math.round(event.nativeEvent.contentOffset.x / cardWidth))}
						scrollEventThrottle={32}>
						{games.map((game, index) => (
							<View
								key={game.id}
								style={[styles.card, { width: cardWidth }]}>
								{index === active ? (
									<OfflineMapDownload
										key={mapRevision}
										server={server}
										nickname={nickname}
										token={token}
										datasetId={game.datasetId}
										renderPreview={(plan, name, offlineAction) => (
											<>
												<View style={styles.preview}>
													<GameMap
														key={plan?.bounds.join(",")}
														players={[]}
														plan={plan}
														mode="card"
													/>
													<View style={styles.badges}>
														<Badge icon="players">
															{game.players.online}/{game.players.total}
														</Badge>
														<Badge icon="clock">{gameClock(game.gameTime)}</Badge>
													</View>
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
													{offlineAction}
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
								) : (
									<View style={styles.preview} />
								)}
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
										setPage(index);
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
					color={colors.purple}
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
			<View style={styles.toolbar}>
				<Action
					title={error ? "Retry" : "Refresh games"}
					variant="icon"
					disabled={busy}
					icon={require("../assets/images/refresh.svg")}
					iconSize={25}
					style={styles.refresh}
					onPress={onRefresh}
				/>
				<View style={styles.divider} />
				<Action
					title="Sign out"
					variant="icon"
					disabled={busy}
					icon={require("../assets/images/sign-out.svg")}
					iconSize={25}
					onPress={onSignOut}
				/>
			</View>
			<OfflineMapsList
				server={server}
				nickname={nickname}
				onRemoved={() => setMapRevision((value) => value + 1)}
			/>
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
	badges: { position: "absolute", top: 9, right: 9, flexDirection: "row", gap: 4 },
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
		alignSelf: "center",
		alignItems: "center",
		borderRadius: 40,
		backgroundColor: colors.surface,
		paddingHorizontal: 6,
	},
	refresh: { transform: [{ rotate: "-45deg" }] },
	divider: { width: 1, height: 22, backgroundColor: colors.border },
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
