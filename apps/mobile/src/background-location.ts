import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { Platform } from "react-native";

const taskName = "jetlag-live-game-location";
type ReceiveFix = (fix: Location.LocationObject) => Promise<unknown>;

let receiveFix: ReceiveFix | undefined;
let registration = Promise.resolve();

export const supportsBackgroundLocation = Platform.OS === "android" || Platform.OS === "ios";

if (supportsBackgroundLocation) {
	TaskManager.defineTask<{ locations: Location.LocationObject[] }>(taskName, async ({ data, error }) => {
		const receive = receiveFix;
		if (!receive || error || !data) return;
		const latest = data.locations.reduce<Location.LocationObject | undefined>(
			(fix, next) => (!fix || next.timestamp > fix.timestamp ? next : fix),
			undefined,
		);
		if (latest) await receive(latest);
	});
}

export function setBackgroundLocation(receive?: ReceiveFix) {
	receiveFix = receive;
	if (!supportsBackgroundLocation) return Promise.resolve();
	const update = registration.then(async () => {
		if (receive !== receiveFix) return;
		if (!(await TaskManager.isAvailableAsync())) {
			if (receive) throw new Error("Background location is unavailable.");
			return;
		}
		const started = await Location.hasStartedLocationUpdatesAsync(taskName);
		if (receive && !started) {
			await Location.startLocationUpdatesAsync(taskName, {
				accuracy: Location.Accuracy.Balanced,
				timeInterval: 5000,
				pausesUpdatesAutomatically: false,
				showsBackgroundLocationIndicator: true,
				foregroundService: {
					notificationTitle: "JetLag location sharing",
					notificationBody: "Your game can receive your location while JetLag is in the background.",
					killServiceOnDestroy: true,
				},
			});
		} else if (!receive && started) {
			await Location.stopLocationUpdatesAsync(taskName);
		}
	});
	registration = update.catch(() => undefined);
	return update;
}
