import { APIError, createAPIClient } from "@/lib/api";
import { Storage } from "@/lib/storage";
import type { GetDatasetResponse, LobbyListResponse, User } from "@jetlag/shared-types";
import * as Network from "expo-network";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/** Connections treated as unlimited; datasets are only auto-downloaded on these. */
const UNLIMITED_NETWORK_TYPES: Network.NetworkStateType[] = [
	Network.NetworkStateType.WIFI,
	Network.NetworkStateType.ETHERNET,
];

function isUnlimitedNetwork(type: Network.NetworkStateType | null | undefined): boolean {
	return !!type && UNLIMITED_NETWORK_TYPES.includes(type);
}

type AuthState = {
	isLoading: boolean;
	serverUrl: string | null;
	token: string | null;
	user: User | null;
	isInGame: boolean;
	activeGameId: number | null;
	lobby: LobbyListResponse | null;
	datasets: Record<number, GetDatasetResponse>;
	networkType: Network.NetworkStateType | null;
	error: string | null;
};

type AuthContextType = AuthState & {
	setServerUrl: (url: string) => Promise<boolean>;
	clearServerUrl: () => Promise<void>;
	login: (nickname: string, password: string) => Promise<void>;
	register: (nickname: string, password: string) => Promise<void>;
	logout: () => Promise<void>;
	refreshLobby: () => Promise<void>;
	setActiveGame: (gameId: number) => Promise<void>;
	downloadDataset: (datasetId: number) => Promise<boolean>;
	clearError: () => void;
};

const AuthContext = createContext<AuthContextType | null>(null);

