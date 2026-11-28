import type { GetDatasetResponse, LobbyListResponse, LoginResponse, RevalidateResponse } from "@jetlag/shared-types";

export class ServerError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
	}
}

export function serverAddress(input: string) {
	const address = input.trim();
	try {
		if (!address || /[\s\\?#]/.test(address)) throw new Error();
		const url = new URL(address.includes("://") ? address : `https://${address}`);
		if (!["https:", "http:"].includes(url.protocol) || !url.hostname || url.username || url.password) {
			throw new Error();
		}
		return url.href.replace(/\/+$/, "");
	} catch {
		throw new Error("Enter a server address such as https://jetlag.example.com.");
	}
}

async function request(server: string, path: string, options: { token?: string; body?: object } = {}) {
	const controller = new AbortController();
	const timeout = setTimeout(() => controller.abort(), 12000);
	try {
		const headers = new Headers({ Accept: "application/json" });
		if (options.token) headers.set("Authorization", `Bearer ${options.token}`);
		if (options.body) headers.set("Content-Type", "application/json");
		const response = await fetch(`${server}/api/${path}`, {
			method: options.body ? "POST" : "GET",
			body: options.body && JSON.stringify(options.body),
			headers,
			signal: controller.signal,
		});
		const result = await response.json().catch(() => null);
		if (!response.ok) {
			throw new ServerError(
				response.status >= 500
					? "The server is temporarily unavailable. Try again."
					: typeof result?.message === "string"
						? result.message
						: `The server returned HTTP ${response.status}.`,
				response.status,
			);
		}
		return result;
	} catch (error) {
		if (error instanceof ServerError) throw error;
		throw new Error("Could not reach the server. Check the address and your connection, then try again.");
	} finally {
		clearTimeout(timeout);
	}
}

export async function verifyServer(server: string) {
	const response = await request(server, "isJetlagServer");
	if (response?.isJetlagServer !== true) throw new Error("This address did not respond as a Jet Lag server.");
}

export async function signIn(server: string, nickname: string, password: string): Promise<LoginResponse> {
	const result = await request(server, "auth/login", { body: { nickname, password } });
	if (typeof result?.token !== "string" || !result.token || typeof result.user?.nickname !== "string") {
		throw new Error("The server returned an incomplete sign-in response. Try again.");
	}
	return result;
}

export async function register(server: string, nickname: string, password: string) {
	await request(server, "auth/register", { body: { nickname, password } });
}

export async function revalidate(server: string, token: string): Promise<RevalidateResponse> {
	const result = await request(server, "auth/revalidate", { token });
	if (typeof result?.token !== "string" || !result.token)
		throw new Error("Could not verify your saved sign-in. Try again.");
	return result;
}

export async function getLobby(server: string, token: string): Promise<LobbyListResponse> {
	const result = await request(server, "lobby", { token });
	if (
		!Array.isArray(result) ||
		!result.every(
			(game) =>
				Number.isFinite(game?.id) &&
				Number.isFinite(game.datasetId) &&
				typeof game.type === "string" &&
				Number.isFinite(game.gameTime) &&
				Number.isFinite(game.players?.online) &&
				Number.isFinite(game.players?.total),
		)
	) {
		throw new Error("The server returned an invalid game list. Try again.");
	}
	return result;
}

export function rejectedSession(error: unknown) {
	return (
		error instanceof ServerError &&
		(error.status === 401 ||
			(error.status === 400 && error.message === "You are not authorized to perform this action."))
	);
}

export async function getDataset(server: string, token: string, datasetId: number): Promise<GetDatasetResponse> {
	const dataset = await request(server, "dataset", { token, body: { datasetId } });
	if (
		dataset?.metadata?.datasetId !== datasetId ||
		typeof dataset.metadata.name !== "string" ||
		!Number.isInteger(dataset.metadata.metadataId) ||
		!Number.isInteger(dataset.version) ||
		!dataset.data ||
		typeof dataset.data !== "object"
	)
		throw new Error("The server returned invalid dataset files.");
	return dataset;
}
