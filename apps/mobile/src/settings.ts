import { DatasetIdSchema, GameIdSchema, GameTypeSchema } from "@jetlag/shared-types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { readSavedView, type SavedGameScope, type SavedGameView, type SelectedGame } from "./saved-game";

export type Settings = {
	server: string;
	session?: { token: string; nickname: string };
	selectedGame?: SelectedGame;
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
			const selection = value.selectedGame;
			const id = GameIdSchema.safeParse(selection?.id);
			const type = GameTypeSchema.safeParse(selection?.type);
			const dataset = DatasetIdSchema.safeParse(selection?.datasetId);
			const selectedGame =
				id.success && type.success && typeof selection.selectionId === "string"
					? {
							id: id.data,
							type: type.data,
							selectionId: selection.selectionId,
							datasetId: dataset.success ? dataset.data : undefined,
						}
					: undefined;
			return { server: value.server, session: value.session, selectedGame };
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

const savedViewKey = "jetlag_saved_game_view_v1";
let viewWrites = Promise.resolve();

export async function loadSavedGame(scope: SavedGameScope) {
	await viewWrites;
	const raw = await AsyncStorage.getItem(savedViewKey).catch(() => null);
	return readSavedView(raw, scope);
}

export function storeSavedGame(view: SavedGameView) {
	viewWrites = viewWrites.then(() => AsyncStorage.setItem(savedViewKey, JSON.stringify(view))).catch(() => {});
}

export function clearSavedGame() {
	viewWrites = viewWrites.then(() => AsyncStorage.removeItem(savedViewKey)).catch(() => {});
	return viewWrites;
}
