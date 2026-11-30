import type { LobbyListResponse } from "@jetlag/shared-types";

type ClockSample = Pick<LobbyListResponse[number], "phase" | "gameTime">;

export function lobbyClock(sample: ClockSample, receivedAt: number, now: number) {
	const elapsed = Math.max(0, now - receivedAt);
	if (sample.phase === "in-progress") return sample.gameTime + elapsed;
	if (sample.phase === "not-started") return Math.ceil(Math.max(0, -sample.gameTime - elapsed) / 1000) * 1000;
	return sample.gameTime;
}
