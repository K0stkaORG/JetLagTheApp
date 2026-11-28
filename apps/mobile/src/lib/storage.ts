import type { User } from "@jetlag/shared-types";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

type SignIn = { serverUrl: string; token: string; user: User };
const SIGN_IN_KEY = "jetlag_sign_in";
let webSignIn: SignIn | null = null;

const STORAGE_KEYS = {
	SERVER_URL: "jetlag_server_url",
	AUTH_TOKEN: "jetlag_auth_token",
	AUTH_USER: "jetlag_auth_user",
	IS_IN_GAME: "jetlag_is_in_game",
	LOBBY: "jetlag_lobby",
	GAME_DATA: "jetlag_game_data",
	DATASETS: "jetlag_datasets",
	ACTIVE_GAME_ID: "jetlag_active_game_id",
	LAYER_VISIBILITY: "jetlag_layer_visibility",
} as const;

export const Storage = {
	async getServerUrl(): Promise<string | null> {
		return AsyncStorage.getItem(STORAGE_KEYS.SERVER_URL);
	},

	async setServerUrl(url: string): Promise<void> {
		await AsyncStorage.setItem(STORAGE_KEYS.SERVER_URL, url);
	},

	async clearServerUrl(): Promise<void> {
		await AsyncStorage.removeItem(STORAGE_KEYS.SERVER_URL);
	},

	async getSignIn(serverUrl: string): Promise<SignIn | null> {
		let signIn = webSignIn;
		if (Platform.OS !== "web") {
			const saved = await SecureStore.getItemAsync(SIGN_IN_KEY);
			try {
				const value = saved ? (JSON.parse(saved) as Partial<SignIn> | null) : null;
				if (
					typeof value?.serverUrl === "string" &&
					typeof value.token === "string" &&
					value.token &&
					typeof value.user?.id === "number" &&
					typeof value.user.nickname === "string"
				) {
					signIn = { serverUrl: value.serverUrl, token: value.token, user: value.user };
				}
			} catch {
				// An unreadable sign-in can be replaced by signing in again.
			}
		}

		// Migrate the previous sign-in, then remove the plaintext credentials.
		if (!signIn) {
			const token = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_TOKEN);
			const user = await AsyncStorage.getItem(STORAGE_KEYS.AUTH_USER);
			if (token && user) {
				let legacyUser: User | null;
				try {
					legacyUser = JSON.parse(user) as User | null;
				} catch {
					legacyUser = null;
				}
				if (typeof legacyUser?.id === "number" && typeof legacyUser.nickname === "string") {
					signIn = { serverUrl, token, user: legacyUser };
					await this.setSignIn(signIn);
				}
			}
		}
		await AsyncStorage.multiRemove([STORAGE_KEYS.AUTH_TOKEN, STORAGE_KEYS.AUTH_USER]);
		return signIn?.serverUrl === serverUrl ? signIn : null;
	},

	async setSignIn(signIn: SignIn): Promise<void> {
		if (Platform.OS === "web") {
			webSignIn = signIn;
		} else {
			await SecureStore.setItemAsync(SIGN_IN_KEY, JSON.stringify(signIn));
		}
	},

	async clearSignIn(): Promise<void> {
		await AsyncStorage.multiRemove([STORAGE_KEYS.AUTH_TOKEN, STORAGE_KEYS.AUTH_USER]);
		webSignIn = null;
		if (Platform.OS !== "web") await SecureStore.deleteItemAsync(SIGN_IN_KEY);
	},

	async getIsInGame(): Promise<string | null> {
		return AsyncStorage.getItem(STORAGE_KEYS.IS_IN_GAME);
	},

	async setIsInGame(value: boolean): Promise<void> {
		await AsyncStorage.setItem(STORAGE_KEYS.IS_IN_GAME, value ? "true" : "false");
	},

	async clearIsInGame(): Promise<void> {
		await AsyncStorage.removeItem(STORAGE_KEYS.IS_IN_GAME);
	},

	async getLobby(): Promise<string | null> {
		return AsyncStorage.getItem(STORAGE_KEYS.LOBBY);
	},

	async setLobby(lobby: unknown): Promise<void> {
		await AsyncStorage.setItem(STORAGE_KEYS.LOBBY, JSON.stringify(lobby));
	},

	async clearLobby(): Promise<void> {
		await AsyncStorage.removeItem(STORAGE_KEYS.LOBBY);
	},

	async getGameData(): Promise<string | null> {
		return AsyncStorage.getItem(STORAGE_KEYS.GAME_DATA);
	},

	async setGameData(gameData: unknown): Promise<void> {
		await AsyncStorage.setItem(STORAGE_KEYS.GAME_DATA, JSON.stringify(gameData));
	},

	async clearGameData(): Promise<void> {
		await AsyncStorage.removeItem(STORAGE_KEYS.GAME_DATA);
	},

	async getActiveGameId(): Promise<string | null> {
		return AsyncStorage.getItem(STORAGE_KEYS.ACTIVE_GAME_ID);
	},

	async setActiveGameId(gameId: number | null): Promise<void> {
		if (gameId == null) {
			await AsyncStorage.removeItem(STORAGE_KEYS.ACTIVE_GAME_ID);
		} else {
			await AsyncStorage.setItem(STORAGE_KEYS.ACTIVE_GAME_ID, String(gameId));
		}
	},

	async clearActiveGameId(): Promise<void> {
		await AsyncStorage.removeItem(STORAGE_KEYS.ACTIVE_GAME_ID);
	},

	async getDatasets(): Promise<string | null> {
		return AsyncStorage.getItem(STORAGE_KEYS.DATASETS);
	},

	async setDatasets(datasets: unknown): Promise<void> {
		await AsyncStorage.setItem(STORAGE_KEYS.DATASETS, JSON.stringify(datasets));
	},

	/**
	 * Map overlay layer visibility overrides per dataset:
	 * { [datasetId]: { [layerId]: visible } } — layers without an entry use their default.
	 */
	async getLayerVisibility(): Promise<Record<string, Record<string, boolean>>> {
		const raw = await AsyncStorage.getItem(STORAGE_KEYS.LAYER_VISIBILITY);
		if (!raw) return {};
		try {
			const parsed = JSON.parse(raw);
			return parsed && typeof parsed === "object" ? parsed : {};
		} catch {
			return {};
		}
	},

	async setLayerVisibility(visibility: Record<string, Record<string, boolean>>): Promise<void> {
		await AsyncStorage.setItem(STORAGE_KEYS.LAYER_VISIBILITY, JSON.stringify(visibility));
	},

	async clearAll(): Promise<void> {
		await this.clearSignIn();
		await AsyncStorage.multiRemove([
			STORAGE_KEYS.SERVER_URL,
			STORAGE_KEYS.AUTH_TOKEN,
			STORAGE_KEYS.AUTH_USER,
			STORAGE_KEYS.IS_IN_GAME,
			STORAGE_KEYS.LOBBY,
			STORAGE_KEYS.GAME_DATA,
			STORAGE_KEYS.DATASETS,
			STORAGE_KEYS.ACTIVE_GAME_ID,
			STORAGE_KEYS.LAYER_VISIBILITY,
		]);
	},
};
