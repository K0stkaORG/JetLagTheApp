import { Users, activeUser, and, asc, db, eq } from "@/db";
import { UserRequestError } from "@/lib/errors";
import { Orchestrator } from "@/lib/orchestrator/orchestrator";
import { AdminRouteHandler } from "@/restAPI/middleware/admin";
import {
	AdminEditUserRequest,
	AdminUserIdRequest,
	AdminUserInfoResponse,
	AdminUsersListResponse,
	all,
} from "@jetlag/shared-types";
import { Router } from "express";

const adminUsersRouter: Router = Router();

adminUsersRouter.get(
	"/list",
	AdminRouteHandler(null, (): Promise<AdminUsersListResponse> =>
		db.query.Users.findMany({
			where: activeUser,
			columns: {
				id: true,
				nickname: true,
				colors: true,
			},
			orderBy: asc(Users.nickname),
		}),
	),
);

adminUsersRouter.post(
	"/info",
	AdminRouteHandler(AdminUserIdRequest, async ({ userId }): Promise<AdminUserInfoResponse> => {
		const user = await db.query.Users.findFirst({
			where: and(eq(Users.id, userId), activeUser),
			columns: {
				nickname: true,
				colors: true,
			},
		});

		if (!user) throw new UserRequestError("User not found");

		return {
			id: userId,
			nickname: user.nickname,
			colors: user.colors,
			games: Orchestrator.instance.getAllServersWithUser(userId).map((server) => ({
				id: server.game.id,
				name: server.name,
				timeline: server.timeline.state,
				isOnline: server.players.get(userId)?.isOnline ?? false,
			})),
		};
	}),
);

adminUsersRouter.post(
	"/edit",
	AdminRouteHandler(AdminEditUserRequest, async ({ userId, nickname, colors }): Promise<void> => {
		const userExists = await db.query.Users.findFirst({
			where: and(eq(Users.id, userId), activeUser),
			columns: {
				nickname: true,
				colors: true,
			},
		});

		if (!userExists) throw new UserRequestError("User not found");

		if (
			nickname == userExists.nickname &&
			colors.light == userExists.colors.light &&
			colors.dark == userExists.colors.dark
		)
			throw new UserRequestError("No changes made");

		if (nickname != userExists.nickname) {
			const userWithNickname = await db.query.Users.findFirst({
				where: eq(Users.nickname, nickname),
				columns: {
					id: true,
				},
			});

			if (userWithNickname) throw new UserRequestError("Another user already has this nickname");
		}

		await db
			.update(Users)
			.set({ nickname, colors })
			.where(and(eq(Users.id, userId), activeUser));

		await all(
			...Orchestrator.instance
				.getAllServersWithUser(userId)
				.map((server) => Orchestrator.instance.restartServer(server.game.id)),
		);
	}),
);

adminUsersRouter.post(
	"/delete",
	AdminRouteHandler(AdminUserIdRequest, async ({ userId }): Promise<void> => {
		if (Orchestrator.instance.getAllServersWithUser(userId).length > 0)
			throw new UserRequestError("Cannot delete a user who is currently in a running game");

		const [deletedUser] = await db
			.update(Users)
			.set({ deleted: true })
			.where(and(eq(Users.id, userId), activeUser))
			.returning({ id: Users.id });

		if (!deletedUser) throw new UserRequestError("User not found");
	}),
);

export { adminUsersRouter };
