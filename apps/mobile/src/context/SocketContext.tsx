import { useAuth } from "@/context/AuthContext";
import { Storage } from "@/lib/storage";
import type {
	ClientToServerEvents,
	GameTime,
	GameType,
	Point,
	ServerToClientEvents,
	TimelinePhase,
} from "@jetlag/shared-types";
import { JoinGameDataPacket } from "@jetlag/shared-types";
import * as Location from "expo-location";
import { applyPatches, enablePatches } from "immer";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";

enablePatches();

type SocketStatus = "idle" | "connecting" | "connected" | "disconnected" | "error" | "shutdown";

export type PlayerState = {
	id: number;
	nickname: string;
	colors: { light: string; dark: string };
	position: { cords: Point; gameTime: GameTime };
	isOnline: boolean;
};

export type GameState = {
	gameId: number;
	type: GameType;
	timeline: {
		sync: Date | null;
		gameTime: GameTime;
		phase: TimelinePhase;
	};
	players: PlayerState[];
	settings: Record<string, unknown>;
	state: Record<string, unknown>;
};

export type GameNotification = {
	id: string;
	message: string;
	timestamp: number;
};

export type HidingZoneGPSCheckFailure = {
	type: "failedToGetHiderTeamPosition" | "outsideOfHidingZone";
};

export type HidingSpotGPSCheckFailure = {
	type: "failedToGetHiderTeamPosition" | "tooFarFromHidingSpot";
};

type SocketContextType = {
	status: SocketStatus;
	error: string | null;
	isConnected: boolean;
	emit: (event: keyof ClientToServerEvents, data: unknown) => void;
	gameState: GameState | null;
	notifications: GameNotification[];
	locationStatus: "idle" | "requesting" | "sharing" | "denied" | "error";
	locationError: string | null;
	/** GPS check failure for the last hiding zone center pick, if any. */
	hidingZoneGPSCheckFailed: HidingZoneGPSCheckFailure | null;
	clearHidingZoneGPSCheckFailed: () => void;
	/** GPS check failure for the last hiding spot pick, if any. */
	hidingSpotGPSCheckFailed: HidingSpotGPSCheckFailure | null;
	clearHidingSpotGPSCheckFailed: () => void;
	/** Ask a Hide and Seek question. Emits `hideAndSeek.question.ask` to the server. */
	askQuestion: (questionId?: number) => void;
	/** Send a Hide and Seek answer. Emits `hideAndSeek.question.answer` to the server. */
	sendAnswer: (answer: string, questionId?: number) => void;
};

const SocketContext = createContext<SocketContextType | null>(null);

/**
 * Socket.IO serializes Date objects to ISO strings over the wire.
 * This restores them back to Date objects so Zod validation (z.date()) passes.
 */
function normalizeJoinDataPacket(data: JoinGameDataPacket): JoinGameDataPacket {
	if (data?.timeline?.sync) {
		return {
			...data,
			timeline: {
				...data.timeline,
				sync: new Date(data.timeline.sync),
			},
		};
	}
	return data;
}

/** Restore Date objects from ISO strings after JSON round-trip through storage */
function deserializeGameState(saved: string): GameState | null {
	try {
		const parsed = JSON.parse(saved);
		if (!parsed?.gameId || !parsed?.type || !parsed?.timeline || !Array.isArray(parsed?.players)) return null;
		return {
			gameId: parsed.gameId,
			type: parsed.type,
			timeline: {
				sync: parsed.timeline.sync ? new Date(parsed.timeline.sync) : null,
				gameTime: parsed.timeline.gameTime,
				phase: parsed.timeline.phase,
			},
			players: parsed.players,
			settings: parsed.settings ?? {},
			state: parsed.state ?? {},
		};
	} catch {
		return null;
	}
}

