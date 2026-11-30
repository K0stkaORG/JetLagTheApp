import { LobbyInfo, User } from "@jetlag/shared-types";

import { GameServer } from "../gameServer/gameServer";
import { Orchestrator } from "./orchestrator";

export function getLobbyForUser(this: Orchestrator, userId: User["id"]): LobbyInfo[] {
	return this.servers.filter((server) => server.players.has(userId)).map((server) => server.getLobbyInfo());
}

export function getAllServersWithUser(this: Orchestrator, userId: User["id"]): GameServer[] {
	return this.servers.filter((server) => server.players.has(userId));
}