async function loadDatasets(
	serverUrl: string,
	token: string,
	lobby: LobbyListResponse,
): Promise<Record<number, GetDatasetResponse>> {
	const datasets: Record<number, GetDatasetResponse> = {};
	const networkState = await Network.getNetworkStateAsync();
	if (!isUnlimitedNetwork(networkState.type ?? null)) return datasets;

	const api = createAPIClient(serverUrl);
	await Promise.all(
		[...new Set(lobby.map((game) => game.datasetId))].map(async (datasetId) => {
			try {
				datasets[datasetId] = await api.getDataset(token, datasetId);
			} catch {
				// Keep a cached dataset when refreshing it is temporarily unavailable.
			}
		}),
	);
	return datasets;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
	const [state, setState] = useState<AuthState>({
		isLoading: true,
		serverUrl: null,
		token: null,
		user: null,
		isInGame: false,
		activeGameId: null,
		lobby: null,
		datasets: {},
		networkType: null,
		error: null,
	});

	// Tracks whether we are in offline-reconnect mode so we can auto-refresh when the connection returns
	const isOfflineRef = useRef(false);
	const stateRef = useRef(state);
	stateRef.current = state;
	const refreshLobbyRef = useRef<() => Promise<void>>(async () => {});
	// Last known connection type, used to detect transitions onto Wi-Fi.
	const networkTypeRef = useRef<Network.NetworkStateType | null>(null);

	const needsRevalidation = useRef(false);
	const sessionVersion = useRef(0);
	const refreshInProgress = useRef<number | null>(null);
	const sessionEnding = useRef(false);
	const pendingStorageWrite = useRef<Promise<void>>(Promise.resolve());

	const writeForSession = useCallback((version: number, write: () => Promise<void>) => {
		const pending = pendingStorageWrite.current.then(async () => {
			if (version === sessionVersion.current) await write();
		});
		pendingStorageWrite.current = pending.catch(() => {});
		return pending;
	}, []);

	useEffect(() => {
		async function init() {
			try {
				const serverUrl = await Storage.getServerUrl();
				const signIn = serverUrl ? await Storage.getSignIn(serverUrl) : null;
				const savedGameId = signIn ? Number(await Storage.getActiveGameId()) : 0;
				const activeGameId = savedGameId > 0 ? savedGameId : null;
				const savedLobby = activeGameId ? await Storage.getLobby() : null;
				const savedDatasets = activeGameId ? await Storage.getDatasets() : null;
				let lobby: LobbyListResponse | null = null;
				let datasets: Record<number, GetDatasetResponse> = {};
				try {
					lobby = savedLobby ? (JSON.parse(savedLobby) as LobbyListResponse) : null;
					datasets = savedDatasets ? JSON.parse(savedDatasets) : {};
				} catch {
					// An unreadable cache can be replaced by a fresh lobby response.
				}
				needsRevalidation.current = signIn !== null;
				setState((s) => ({
					...s,
					isLoading: false,
					serverUrl,
					token: signIn?.token ?? null,
					user: signIn?.user ?? null,
					lobby,
					datasets,
					activeGameId,
					isInGame: false,
				}));
			} catch {
				setState((s) => ({ ...s, isLoading: false, error: "Could not read your saved sign-in." }));
			}
		}

		void init();
	}, []);

	const downloadDataset = useCallback(
		async (datasetId: number): Promise<boolean> => {
			const { serverUrl, token } = stateRef.current;
			const version = sessionVersion.current;
			if (!serverUrl || !token || sessionEnding.current) return false;
			try {
				const api = createAPIClient(serverUrl);
				const dataset = await api.getDataset(token, datasetId);
				if (version !== sessionVersion.current) return false;
				await writeForSession(version, async () => {
					const saved = await Storage.getDatasets();
					const datasets = { ...(saved ? JSON.parse(saved) : {}), [datasetId]: dataset };
					await Storage.setDatasets(datasets);
					if (version === sessionVersion.current) setState((s) => ({ ...s, datasets }));
				});
				return true;
			} catch {
				return false;
			}
		},
		[writeForSession],
	);

	const setServerUrl = async (url: string): Promise<boolean> => {
		const address = url.trim();
		let normalizedUrl: string;
		try {
			const parsed = new URL(address.includes("://") ? address : `https://${address}`);
			if (
				!["http:", "https:"].includes(parsed.protocol) ||
				!parsed.hostname ||
				parsed.username ||
				parsed.password ||
				parsed.search ||
				parsed.hash
			) {
				throw new Error("Invalid server URL");
			}
			normalizedUrl = parsed.href.replace(/\/+$/, "");
		} catch {
			setState((s) => ({ ...s, error: "Enter a valid server URL, such as https://your-server.com." }));
			return false;
		}

		try {
			await createAPIClient(normalizedUrl).healthCheck();
			if (stateRef.current.serverUrl !== normalizedUrl) await clearServerUrl();
			await Storage.setServerUrl(normalizedUrl);
			setState((s) => ({ ...s, serverUrl: normalizedUrl, error: null }));
			return true;
		} catch {
			setState((s) => ({
				...s,
				error: "Could not verify the Jet Lag server. Check the address and connection, then try again.",
			}));
			return false;
		}
	};

	const clearServerUrl = async () => {
		const version = ++sessionVersion.current;
		sessionEnding.current = true;
		needsRevalidation.current = false;
		isOfflineRef.current = false;
		await writeForSession(version, () => Storage.clearAll()).catch((error) => {
			sessionEnding.current = false;
			throw error;
		});
		stateRef.current = { ...stateRef.current, serverUrl: null, token: null, user: null };
		sessionEnding.current = false;
		setState((s) => ({
			...s,
			serverUrl: null,
			token: null,
			user: null,
			isInGame: false,
			activeGameId: null,
			lobby: null,
			datasets: {},
			error: null,
		}));
	};

	const login = async (nickname: string, password: string): Promise<void> => {
		const { serverUrl } = state;
		if (!serverUrl) throw new Error("No server URL configured");

		const version = sessionVersion.current;
		try {
			const { token, user } = await createAPIClient(serverUrl).login(nickname, password);
			if (version !== sessionVersion.current) return;
			await writeForSession(version, () => Storage.setSignIn({ serverUrl, token, user }));
			if (version === sessionVersion.current) {
				needsRevalidation.current = false;
				isOfflineRef.current = false;
				setState((s) => ({ ...s, token, user, error: null }));
			}
		} catch (error) {
			if (version === sessionVersion.current) {
				setState((s) => ({
					...s,
					error:
						error instanceof APIError
							? error.message
							: "Sign-in failed. Check your connection and try again.",
				}));
			}
		}
	};

	const register = async (nickname: string, password: string): Promise<void> => {
		if (!state.serverUrl) throw new Error("No server URL configured");

		const version = sessionVersion.current;
		try {
			await createAPIClient(state.serverUrl).register(nickname, password);
			if (version === sessionVersion.current) return login(nickname, password);
		} catch (error) {
			if (version === sessionVersion.current) {
				setState((s) => ({
					...s,
					error:
						error instanceof APIError
							? error.message
							: "Registration failed. Check your connection and try again.",
				}));
			}
		}
	};

	const logout = async () => {
		isOfflineRef.current = false;
		const version = ++sessionVersion.current;
		sessionEnding.current = true;
		needsRevalidation.current = false;
		try {
			await writeForSession(version, async () => {
				await Storage.clearSignIn();
				await Storage.clearIsInGame();
				await Storage.clearLobby();
				await Storage.clearGameData();
				await Storage.clearActiveGameId();
			});
		} finally {
			stateRef.current = { ...stateRef.current, token: null, user: null };
			sessionEnding.current = false;
		}
		setState((s) => ({
			...s,
			token: null,
			user: null,
			isInGame: false,
			activeGameId: null,
			lobby: null,
			error: null,
		}));
	};

	const setActiveGame = async (gameId: number) => {
		if (!stateRef.current.token || sessionEnding.current) return;
		const version = sessionVersion.current;
		await writeForSession(version, async () => {
			if (stateRef.current.activeGameId !== gameId) await Storage.clearGameData();
			await Storage.setActiveGameId(gameId);
			await Storage.setIsInGame(true);
			if (version === sessionVersion.current) {
				setState((s) => ({ ...s, activeGameId: gameId, isInGame: true }));
			}
		});
	};

	const refreshLobby = async () => {
		const { serverUrl, user, token } = stateRef.current;
		const version = sessionVersion.current;
		if (!token || !serverUrl || !user || sessionEnding.current || refreshInProgress.current === version) return;
		refreshInProgress.current = version;
		const api = createAPIClient(serverUrl);
		let lobbyToken = token;
		try {
			if (needsRevalidation.current) {
				const response = await api.revalidate(token);
				if (version !== sessionVersion.current) return;
				lobbyToken = response.token;
				await writeForSession(version, () => Storage.setSignIn({ serverUrl, token: lobbyToken, user }));
				if (version !== sessionVersion.current) return;
				needsRevalidation.current = false;
				setState((s) => ({ ...s, token: lobbyToken }));
			}

			const lobby = await api.getLobby(lobbyToken);
			if (version !== sessionVersion.current) return;
			await writeForSession(version, () => Storage.setLobby(lobby));
			if (version !== sessionVersion.current) return;
			isOfflineRef.current = false;
			setState((s) => ({
				...s,
				lobby,
				isInGame: s.isInGame || lobby.some((game) => game.id === s.activeGameId),
				error: null,
			}));

			const datasets = await loadDatasets(serverUrl, lobbyToken, lobby).catch(() => null);
			if (datasets && version === sessionVersion.current) {
				await writeForSession(version, async () => {
					const saved = await Storage.getDatasets();
					const updated = { ...(saved ? JSON.parse(saved) : {}), ...datasets };
					await Storage.setDatasets(updated);
					if (version === sessionVersion.current) setState((s) => ({ ...s, datasets: updated }));
				});
			}
		} catch (error) {
			if (version !== sessionVersion.current) return;
			if (error instanceof APIError && error.rejectsSignIn) {
				await logout();
				setState((s) => ({ ...s, error: "Your sign-in has expired. Sign in again to continue." }));
				return;
			}
			isOfflineRef.current = true;
			setState((s) => ({
				...s,
				error: needsRevalidation.current
					? "Could not restore your sign-in. Try again."
					: "Could not load the lobby. Try again.",
			}));
		} finally {
			if (refreshInProgress.current === version) refreshInProgress.current = null;
		}
	};

	refreshLobbyRef.current = refreshLobby;

	const hasSignIn = Boolean(state.token);
	useEffect(() => {
		if (hasSignIn) void refreshLobbyRef.current();
	}, [hasSignIn]);

	// Track the connection type and react to network changes.
	// - While offline we keep the last known state and wait for a reconnect.
	// - When moving from a metered connection onto Wi-Fi we refresh the lobby so
	//   datasets (which are skipped on cellular to save data) get auto-downloaded.
	useEffect(() => {
		let cancelled = false;

		Network.getNetworkStateAsync()
			.then((networkState) => {
				if (cancelled) return;
				networkTypeRef.current = networkState.type ?? null;
				setState((s) => ({ ...s, networkType: networkTypeRef.current }));
			})
			.catch(() => {});

		const subscription = Network.addNetworkStateListener((networkState) => {
			if (cancelled) return;

			const type = networkState.type ?? null;
			const previousType = networkTypeRef.current;
			networkTypeRef.current = type;
			setState((s) => ({ ...s, networkType: type }));

			const online = networkState.isConnected && networkState.isInternetReachable !== false;
			if (!online) {
				isOfflineRef.current = true;
				return;
			}

			// Reconnected to the internet while in offline-reconnect mode: refresh the lobby.
			if (isOfflineRef.current && stateRef.current.token && stateRef.current.serverUrl) {
				refreshLobbyRef.current();
				return;
			}

			// Switched from a metered connection (cellular/unknown) onto an unlimited one:
			// auto-download any missing datasets.
			const nowUnlimited = isUnlimitedNetwork(type);
			const wasUnlimited = isUnlimitedNetwork(previousType);
			if (
				nowUnlimited &&
				!wasUnlimited &&
				stateRef.current.token &&
				stateRef.current.serverUrl &&
				(stateRef.current.lobby?.length ?? 0) > 0
			) {
				refreshLobbyRef.current();
			}
		});

		return () => {
			cancelled = true;
			subscription.remove();
		};
	}, []);

	const clearError = () => {
		setState((s) => ({ ...s, error: null }));
	};

	return (
		<AuthContext.Provider
			value={{
				...state,
				downloadDataset,
				setServerUrl,
				clearServerUrl,
				login,
				register,
				logout,
				refreshLobby,
				setActiveGame,
				clearError,
			}}>
			{children}
		</AuthContext.Provider>
	);
}

export function useAuth() {
	const context = useContext(AuthContext);
	if (!context) throw new Error("useAuth must be used within AuthProvider");
	return context;
}
