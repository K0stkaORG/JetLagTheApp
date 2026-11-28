import { JoinGameDataPacket, type GameType } from "@jetlag/shared-types";
import type { GameSessionView } from "./game-session";

export type SelectedGame = { id: number; type: GameType; selectionId: string; datasetId?: number };
export type SavedGameScope = { server: string; nickname: string; game: SelectedGame };
export type SavedGameView = {
	scope: SavedGameScope;
	snapshot: JoinGameDataPacket;
	syncedAt: number;
	clockAt: number;
};

export function parseSnapshot(data: unknown) {
	if (!data || typeof data !== "object" || !("timeline" in data)) return JoinGameDataPacket.safeParse(data);
	const timeline = data.timeline;
	if (!timeline || typeof timeline !== "object" || !("sync" in timeline) || typeof timeline.sync !== "string") {
		return JoinGameDataPacket.safeParse(data);
	}
	return JoinGameDataPacket.safeParse({ ...data, timeline: { ...timeline, sync: new Date(timeline.sync) } });
}

export function readSavedView(raw: string | null, scope: SavedGameScope): SavedGameView | null {
	try {
		const saved = raw ? JSON.parse(raw) : null;
		if (
			saved?.scope?.server !== scope.server ||
			saved.scope.nickname !== scope.nickname ||
			saved.scope.game?.id !== scope.game.id ||
			saved.scope.game?.selectionId !== scope.game.selectionId ||
			!Number.isFinite(saved.clockAt) ||
			!Number.isFinite(saved.syncedAt)
		)
			return null;
		const snapshot = parseSnapshot(saved.snapshot);
		if (!snapshot.success || snapshot.data.game.id !== scope.game.id || snapshot.data.game.type !== scope.game.type)
			return null;
		return { scope, snapshot: snapshot.data, syncedAt: saved.syncedAt, clockAt: saved.clockAt };
	} catch {
		return null;
	}
}

export function restoredClock(saved: SavedGameView, wallNow: number, monotonicNow: number) {
	return monotonicNow - Math.max(0, wallNow - saved.clockAt);
}

export function saveableView(view: GameSessionView, scope: SavedGameScope): SavedGameView | null {
	if (!view.live || !view.snapshot || view.syncedAt === null) return null;
	return {
		scope,
		snapshot: view.snapshot,
		syncedAt: view.syncedAt,
		clockAt: Date.now() - Math.max(0, performance.now() - view.clockReceivedAt),
	};
}
