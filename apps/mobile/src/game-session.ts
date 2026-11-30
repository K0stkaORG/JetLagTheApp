import {
	type BaseClientToServerEvents,
	type BaseServerToClientEvents,
	type JoinGameDataPacket,
	type Point,
	type TimelinePhase,
} from "@jetlag/shared-types";
import { applyPatches, enablePatches } from "immer";
import { io, type Socket } from "socket.io-client";
import { parseSnapshot, restoredClock, type SavedGameView } from "./saved-game";

enablePatches();

export type GameAccessRejection = "session-rejected" | "game-access-lost";

export type GameSessionView = {
	snapshot: JoinGameDataPacket | null;
	live: boolean;
	syncedAt: number | null;
	clockReceivedAt: number;
	error: string | null;
	rejection?: GameAccessRejection;
	locationMessage?: string;
	lastPositionConfirmedAt?: number | null;
};

export function openGameSession(
	server: string,
	token: string,
	gameId: number,
	publish: (view: GameSessionView) => void,
	saved?: SavedGameView | null,
	nickname?: string,
	readDevicePosition?: (signal: AbortSignal) => Point | Promise<Point>,
) {
	const address = new URL(server);
	const socket: Socket<BaseServerToClientEvents, BaseClientToServerEvents> = io(address.origin, {
		path: `${address.pathname.replace(/\/+$/, "")}/socket.io`,
		auth: { token: `${gameId}:${token}` },
		autoConnect: false,
		forceNew: true,
		reconnection: false,
		timeout: 8000,
	});
	let snapshot: JoinGameDataPacket | null = null;
	let timeout: ReturnType<typeof setTimeout> | undefined;
	let closed = false;
	let connection = 0;
	let lastSnapshot = saved?.snapshot ?? null;
	let syncedAt = saved?.syncedAt ?? null;
	let clockReceivedAt = saved ? restoredClock(saved, Date.now(), performance.now()) : 0;
	let retryTimer: ReturnType<typeof setTimeout> | undefined;
	let attempts = 0;
	let foreground = false;
	let backgroundAllowed = false;
	let backgroundRun: { since: number; lastFix: number } | null = null;
	let locationRun: AbortController | null = null;
	let locationBusy = false;
	let locationTimer: ReturnType<typeof setTimeout> | undefined;
	let locationMessage = "";
	let lastPositionConfirmedAt: number | null = null;

	let pendingPosition:
		| {
				cords: Point;
				finish: (result: true | "unknown" | Error) => void;
		  }
		| undefined;

	const publishView = (error: string | null = null, rejection?: GameAccessRejection) => {
		syncLocationSharing();
		publish({
			snapshot: lastSnapshot,
			live: snapshot !== null,
			error,
			clockReceivedAt,
			syncedAt,
			rejection,
			locationMessage,
			lastPositionConfirmedAt,
		});
	};
	const confirm = () => {
		lastSnapshot = snapshot;
		syncedAt = Date.now();
		publishView();
	};
	const update = (change: (current: JoinGameDataPacket) => JoinGameDataPacket) => {
		if (!snapshot) return;
		snapshot = change(snapshot);
		confirm();
	};

	const retry = () => {
		if (closed) return;
		connection++;
		pendingPosition?.finish("unknown");
		snapshot = null;
		socket.disconnect();
		// A position queued by Socket.IO belongs to the old connection.
		socket.sendBuffer.length = 0;
		clearTimeout(retryTimer);
		clearTimeout(timeout);
		publishView();
		timeout = setTimeout(() => scheduleRetry("Still waiting for fresh game data."), 10000);
		socket.connect();
	};
	const scheduleRetry = (message: string) => {
		clearTimeout(timeout);
		clearTimeout(retryTimer);
		publishView(message);
		const delay = Math.min(1000 * 2 ** attempts++, 30000);
		retryTimer = setTimeout(retry, delay);
	};
	socket.on("connect_error", (error) => {
		const code = (error as Error & { data?: { code?: unknown } }).data?.code;
		const rejection =
			code === "session-rejected" || error.message === "Authentication failed: Invalid token"
				? "session-rejected"
				: code === "game-access-lost"
					? "game-access-lost"
					: null;
		if (!rejection) {
			scheduleRetry("Could not reach the game server.");
			return;
		}
		clearTimeout(timeout);
		clearTimeout(retryTimer);
		closed = true;
		connection++;
		pendingPosition?.finish("unknown");
		snapshot = null;
		lastSnapshot = null;
		syncedAt = null;
		socket.disconnect();
		publishView(null, rejection);
	});
	socket.on("disconnect", (reason) => {
		if (reason === "io client disconnect") return;
		connection++;
		pendingPosition?.finish("unknown");
		snapshot = null;
		scheduleRetry("Connection lost.");
	});
	socket.on("general.shutdown", () => {
		connection++;
		pendingPosition?.finish("unknown");
		snapshot = null;
		socket.disconnect();
		scheduleRetry("The game server shut down.");
	});
	socket.on("general.error", ({ message }) => {
		if (message === "Cannot update position when the game is not running")
			pendingPosition?.finish(new Error(message));
		publishView(message);
	});
	socket.on("general.game.joinDataPacket", (data) => {
		const parsed = parseSnapshot(data);
		if (!parsed.success || parsed.data.game.id !== gameId) {
			if (!snapshot) scheduleRetry("Received invalid game data.");
			return;
		}
		clearTimeout(timeout);
		clearTimeout(retryTimer);
		attempts = 0;
		snapshot = parsed.data;
		clockReceivedAt = performance.now();
		confirm();
	});

	socket.on("general.state.update", (data) => {
		if (!snapshot) return;
		try {
			const state = applyPatches(snapshot.state, data.patches);
			if (!state || typeof state !== "object" || Array.isArray(state)) throw new Error("Invalid game state");
			update((current) => ({ ...current, state }));
		} catch {
			retry();
		}
	});

	const updateTimeline = (phase: TimelinePhase, gameTime?: number, sync?: Date) => {
		if (!snapshot) return;
		clockReceivedAt = performance.now();
		update((current) => ({
			...current,
			timeline: {
				phase,
				gameTime: gameTime ?? current.timeline.gameTime,
				sync: sync ? new Date(sync) : current.timeline.sync,
			},
		}));
	};
	socket.on("general.timeline.start", ({ sync }) => updateTimeline("in-progress", 0, sync));
	socket.on("general.timeline.pause", ({ gameTime, sync }) => updateTimeline("paused", gameTime, sync));
	socket.on("general.timeline.resume", ({ gameTime, sync }) => updateTimeline("in-progress", gameTime, sync));
	socket.on("general.timeline.end", ({ gameTime }) => updateTimeline("ended", gameTime));

	socket.on("general.player.isOnlineUpdate", ({ userId, isOnline }) =>
		update((current) => ({
			...current,
			players: current.players.map((player) => (player.id === userId ? { ...player, isOnline } : player)),
		})),
	);
	socket.on("general.player.positionUpdate", ({ userId, cords, gameTime }) => {
		const pending = pendingPosition;
		if (
			pending &&
			snapshot?.players.some((player) => player.id === userId && player.nickname === nickname) &&
			pending.cords.coordinates[0] === cords.coordinates[0] &&
			pending.cords.coordinates[1] === cords.coordinates[1]
		) {
			lastPositionConfirmedAt = Date.now();
			locationMessage = "";
			pending.finish(true);
		}
		update((current) => ({
			...current,
			players: current.players.map((player) =>
				player.id === userId ? { ...player, position: { cords, gameTime } } : player,
			),
		}));
	});

	async function sendPosition(readPosition: () => Point | Promise<Point>, current = () => true) {
		const canSend = () => socket.connected && snapshot?.timeline.phase === "in-progress";
		if (!canSend()) return false;
		const startedOn = connection;
		const cords = await readPosition();
		if (startedOn !== connection || !canSend() || !current()) return false;
		if (pendingPosition) return false;
		return new Promise<true | "unknown">((resolve, reject) => {
			const timer = setTimeout(retry, 8000);
			pendingPosition = {
				cords,
				finish(result) {
					clearTimeout(timer);
					pendingPosition = undefined;
					if (result === "unknown") locationMessage = "Location sharing stalled.";
					if (result instanceof Error) reject(result);
					else resolve(result);
				},
			};
			socket.emit("general.player.positionUpdate", { cords });
		});
	}

	function syncLocationSharing() {
		if (!closed && backgroundAllowed && !foreground && socket.connected && snapshot?.timeline.phase === "in-progress") {
			backgroundRun ??= { since: Date.now(), lastFix: 0 };
		} else {
			backgroundRun = null;
		}
		if (!readDevicePosition || !foreground || !socket.connected || snapshot?.timeline.phase !== "in-progress") {
			locationRun?.abort();
			locationRun = null;
			clearTimeout(locationTimer);
			locationTimer = undefined;
			return;
		}
		locationRun ??= new AbortController();
		if (!locationBusy && locationTimer === undefined) locationTimer = setTimeout(shareLocation, 0);
	}

	async function shareLocation() {
		locationTimer = undefined;
		const run = locationRun;
		if (!run || !readDevicePosition) return;
		const current = () => run === locationRun;
		locationBusy = true;
		let message = "";
		try {
			const result = await sendPosition(() => readDevicePosition(run.signal), current);
			if (result !== true) message = locationMessage;
		} catch (error) {
			message = error instanceof Error ? error.message : "Device location is unavailable.";
		} finally {
			locationBusy = false;
			if (current()) {
				locationTimer = setTimeout(shareLocation, 5000);
				if (locationMessage !== message) {
					locationMessage = message;
					publishView();
				}
			} else {
				syncLocationSharing();
			}
		}
	}

	retry();
	return {
		retry,
		retryIfWaiting() {
			if (!snapshot) retry();
		},
		sendPosition,
		setLocationForeground(visible: boolean) {
			const returning = visible && !foreground;
			foreground = visible;
			if (returning && snapshot?.timeline.phase === "in-progress" &&
				(lastPositionConfirmedAt === null || Date.now() - lastPositionConfirmedAt > 15000)) {
				locationMessage = "Waiting for a fresh location update.";
				publishView();
			} else {
				syncLocationSharing();
			}
		},
		setLocationBackgroundAllowed(allowed: boolean) {
			backgroundAllowed = allowed;
			syncLocationSharing();
		},
		async shareBackgroundPosition(cords: Point, timestamp: number) {
			const run = backgroundRun;
			if (!run || pendingPosition || timestamp <= run.since ||
				Date.now() - timestamp > 15000 || timestamp - run.lastFix < 5000) return false;
			run.lastFix = timestamp;
			try {
				return await sendPosition(() => cords, () => run === backgroundRun);
			} catch (error) {
				locationMessage = error instanceof Error ? error.message : "Location sharing stalled.";
				publishView();
				return false;
			}
		},
		close() {
			closed = true;
			foreground = false;
			syncLocationSharing();
			connection++;
			pendingPosition?.finish("unknown");
			snapshot = null;
			clearTimeout(timeout);
			clearTimeout(retryTimer);
			socket.removeAllListeners();
			socket.disconnect();
		},
	};
}
