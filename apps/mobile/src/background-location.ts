import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { AppState, Platform } from "react-native";

const taskName = "jetlag-live-game-location";
type BackgroundListener = {
	receiveFix: (fix: Location.LocationObject) => Promise<unknown>;
	onError: () => void;
};

let listener: BackgroundListener | undefined;
let registration = Promise.resolve();
let startedInProcess = false;

export const supportsBackgroundLocation = Platform.OS === "android" || Platform.OS === "ios";

if (supportsBackgroundLocation) {
	TaskManager.defineTask<{ locations: Location.LocationObject[] }>(taskName, async ({ data, error }) => {
		const current = listener;
		if (!current) return;
		if (error) {
			current.onError();
			await setBackgroundLocation().catch(() => undefined);
			return;
		}
		if (!data) return;
		const latest = data.locations.reduce<Location.LocationObject | undefined>(
			(fix, next) => (!fix || next.timestamp > fix.timestamp ? next : fix),
			undefined,
		);
		if (latest) await current.receiveFix(latest);
	});
}

export function setBackgroundLocation(next?: BackgroundListener): Promise<boolean> {
	listener = next;
	if (!supportsBackgroundLocation) return Promise.resolve(false);
	const update = registration.then(async () => {
		if (next !== listener) return false;
		if (!(await TaskManager.isAvailableAsync())) {
			if (next) throw new Error("Background location is unavailable.");
			return false;
		}
		const started = await Location.hasStartedLocationUpdatesAsync(taskName);
		if (next !== listener) return false;
		// Android can restore the task after a restart without its foreground service.
		if (next && (!started || (Platform.OS === "android" && !startedInProcess))) {
			// Android requires a visible activity to start the location foreground service.
			if (Platform.OS === "android" && AppState.currentState !== "active") return false;
			await Location.startLocationUpdatesAsync(taskName, {
				accuracy: Location.Accuracy.High,
				timeInterval: 5000,
				pausesUpdatesAutomatically: false,
				showsBackgroundLocationIndicator: true,
				foregroundService: {
					notificationTitle: "JetLag location sharing",
					notificationBody: "Your game can receive your location while JetLag is in the background.",
					killServiceOnDestroy: true,
				},
			});
			startedInProcess = true;
		} else if (!next && started) {
			await Location.stopLocationUpdatesAsync(taskName);
			startedInProcess = false;
		}
		return next !== undefined && next === listener;
	});
	registration = update.then(
		() => undefined,
		() => undefined,
	);
	return update;
}
