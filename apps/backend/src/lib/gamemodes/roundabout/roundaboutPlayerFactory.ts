import { activeUser, activeUserIds, and, db, desc, eq, GameAccess, inArray, PlayerPositions, Users } from "@/db";
import { NULL_POINT, toPoint, User } from "@jetlag/shared-types";

import { ExtendedError } from "@/lib/errors";
import type { IPlayerFactory } from "@/lib/gameServer/playerFactory";
import { RoundaboutPlayer } from "./roundaboutPlayer";
import { RoundaboutServer } from "./roundaboutServer";

export class RoundaboutPlayerFactory implements IPlayerFactory {
	constructor(private readonly server: RoundaboutServer) {}

	public async getById(userId: User["id"]): Promise<RoundaboutPlayer> {
		const player = await db.query.Users.findFirst({
			columns: {
				id: true,
				nickname: true,
				colors: true,
			},
			where: and(eq(Users.id, userId), activeUser),
			with: {
				playerPositions: {
					columns: {
						cords: true,
						gameTime: true,
					},
					limit: 1,
					where: eq(PlayerPositions.gameId, this.server.game.id),
					orderBy: desc(PlayerPositions.gameTime),
				},
				gameAccess: {
					where: eq(GameAccess.gameId, this.server.game.id),
					columns: {
						id: true,
					},
				},
			},
		});

		if (!player || player.gameAccess.length === 0)
			throw new ExtendedError(`Player with ID ${userId} not found`, {
				service: "gameServer",
				gameServer: this.server,
			});

		const user = {
			id: player.id,
			nickname: player.nickname,
			colors: player.colors,
		};

		return player.playerPositions[0]
			? new RoundaboutPlayer(
					this.server,
					user,
					toPoint(player.playerPositions[0].cords),
					player.playerPositions[0].gameTime,
				)
			: new RoundaboutPlayer(this.server, user, NULL_POINT, 0);
	}

	public async getAllForServer(): Promise<RoundaboutPlayer[]> {
		const players = await db.query.GameAccess.findMany({
			columns: {},
			where: and(eq(GameAccess.gameId, this.server.game.id), inArray(GameAccess.userId, activeUserIds())),
			with: {
				user: {
					columns: {
						id: true,
						nickname: true,
						colors: true,
					},
					with: {
						playerPositions: {
							columns: {
								cords: true,
								gameTime: true,
							},
							limit: 1,
							where: eq(PlayerPositions.gameId, this.server.game.id),
							orderBy: desc(PlayerPositions.gameTime),
						},
					},
				},
			},
		});

		return players.map(({ user: { playerPositions, ...user } }) =>
			playerPositions[0]
				? new RoundaboutPlayer(
						this.server,
						user,
						toPoint(playerPositions[0].cords),
						playerPositions[0].gameTime,
					)
				: new RoundaboutPlayer(this.server, user, NULL_POINT, 0),
		);
	}
}
