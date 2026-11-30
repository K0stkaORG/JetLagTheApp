import assert from "node:assert/strict";
import { test } from "node:test";
import { visibleMapOverlays } from "../src/map-overlays";

test("the map overlays are visible by default when available", () => {
	assert.deepEqual(visibleMapOverlays(undefined, true), {
		gameArea: true,
		playerMarkers: true,
		possibleArea: true,
	});
	assert.equal(visibleMapOverlays(undefined, false).possibleArea, false);
});

test("each Debug toggle hides only its own overlay", () => {
	assert.deepEqual(visibleMapOverlays({ gameArea: false }, true), {
		gameArea: false,
		playerMarkers: true,
		possibleArea: true,
	});
	assert.deepEqual(visibleMapOverlays({ playerMarkers: false }, true), {
		gameArea: true,
		playerMarkers: false,
		possibleArea: true,
	});
	assert.deepEqual(visibleMapOverlays({ possibleArea: false }, true), {
		gameArea: true,
		playerMarkers: true,
		possibleArea: false,
	});
	assert.equal(visibleMapOverlays({ possibleArea: true }, false).possibleArea, false);
});
