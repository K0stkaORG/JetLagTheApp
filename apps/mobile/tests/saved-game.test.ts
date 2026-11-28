import assert from "node:assert/strict";
import { test } from "node:test";
import { readSavedView, restoredClock } from "../src/saved-game";

const scope = {
	server: "https://jetlag.example.com",
	nickname: "Runner",
	game: { id: 42, type: "hideAndSeek", selectionId: "first" },
} as const;
const saved = {
	scope,
	snapshot: {
		game: { id: 42, type: "hideAndSeek", settings: {} },
		timeline: { sync: "2026-11-29T00:00:00.000Z", gameTime: 5000, phase: "in-progress" },
		players: [],
		state: {},
	},
	syncedAt: 2000,
	clockAt: 1000,
};

test("only the selected game's readable saved view survives an offline restart", () => {
	const raw = JSON.stringify(saved);
	const view = readSavedView(raw, scope);
	assert(view);
	assert.equal(view.snapshot.game.id, 42);
	assert.equal(view.syncedAt, 2000);
	assert.equal(restoredClock(view, 11_000, 100), -9900);
	assert.equal(readSavedView("{", scope), null);
	assert.equal(readSavedView(raw, { ...scope, server: "https://other.example.com" }), null);
	assert.equal(readSavedView(raw, { ...scope, nickname: "Other" }), null);
	assert.equal(readSavedView(raw, { ...scope, game: { ...scope.game, id: 43 } }), null);
	assert.equal(readSavedView(raw, { ...scope, game: { ...scope.game, selectionId: "second" } }), null);
	assert.equal(
		readSavedView(JSON.stringify({ ...saved, snapshot: { ...saved.snapshot, players: null } }), scope),
		null,
	);
	assert.equal(
		readSavedView(
			JSON.stringify({
				...saved,
				snapshot: { ...saved.snapshot, timeline: { ...saved.snapshot.timeline, sync: null } },
			}),
			scope,
		),
		null,
	);
});
