import assert from "node:assert/strict";
import { test } from "node:test";
import { reuseCoverage, unreferencedPacks, type Coverage } from "../src/offline-map-coverage";

test("uses compatible packs across datasets and downloads only the uncovered area and zooms", () => {
	const target: Coverage = { style: "bright", source: "tiles-a", bounds: [0, 0, 4, 4], minZoom: 10, maxZoom: 12 };
	const left: Coverage = { ...target, bounds: [0, 0, 2, 4] };
	const right: Coverage = { ...target, bounds: [2, 0, 4, 4], maxZoom: 11 };
	const result = reuseCoverage(target, [
		{ id: "wrong-style", coverage: { ...target, style: "other" } },
		{ id: "wrong-source", coverage: { ...target, source: "tiles-b" } },
		{ id: "left", coverage: left },
		{ id: "right", coverage: right },
	]);
	assert.deepEqual(result.ids, ["left", "right"]);
	assert.deepEqual(result.missing, [{ ...right, minZoom: 12, maxZoom: 12 }]);
	assert.deepEqual(reuseCoverage(right, [{ id: "whole", coverage: target }]), { ids: ["whole"], missing: [] });
});

test("only removes packs after their final committed or pending reference disappears", () => {
	assert.deepEqual(unreferencedPacks(["shared", "old", "pending"], [["shared"], ["pending"]]), ["old"]);
	assert.deepEqual(unreferencedPacks(["shared", "shared"], []), ["shared"]);
});
