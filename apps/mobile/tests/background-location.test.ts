import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";

const source = ts.transpile(readFileSync(resolve(__dirname, "../src/background-location.ts"), "utf8"), {
	module: ts.ModuleKind.CommonJS,
});

function nativeLocation(platform: "ios" | "android") {
	let started = false;
	let receiveTask!: (event: { error?: Error; data?: { locations: { timestamp: number }[] } }) => Promise<void>;
	const appState = { currentState: "background" };
	const exports = {} as typeof import("../src/background-location");
	const modules = {
		"react-native": { Platform: { OS: platform }, AppState: appState },
		"expo-task-manager": {
			isAvailableAsync: async () => true,
			defineTask: (_name: string, task: typeof receiveTask) => {
				receiveTask = task;
			},
		},
		"expo-location": {
			Accuracy: { Balanced: 1 },
			hasStartedLocationUpdatesAsync: async () => started,
			startLocationUpdatesAsync: async () => {
				started = true;
			},
			stopLocationUpdatesAsync: async () => {
				started = false;
			},
		},
	};
	runInNewContext(source, { exports, require: (name: keyof typeof modules) => modules[name] });
	return { ...exports, appState, task: receiveTask, started: () => started };
}

test("starts an authorized iOS listener while hidden and disables it on a task error", async () => {
	const native = nativeLocation("ios");
	const fixes: number[] = [];
	let errors = 0;
	assert.equal(
		await native.setBackgroundLocation({
			receiveFix: async ({ timestamp }) => fixes.push(timestamp),
			onError: () => errors++,
		}),
		true,
	);
	await native.task({ data: { locations: [{ timestamp: 2 }, { timestamp: 1 }] } });
	await native.task({ error: new Error("Native location failed") });
	await native.task({ data: { locations: [{ timestamp: 3 }] } });
	assert.deepEqual(fixes, [2]);
	assert.equal(errors, 1);
	assert.equal(native.started(), false);
});

test("Android starts the service while visible and reuses it while hidden", async () => {
	const native = nativeLocation("android");
	const listener = { receiveFix: async () => {}, onError: () => {} };
	assert.equal(await native.setBackgroundLocation(listener), false);
	assert.equal(native.started(), false);
	native.appState.currentState = "active";
	assert.equal(await native.setBackgroundLocation(listener), true);
	native.appState.currentState = "background";
	assert.equal(await native.setBackgroundLocation(listener), true);
});
