import { Users, activeUser, and, db, eq } from "@/db";
import type { User } from "@jetlag/shared-types";
import { createJWT, verifyJWT } from "./jwt";
import { hashPassword, verifyPassword } from "./password";

export async function isUserActive(userId: User["id"]): Promise<boolean> {
	const user = await db.query.Users.findFirst({
		where: and(eq(Users.id, userId), activeUser),
		columns: { id: true },
	});

	return !!user;
}

export const Auth = {
	jwt: {
		create: createJWT,
		verify: verifyJWT,
	},
	password: {
		hash: hashPassword,
		verify: verifyPassword,
	},
};
