import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

export type Settings = {
	server: string;
	session?: { token: string; nickname: string };
};

const key = "jetlag_mobile_settings_v1";
let browserSettings: Settings | null = null;

export async function readSettings(): Promise<Settings | null> {
	if (Platform.OS === "web") return browserSettings;
	const saved = await SecureStore.getItemAsync(key);
	try {
		const value = saved ? JSON.parse(saved) : null;
		if (typeof value?.server !== "string") return null;
		if (typeof value.session?.token === "string" && typeof value.session?.nickname === "string") {
			return { server: value.server, session: value.session };
		}
		return { server: value.server };
	} catch {
		return null;
	}
}

export async function saveSettings(settings: Settings | null) {
	if (Platform.OS === "web") {
		browserSettings = settings;
	} else if (settings) {
		await SecureStore.setItemAsync(key, JSON.stringify(settings));
	} else {
		await SecureStore.deleteItemAsync(key);
	}
}
