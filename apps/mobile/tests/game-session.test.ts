import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import type { Point } from "@jetlag/shared-types";
import { Server } from "socket.io";
import { openGameSession, type GameSessionView } from "../src/game-session";
import type { SavedGameView } from "../src/saved-game";

test("joining waits for the selected snapshot and recovers from a failed patch", async () => {
	const http = createServer();
	const server = new Server(http, { path: "/jetlag/socket.io" });
	const views: GameSessionView[] = [];
	http.listen(0, "127.0.0.1");
	await once(http, "listening");
	const address = http.address();
	assert(address && typeof address !== "string");
	const connected = once(server, "connection", { signal: AbortSignal.timeout(5000) });
	const session = openGameSession(
		`http://127.0.0.1:${address.port}/jetlag`,
		"fixture-token",
		42,
		(view) => views.push(view),
		null,
		"Runner",
	);
	try {
		const [socket] = await connected;
		assert.equal(socket.handshake.auth.token, "42:fixture-token");
		assert.equal(views.at(-1)?.snapshot, null);
		assert.equal(await session.sendPosition(() => ({ type: "Point", coordinates: [14, 50] })), false);

		const snapshot = {
			game: { id: 42, type: "hideAndSeek", settings: {} },
			timeline: { sync: new Date().toISOString(), phase: "in-progress", gameTime: 1000 },
			players: [
				{
					id: 1,
					nickname: "Runner",
					colors: { light: "#fff", dark: "#000" },
					isOnline: true,
					position: { cords: { type: "Point", coordinates: [0, 0] }, gameTime: 0 },
				},
			],
			state: { gamePhase: "hiding" },
		};
		socket.emit("general.game.joinDataPacket", { ...snapshot, game: { ...snapshot.game, id: 99 } });
		await waitFor(() => Boolean(views.at(-1)?.error));
		assert.equal(views.at(-1)?.snapshot, null);
		socket.emit("general.game.joinDataPacket", snapshot);
		await waitFor(() => views.at(-1)?.snapshot?.state.gamePhase === "hiding");
		const position = once(socket, "general.player.positionUpdate", { signal: AbortSignal.timeout(5000) });
		const sent = session.sendPosition(() => ({ type: "Point", coordinates: [14, 50] }));
		const [data] = await position;
		assert.deepEqual(data, { cords: { type: "Point", coordinates: [14, 50] } });
		socket.emit("general.player.positionUpdate", { userId: 1, cords: data.cords, gameTime: 1500 });
		assert.equal(await sent, true);

		socket.emit("general.state.update", { patches: [{ op: "replace", path: ["gamePhase"], value: "seeking" }] });
		await waitFor(() => views.at(-1)?.snapshot?.state.gamePhase === "seeking");
		const pendingPosition = Promise.withResolvers<{ type: "Point"; coordinates: [number, number] }>();
		const sendFromOldConnection = session.sendPosition(() => pendingPosition.promise);
		const unconfirmed = once(socket, "general.player.positionUpdate", { signal: AbortSignal.timeout(5000) });
		const interrupted = session.sendPosition(() => ({ type: "Point", coordinates: [15, 51] }));
		const [unconfirmedData] = await unconfirmed;
		let replayed = false;
		server.once("connection", (replacement) => {
			replacement.on("general.player.positionUpdate", () => {
				replayed = true;
			});
		});
		const reconnected = once(server, "connection", { signal: AbortSignal.timeout(5000) });
		socket.emit("general.state.update", { patches: [{ op: "replace", path: ["missing", "field"], value: 1 }] });
		const [replacement] = await reconnected;
		assert.equal(await interrupted, "unknown");
		socket.emit("general.player.positionUpdate", { userId: 1, cords: unconfirmedData.cords, gameTime: 1900 });
		assert.equal(views.at(-1)?.live, false);
		assert.equal(views.at(-1)?.snapshot?.state.gamePhase, "seeking");
		assert.equal(await session.sendPosition(() => ({ type: "Point", coordinates: [14, 50] })), false);
		replacement.emit("general.game.joinDataPacket", snapshot);
		await waitFor(() => views.at(-1)?.snapshot?.state.gamePhase === "hiding");
		pendingPosition.resolve({ type: "Point", coordinates: [14, 50] });
		assert.equal(await sendFromOldConnection, false);
		replacement.emit("general.timeline.pause", { gameTime: 2100, sync: new Date().toISOString() });
		await waitFor(() => views.at(-1)?.snapshot?.timeline.phase === "paused");
		assert.equal(views.at(-1)?.snapshot?.timeline.gameTime, 2100);
		const retries = once(server, "connection", { signal: AbortSignal.timeout(5000) });
		replacement.disconnect();
		const [recovered] = await retries;
		assert.equal(views.at(-1)?.live, false);
		assert.equal(views.at(-1)?.snapshot?.timeline.gameTime, 2100);
		assert.equal(await session.sendPosition(() => ({ type: "Point", coordinates: [14, 50] })), false);
		recovered.emit("general.game.joinDataPacket", snapshot);
		await waitFor(() => views.at(-1)?.live === true);
		assert.equal(views.at(-1)?.snapshot?.timeline.gameTime, 1000);
		recovered.emit("general.timeline.pause", { gameTime: 2100, sync: new Date().toISOString() });
		await waitFor(() => views.at(-1)?.snapshot?.timeline.phase === "paused");
		assert.equal(await session.sendPosition(() => ({ type: "Point", coordinates: [14, 50] })), false);
		assert.equal(replayed, false);
		const published = views.length;
		session.close();
		const nextViews: GameSessionView[] = [];
		const newGame = once(server, "connection", { signal: AbortSignal.timeout(5000) });
		const nextSession = openGameSession(`http://127.0.0.1:${address.port}/jetlag`, "new-token", 99, (view) =>
			nextViews.push(view),
		);
		try {
			const [nextSocket] = await newGame;
			assert.equal(nextSocket.handshake.auth.token, "99:new-token");
			recovered.emit("general.game.joinDataPacket", snapshot);
			nextSocket.emit("general.game.joinDataPacket", { ...snapshot, game: { ...snapshot.game, id: 99 } });
			await waitFor(() => nextViews.at(-1)?.live === true);
			assert.equal(views.length, published);
			assert.equal(nextViews.at(-1)?.snapshot?.game.id, 99);
		} finally {
			nextSession.close();
		}
		assert.equal(await session.sendPosition(() => ({ type: "Point", coordinates: [14, 50] })), false);
	} finally {
		session.close();
		await server.close();
	}
});

