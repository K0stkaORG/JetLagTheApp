import type { GetDatasetResponse } from "@jetlag/shared-types";
import assert from "node:assert/strict";
import { test } from "node:test";
import { offlineMapStatus, planOfflineMap } from "../src/offline-map-plan";

function dataset(polygon: unknown) {
	return { data: { gameArea: { polygon } } } as GetDatasetResponse;
}

test("plans bounded zoom coverage around the dataset boundary", () => {
	const plan = planOfflineMap(
		dataset({
			type: "Polygon",
			coordinates: [
				[
					[14.4, 50.07],
					[14.43, 50.07],
					[14.43, 50.09],
					[14.4, 50.07],
				],
			],
		}),
	);
	assert(plan);
	assert(plan.bounds[0] < 14.395 && plan.bounds[2] > 14.435);
	assert(plan.bounds[1] < 50.066 && plan.bounds[3] > 50.094);
	assert.equal(plan.minZoom, 10);
	assert.equal(plan.maxZoom, 15);
});

test("rejects missing, invalid and oversized game areas", () => {
	assert.equal(planOfflineMap(dataset(null)), null);
	assert.equal(
		planOfflineMap(
			dataset({
				type: "Polygon",
				coordinates: [
					[
						[-60, 5],
						[30, 5],
						[30, 60],
						[-60, 5],
					],
				],
			}),
		),
		null,
	);
});

test("only shows an offline map as ready when it covers the current dataset revision", () => {
	const plan = {
		area: { type: "Polygon" as const, coordinates: [] },
		bounds: [14, 50, 15, 51] as [number, number, number, number],
		minZoom: 10,
		maxZoom: 14,
	};
	const saved = { status: "Ready offline" as const, version: 2, plan };
	assert.equal(offlineMapStatus(saved, 2, plan), "Ready offline");
	assert.equal(offlineMapStatus(saved, undefined, null), "Ready offline");
	assert.equal(offlineMapStatus(saved, undefined, null, true), "Ready offline");
	assert.equal(offlineMapStatus(saved, 3, plan), "Incomplete");
	assert.equal(offlineMapStatus(saved, 3, plan, true), "Incomplete");
	assert.equal(offlineMapStatus(saved, 2, { ...plan, maxZoom: 15 }), "Incomplete");
	assert.equal(offlineMapStatus(saved, 2, null), "Incomplete");
});

test("keeps a failed dataset load or download start incomplete after an empty storage read", () => {
	const empty = { status: "Not downloaded" as const, plan: null };
	assert.equal(offlineMapStatus(empty, undefined, null, true), "Incomplete");
	assert.equal(offlineMapStatus(empty, 1, null, true), "Incomplete");
	assert.equal(offlineMapStatus(empty, undefined, null), "Not downloaded");
});
