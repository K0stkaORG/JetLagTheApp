import { cn } from "@/lib/utils";
import type { User } from "@jetlag/shared-types";
import { UserRound } from "lucide-react";

const UserAvatar = ({ colors, compact = false }: Pick<User, "colors"> & { compact?: boolean }) => (
	<span
		aria-hidden="true"
		className={cn("inline-flex shrink-0 items-center justify-center rounded-full", compact ? "size-5" : "size-9")}
		style={{ backgroundColor: colors.light, color: colors.dark }}>
		<UserRound className={compact ? "size-3" : "size-5"} />
	</span>
);

export default UserAvatar;