test("temporary connection failure retries while explicit access rejections stop the session", async () => {
	const http = createServer();
	const server = new Server(http);
	const attempts = new Map<string, number>();
	server.use((socket, next) => {
		const key = socket.handshake.auth.token as string;
		attempts.set(key, (attempts.get(key) ?? 0) + 1);
		const code = key.split(":")[1];
		if (code === "session-rejected") return next(new Error("Authentication failed: Invalid token"));
		if (code === "temporary")
			return next(new Error("Authentication failed: User 1 does not have access to game 42"));
		next(Object.assign(new Error("Connection rejected"), { data: { code } }));
	});
	http.listen(0, "127.0.0.1");
	await once(http, "listening");
	const address = http.address();
	assert(address && typeof address !== "string");
	const views = new Map<string, GameSessionView>();
	const keys = ["temporary", "session-rejected", "game-access-lost"];
	const host = `http://127.0.0.1:${address.port}`;
	const saved: SavedGameView = {
		scope: { server: host, nickname: "Runner", game: { id: 42, type: "hideAndSeek", selectionId: "fixture" } },
		snapshot: {
			game: { id: 42, type: "hideAndSeek", settings: {} },
			timeline: { sync: new Date(), phase: "paused", gameTime: 5000 },
			players: [],
			state: {},
		},
		syncedAt: Date.now(),
		clockAt: Date.now(),
	};
	const sessions = keys.map((key) => openGameSession(host, key, 42, (view) => views.set(key, view), saved));
	try {
		await waitFor(() => (attempts.get("42:temporary") ?? 0) >= 2);
		assert.equal(views.get("temporary")?.rejection, undefined);
		assert.equal(views.get("temporary")?.snapshot?.timeline.gameTime, 5000);
		assert.equal(views.get("temporary")?.live, false);
		assert.equal(views.get("session-rejected")?.snapshot, null);
		assert.equal(views.get("game-access-lost")?.snapshot, null);
		assert.equal(views.get("session-rejected")?.rejection, "session-rejected");
		assert.equal(views.get("game-access-lost")?.rejection, "game-access-lost");
		assert.equal(attempts.get("42:session-rejected"), 1);
		assert.equal(attempts.get("42:game-access-lost"), 1);
	} finally {
		sessions.forEach((session) => session.close());
		await server.close();
	}
});

