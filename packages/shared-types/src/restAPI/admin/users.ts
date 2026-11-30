import z from "zod";
import { Game } from "../../models";
import { ColorsSchema, NicknameSchema, User, UserIdSchema } from "../../models/user";
import type { AdminGamesListResponse } from "./game";

export type AdminUsersListResponse = {
	id: User["id"];
	nickname: User["nickname"];
	colors: User["colors"];
}[];

export const AdminUserIdRequest = z.object({
	userId: UserIdSchema,
});
export type AdminUserIdRequest = z.infer<typeof AdminUserIdRequest>;

export type AdminUserInfoResponse = {
	id: User["id"];
	nickname: User["nickname"];
	colors: User["colors"];
	games: {
		id: Game["id"];
		name: string;
		timeline: AdminGamesListResponse[number]["timeline"];
		isOnline: boolean;
	}[];
};

export const AdminEditUserRequest = z.object({
	userId: UserIdSchema,
	nickname: NicknameSchema,
	colors: ColorsSchema,
});
export type AdminEditUserRequest = z.infer<typeof AdminEditUserRequest>;
