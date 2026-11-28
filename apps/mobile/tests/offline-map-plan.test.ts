import type { GetDatasetResponse } from "@jetlag/shared-types";
import assert from "node:assert/strict";
import { test } from "node:test";
import { planOfflineMap } from "../src/offline-map-plan";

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
