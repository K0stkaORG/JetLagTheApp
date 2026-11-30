import { Users, activeUser, and, db, eq } from "@/db";
import { LoginRequest, LoginResponse, RegisterRequest, RevalidateResponse } from "@jetlag/shared-types";

import { Auth } from "@/lib/auth";
import { getUserColors } from "@/lib/branding/colors";
import { UserRequestError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { Router } from "express";
import { ProtectedRouteHandler } from "../middleware/auth";
import { RouteHandler } from "../middleware/validation";

const authRouter: Router = Router();

authRouter.post(
	"/login",
	RouteHandler(LoginRequest, async ({ nickname, password }): Promise<LoginResponse> => {
		const user = await db.query.Users.findFirst({
			where: and(eq(Users.nickname, nickname), activeUser),
		});

		if (!user || !(await Auth.password.verify(password, user.passwordHash)))
			throw new UserRequestError("Invalid credentials");

		const token = await Auth.jwt.create(user.id);

		return {
			token,
			user: {
				id: user.id,
				nickname: user.nickname,
				colors: user.colors,
			},
		};
	}),
);

authRouter.post(
	"/register",
	RouteHandler(RegisterRequest, async ({ nickname, password }) => {
		const existingUser = await db.query.Users.findFirst({
			where: eq(Users.nickname, nickname),
			columns: {
				id: true,
			},
		});

		if (existingUser) throw new UserRequestError("Nickname is already taken");

		const passwordHash = await Auth.password.hash(password);

		const colors = getUserColors(nickname);

		const insertedUser = await db
			.insert(Users)
			.values({
				nickname,
				passwordHash,
				colors,
			})
			.returning()
			.then((result) => result[0]);

		logger.info("New user registered:", { userId: insertedUser.id, nickname });
	}),
);

authRouter.get(
	"/revalidate",
	ProtectedRouteHandler(null, async (userId): Promise<RevalidateResponse> => {
		const token = await Auth.jwt.create(userId);

		return {
			token,
		};
	}),
);

export { authRouter };