export function SocketProvider({ children }: { children: React.ReactNode }) {
	const { serverUrl, token, lobby, isInGame, isLoading, activeGameId } = useAuth();
	const [status, setStatus] = useState<SocketStatus>("idle");
	const [error, setError] = useState<string | null>(null);
	const [gameState, setGameState] = useState<GameState | null>(null);
	const [notifications, setNotifications] = useState<GameNotification[]>([]);
	const [locationStatus, setLocationStatus] = useState<SocketContextType["locationStatus"]>("idle");
	const [locationError, setLocationError] = useState<string | null>(null);
	const [hidingZoneGPSCheckFailedState, setHidingZoneGPSCheckFailed] = useState<HidingZoneGPSCheckFailure | null>(
		null,
	);
	const [hidingSpotGPSCheckFailedState, setHidingSpotGPSCheckFailed] = useState<HidingSpotGPSCheckFailure | null>(
		null,
	);
	const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);

	const game = lobby?.find((item) => item.id === activeGameId) ?? lobby?.[0];
	const gameId = game?.id;

	// Load last known game state from storage (for offline/cold start).
	// Only restore when the snapshot belongs to the currently active game.
	useEffect(() => {
		async function loadSavedState() {
			if (!gameId) return;
			const saved = await Storage.getGameData();
			if (!saved) return;
			const restored = deserializeGameState(saved);
			if (restored && restored.gameId === gameId) {
				// Only set if not already populated (e.g. by a fast joinDataPacket)
				setGameState((prev) => prev ?? restored);
			}
		}
		loadSavedState();
	}, [gameId]);

	// Connect/disconnect socket based on auth state
	/* eslint-disable react-hooks/set-state-in-effect -- this effect manages the external
	   socket system; resetting cached React state when the connection target changes is
	   part of that lifecycle, not a derived-value shortcut */
	useEffect(() => {
		// Wait for auth to finish loading before deciding whether to connect
		if (isLoading) return;

		if (!isInGame || !gameId || !serverUrl || !token) {
			if (socketRef.current) {
				socketRef.current.disconnect();
				socketRef.current = null;
				setStatus("idle");
				setError(null);
			}
			setGameState(null);
			setNotifications([]);
			Storage.clearGameData();
			return;
		}

		// Disconnect any existing socket before creating a new one
		if (socketRef.current) {
			socketRef.current.disconnect();
			socketRef.current = null;
		}

		// Reset state from any previously active game while we wait for the join packet
		setGameState(null);
		setNotifications([]);
		setHidingZoneGPSCheckFailed(null);
		setHidingSpotGPSCheckFailed(null);
		setStatus("connecting");
		setError(null);

		const socket = io(serverUrl, {
			path: "/socket.io",
			auth: {
				token: `${gameId}:${token}`,
			},
			transports: ["websocket"],
		}) as Socket<ServerToClientEvents, ClientToServerEvents>;

		socket.on("connect", () => {
			setStatus("connected");
			setError(null);
		});

		socket.on("disconnect", (reason) => {
			setStatus("disconnected");
			if (reason === "io server disconnect") {
				// Server explicitly disconnected us — try to reconnect manually
				socket.connect();
			}
		});

		socket.on("connect_error", (err) => {
			setStatus("error");
			setError(err.message);
		});

		socket.on("general.game.joinDataPacket", (data) => {
			const normalized = normalizeJoinDataPacket(data);
			const parsed = JoinGameDataPacket.safeParse(normalized);
			if (!parsed.success) {
				setError("Received invalid game data packet");
				return;
			}
			setGameState({
				gameId: parsed.data.game.id,
				type: parsed.data.game.type,
				timeline: {
					sync: parsed.data.timeline.sync,
					gameTime: parsed.data.timeline.gameTime,
					phase: parsed.data.timeline.phase,
				},
				players: parsed.data.players,
				settings: parsed.data.game.settings,
				state: parsed.data.state,
			});
		});

		socket.on("general.error", (data) => {
			setError(data.message);
		});

		socket.on("general.notification", (data) => {
			setNotifications((prev) =>
				[{ id: `${Date.now()}`, message: data.message, timestamp: Date.now() }, ...prev].slice(0, 20),
			);
		});

		socket.on("general.shutdown", () => {
			setStatus("shutdown");
		});

		// Timeline events — normalize Date from ISO string sent by socket.io
		const handleTimeline = (data: { sync: Date | string; gameTime?: GameTime }, phase: TimelinePhase) => {
			setGameState((prev) =>
				prev
					? {
							...prev,
							timeline: {
								sync: data.sync ? new Date(data.sync) : prev.timeline.sync,
								gameTime: data.gameTime ?? prev.timeline.gameTime,
								phase,
							},
						}
					: prev,
			);
		};

		socket.on("general.timeline.start", (data) => handleTimeline(data, "in-progress"));
		socket.on("general.timeline.pause", (data) => handleTimeline(data, "paused"));
		socket.on("general.timeline.resume", (data) => handleTimeline(data, "in-progress"));
		socket.on("general.timeline.end", (data) => {
			setGameState((prev) =>
				prev ? { ...prev, timeline: { ...prev.timeline, gameTime: data.gameTime, phase: "ended" } } : prev,
			);
		});

		socket.on("general.state.update", ({ patches }) => {
			setGameState((prev) => {
				if (!prev) return prev;
				try {
					return { ...prev, state: applyPatches(prev.state, patches) };
				} catch {
					setError("Could not apply a game state update");
					return prev;
				}
			});
		});

		socket.on("general.player.isOnlineUpdate", (data) => {
			setGameState((prev) =>
				prev
					? {
							...prev,
							players: prev.players.map((player) =>
								player.id === data.userId ? { ...player, isOnline: data.isOnline } : player,
							),
						}
					: prev,
			);
		});

		socket.on("general.player.positionUpdate", (data) => {
			setGameState((prev) =>
				prev
					? {
							...prev,
							players: prev.players.map((player) =>
								player.id === data.userId
									? { ...player, position: { cords: data.cords, gameTime: data.gameTime } }
									: player,
							),
						}
					: prev,
			);
		});

		socket.on("hideAndSeek.hiders.pickHidingZoneCenter.GPSCheckFailed", (data) => {
			setHidingZoneGPSCheckFailed({ type: data.type });
		});

		socket.on("hideAndSeek.hiders.pickHidingSpot.GPSCheckFailed", (data) => {
			setHidingSpotGPSCheckFailed({ type: data.type });
		});

		socketRef.current = socket;

		return () => {
			socket.disconnect();
			socketRef.current = null;
		};
	}, [isLoading, isInGame, gameId, serverUrl, token]);
	/* eslint-enable react-hooks/set-state-in-effect */

	// Share location while the game is running. Coordinates are GeoJSON order: longitude, latitude.
	// The game clock runs during both the hiding and seeking phases of Hide and Seek, so gating
	// on the timeline phase makes sure hiders report their position throughout the hiding phase —
	// the server falls back to the hiders' latest position for the hiding spot when the hiding
	// time ends, unless the hiders picked one on the map.
	const isGameRunning = gameState?.timeline.phase === "in-progress";
	useEffect(() => {
		let subscription: Location.LocationSubscription | null = null;
		let cancelled = false;

		function sendPosition(coords: Location.LocationObjectCoords) {
			socketRef.current?.emit("general.player.positionUpdate", {
				cords: { type: "Point", coordinates: [coords.longitude, coords.latitude] },
			});
			setLocationStatus("sharing");
		}

		async function startSharing() {
			if (status !== "connected" || !isInGame || !isGameRunning) {
				setLocationStatus("idle");
				return;
			}
			setLocationStatus("requesting");
			setLocationError(null);
			const permission = await Location.requestForegroundPermissionsAsync();
			if (cancelled) return;
			if (!permission.granted) {
				setLocationStatus("denied");
				setLocationError("Location permission is required to share your position.");
				return;
			}
			try {
				// Send an immediate fix so the server has a fresh position right away (e.g. when
				// the game/hiding phase starts), instead of waiting for the watcher to fire.
				const current = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
				if (cancelled) return;
				sendPosition(current.coords);

				subscription = await Location.watchPositionAsync(
					{ accuracy: Location.Accuracy.High, distanceInterval: 10, timeInterval: 5000 },
					({ coords }) => sendPosition(coords),
					(message) => {
						setLocationStatus("error");
						setLocationError(message);
					},
				);
			} catch (locationError) {
				setLocationStatus("error");
				setLocationError(locationError instanceof Error ? locationError.message : "Location sharing failed");
			}
		}

		startSharing();
		return () => {
			cancelled = true;
			subscription?.remove();
		};
	}, [status, isInGame, isGameRunning]);

	// Persist game state to storage (debounced to avoid excessive writes on position updates)
	useEffect(() => {
		if (!gameState) return;
		const timeout = setTimeout(() => {
			Storage.setGameData(gameState);
		}, 1000);
		return () => clearTimeout(timeout);
	}, [gameState]);

	// A successful hiding zone pick replaces hidingZoneCenterId in the mode state —
	// any pending GPS check failure is invalidated by derivation, no effect needed.
	const pickedHidingZoneCenterId = (gameState?.state as { hidingZoneCenterId?: number | null } | undefined)
		?.hidingZoneCenterId;
	const hidingZoneGPSCheckFailed = pickedHidingZoneCenterId != null ? null : hidingZoneGPSCheckFailedState;

	const clearHidingZoneGPSCheckFailed = useCallback(() => setHidingZoneGPSCheckFailed(null), []);

	// Same for the hiding spot: a state patch setting it means the pick went through.
	const pickedHidingSpot = (gameState?.state as { hidingSpot?: Point | null } | undefined)?.hidingSpot;
	const hidingSpotGPSCheckFailed = pickedHidingSpot != null ? null : hidingSpotGPSCheckFailedState;

	const clearHidingSpotGPSCheckFailed = useCallback(() => setHidingSpotGPSCheckFailed(null), []);

	const emit = useCallback((event: keyof ClientToServerEvents, data: unknown) => {
		const socket = socketRef.current;
		if (!socket) return;
		socket.emit(event, data as never);
	}, []);

	// The server does not implement question ask/answer events yet (they are not
	// part of ClientToServerEvents), so these emit nothing the server handles.
	const emitUnknownEvent = useCallback((event: string, data?: unknown) => {
		const socket = socketRef.current;
		if (!socket) return;
		(socket.emit as unknown as (event: string, data?: unknown) => void)(event, data);
	}, []);

	const askQuestion = useCallback(
		(questionId?: number) => {
			emitUnknownEvent("hideAndSeek.question.ask", { questionId });
		},
		[emitUnknownEvent],
	);

	const sendAnswer = useCallback(
		(answer: string, questionId?: number) => {
			emitUnknownEvent("hideAndSeek.question.answer", { questionId, answer });
		},
		[emitUnknownEvent],
	);

	return (
		<SocketContext.Provider
			value={{
				status,
				error,
				isConnected: status === "connected",
				emit,
				gameState,
				notifications,
				locationStatus,
				locationError,
				hidingZoneGPSCheckFailed,
				clearHidingZoneGPSCheckFailed,
				hidingSpotGPSCheckFailed,
				clearHidingSpotGPSCheckFailed,
				askQuestion,
				sendAnswer,
			}}>
			{children}
		</SocketContext.Provider>
	);
}

export function useSocket() {
	const context = useContext(SocketContext);
	if (!context) throw new Error("useSocket must be used within SocketProvider");
	return context;
}
