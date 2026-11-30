import { sql } from "drizzle-orm";
import { db } from "./connector";
import { Users } from "./models";

export * from "drizzle-orm";
export * from "./connector";
export * from "./models";
export * from "./relations";

export const activeUser = sql`${Users.deleted} is not true`;
export const activeUserIds = () => db.select({ id: Users.id }).from(Users).where(activeUser);
