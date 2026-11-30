import z from "zod";

export const UserIdSchema = z.int().positive("User ID must be a positive number");

export const NicknameSchema = z
	.string()
	.trim()
	.min(1, "Nickname is required")
	.min(3, "Nickname must be at least 3 characters")
	.max(30, "Nickname must be at most 30 characters");

export const PasswordSchema = z
	.string()
	.min(8, "Password must be at least 8 characters")
	.regex(/\d/, "Password must contain at least one digit")
	.regex(/\p{Ll}/u, "Password must contain at least one lowercase letter")
	.regex(/\p{Lu}/u, "Password must contain at least one uppercase letter");

export const ColorsSchema = z.object({
	light: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Invalid color"),
	dark: z.string().regex(/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/, "Invalid color"),
});

export type User = {
	id: number;
	nickname: string;
	colors: {
		light: string;
		dark: string;
	};
	deleted: boolean;
};
