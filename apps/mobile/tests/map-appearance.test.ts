import assert from "node:assert/strict";
import { test } from "node:test";
import { basemapStyle } from "../src/offline-map-plan";

test("dark appearance uses the public dark basemap only with a connection", () => {
	const bright = "https://tiles.openfreemap.org/styles/bright";
	assert.equal(basemapStyle(bright, true, true), "https://tiles.openfreemap.org/styles/dark");
	assert.equal(basemapStyle(bright, true, false), bright);
	assert.equal(basemapStyle(bright, false, true), bright);
});

test("appearance preserves the configured style for custom downloaded maps", () => {
	const custom = "https://maps.example.org/style.json";
	assert.equal(basemapStyle(custom, true, true), custom);
	assert.equal(basemapStyle(custom, true, false), custom);
});