test("location sharing uses fresh fixes from the selected running game", async () => {
	const http = createServer();
	const server = new Server(http);
	http.listen(0, "127.0.0.1");
	await once(http, "listening");
	const address = http.address();
	assert(address && typeof address !== "string");
	const connected = once(server, "connection", { signal: AbortSignal.timeout(5000) });
	const views: GameSessionView[] = [];
	const firstFix = Promise.withResolvers<{ type: "Point"; coordinates: [number, number] }>();
	let reads = 0;
	let readSignal: AbortSignal | undefined;
	const snapshot: SavedGameView["snapshot"] = {
		game: { id: 42, type: "hideAndSeek", settings: {} },
		timeline: { sync: new Date(), phase: "in-progress", gameTime: 1000 },
		players: [
			{
				id: 1,
				nickname: "Runner",
				colors: { light: "#fff", dark: "#000" },
				isOnline: true,
				position: { cords: { type: "Point", coordinates: [0, 0] }, gameTime: 0 },
			},
		],
		state: { gamePhase: "hiding" },
	};
	const host = `http://127.0.0.1:${address.port}`;
	const session = openGameSession(
		host,
		"fixture-token",
		42,
		(view) => views.push(view),
		{
			scope: { server: host, nickname: "Runner", game: { id: 42, type: "hideAndSeek", selectionId: "fixture" } },
			snapshot,
			syncedAt: Date.now(),
			clockAt: Date.now(),
		},
		"Runner",
		(signal) => {
			readSignal = signal;
			if (++reads === 1) return firstFix.promise;
			if (reads === 3) throw new Error("Device location is unavailable.");
			return { type: "Point", coordinates: [15, 51] };
		},
	);

	try {
		const [socket] = await connected;
		session.setLocationForeground(true);
		assert.equal(views.at(-1)?.live, false);
		assert.equal(reads, 0);
		socket.emit("general.game.joinDataPacket", snapshot);
		await waitFor(() => reads === 1);
		socket.emit("general.timeline.pause", { gameTime: 1000, sync: new Date() });
		await waitFor(() => views.at(-1)?.snapshot?.timeline.phase === "paused");
		assert.equal(readSignal?.aborted, true);
		socket.emit("general.timeline.resume", { gameTime: 1000, sync: new Date() });
		await waitFor(() => views.at(-1)?.snapshot?.timeline.phase === "in-progress");
		const received = once(socket, "general.player.positionUpdate", { signal: AbortSignal.timeout(5000) });
		firstFix.resolve({ type: "Point", coordinates: [14, 50] });
		const [data] = await received;
		assert.deepEqual(data, { cords: { type: "Point", coordinates: [15, 51] } });
		assert.equal(views.at(-1)?.lastPositionConfirmedAt, null);
		socket.emit("general.player.positionUpdate", { userId: 1, cords: data.cords, gameTime: 1500 });
		await waitFor(() => Boolean(views.at(-1)?.lastPositionConfirmedAt));
		session.setLocationForeground(false);
		assert.equal(readSignal?.aborted, true);
		const staleFixAt = Date.now() - 1000;
		const cords: Point = { type: "Point", coordinates: [16, 52] };
		assert.equal(await session.shareBackgroundPosition(cords, Date.now()), false);
		session.setLocationBackgroundAllowed(true);
		assert.equal(await session.shareBackgroundPosition(cords, staleFixAt), false);
		await delay(5);
		const backgroundUpdate = once(socket, "general.player.positionUpdate", { signal: AbortSignal.timeout(5000) });
		const result = session.shareBackgroundPosition(cords, Date.now());
		const [backgroundData] = await backgroundUpdate;
		assert.deepEqual(backgroundData, { cords });
		socket.emit("general.player.positionUpdate", { userId: 1, cords, gameTime: 1600 });
		assert.equal(await result, true);
		socket.emit("general.timeline.pause", { gameTime: 1600, sync: new Date() });
		await waitFor(() => views.at(-1)?.snapshot?.timeline.phase === "paused");
		const pausedFixAt = Date.now();
		assert.equal(await session.shareBackgroundPosition(cords, pausedFixAt), false);
		socket.emit("general.timeline.resume", { gameTime: 1600, sync: new Date() });
		await waitFor(() => views.at(-1)?.snapshot?.timeline.phase === "in-progress");
		assert.equal(await session.shareBackgroundPosition(cords, pausedFixAt), false);
		session.setLocationBackgroundAllowed(false);
		assert.equal(await session.shareBackgroundPosition(cords, Date.now()), false);
		const lastBackgroundConfirmation = views.at(-1)?.lastPositionConfirmedAt;
		session.setLocationForeground(true);
		await waitFor(() => views.at(-1)?.locationMessage === "Device location is unavailable.");
		assert.equal(views.at(-1)?.lastPositionConfirmedAt, lastBackgroundConfirmation);
	} finally {
		session.close();
		await server.close();
	}
});

async function waitFor(condition: () => boolean) {
	const timeout = Date.now() + 5000;
	while (!condition()) {
		assert(Date.now() < timeout, "expected game update");
		await delay(10);
	}
}
