import assert from "node:assert/strict";
import { test } from "node:test";
import { lobbyClock } from "../src/lobby-clock";

test("running lobby clocks advance and accept a backwards server correction", () => {
	assert.equal(lobbyClock({ phase: "in-progress", gameTime: 8_000 }, 1_000, 4_000), 11_000);
	assert.equal(lobbyClock({ phase: "in-progress", gameTime: 6_000 }, 4_000, 4_000), 6_000);
});

test("a scheduled countdown waits at zero for server confirmation", () => {
	const sample = { phase: "not-started", gameTime: -5_500 } as const;
	assert.equal(lobbyClock(sample, 1_000, 3_000), 4_000);
	assert.equal(lobbyClock(sample, 1_000, 9_000), 0);
});

test("paused and ended clocks stay fixed", () => {
	for (const phase of ["paused", "ended"] as const) {
		assert.equal(lobbyClock({ phase, gameTime: 9_000 }, 1_000, 10_000), 9_000);
	}
});
