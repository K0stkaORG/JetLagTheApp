import type { GetDatasetResponse, LobbyListResponse, LoginResponse, RevalidateResponse } from "@jetlag/shared-types";

export class APIError extends Error {
	constructor(
		public status: number,
		message: string,
	) {
		super(message);
		this.name = "APIError";
	}
	get rejectsSignIn(): boolean {
		// Older servers encode a rejected bearer token as a 400 with this message.
		return (
			this.status === 401 ||
			(this.status === 400 && this.message === "You are not authorized to perform this action.")
		);
	}
}

class APIClient {
	constructor(private baseUrl: string) {
		this.baseUrl = baseUrl.replace(/\/$/, "");
	}

	private async fetch(path: string, options: RequestInit = {}): Promise<unknown> {
		const url = `${this.baseUrl}${path}`;
		const headers = new Headers(options.headers);
		if (options.body && !headers.has("Content-Type")) {
			headers.set("Content-Type", "application/json");
		}
		const controller = new AbortController();
		const timeout = setTimeout(() => controller.abort(), 15000);
		try {
			const response = await fetch(url, {
				...options,
				headers,
				signal: controller.signal,
			});
			const data = (await response.json().catch(() => null)) as { message?: string } | null;
			if (!response.ok) {
				throw new APIError(response.status, data?.message || `HTTP ${response.status}`);
			}
			return data;
		} finally {
			clearTimeout(timeout);
		}
	}

	async login(nickname: string, password: string): Promise<LoginResponse> {
		const result = (await this.fetch("/api/auth/login", {
			method: "POST",
			body: JSON.stringify({ nickname, password }),
		})) as LoginResponse | null;
		if (
			typeof result?.token !== "string" ||
			!result.token ||
			typeof result.user?.id !== "number" ||
			typeof result.user.nickname !== "string"
		) {
			throw new Error("Invalid sign-in response");
		}
		return result;
	}

	async register(nickname: string, password: string): Promise<void> {
		return this.fetch("/api/auth/register", {
			method: "POST",
			body: JSON.stringify({ nickname, password }),
		}) as Promise<void>;
	}

	async revalidate(token: string): Promise<RevalidateResponse> {
		const result = (await this.fetch("/api/auth/revalidate", {
			method: "GET",
			headers: { Authorization: `Bearer ${token}` },
		})) as RevalidateResponse | null;
		if (typeof result?.token !== "string" || !result.token) throw new Error("Invalid revalidation response");
		return result;
	}

	async getLobby(token: string): Promise<LobbyListResponse> {
		const lobby = await this.fetch("/api/lobby", {
			method: "GET",
			headers: { Authorization: `Bearer ${token}` },
		});
		if (!Array.isArray(lobby)) throw new Error("Invalid lobby response");
		return lobby as LobbyListResponse;
	}

	async getDataset(token: string, datasetId: number): Promise<GetDatasetResponse> {
		return this.fetch("/api/dataset", {
			method: "POST",
			headers: { Authorization: `Bearer ${token}` },
			body: JSON.stringify({ datasetId }),
		}) as Promise<GetDatasetResponse>;
	}

	async healthCheck(): Promise<{ isJetlagServer: true }> {
		const response = (await this.fetch("/api/isJetlagServer")) as { isJetlagServer?: boolean };
		if (response?.isJetlagServer !== true) throw new APIError(400, "This is not a JetLag server");
		return response as { isJetlagServer: true };
	}
}

export function createAPIClient(baseUrl: string): APIClient {
	return new APIClient(baseUrl);
}
