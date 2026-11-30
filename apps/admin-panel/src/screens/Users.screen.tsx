import ScreenTemplate from "@/components/ScreenTemplate";
import SearchHeader from "@/components/SearchHeader";
import UserAvatar from "@/components/UserAvatar";
import { Button } from "@/components/ui/button";
import type { AdminUsersListResponse } from "@jetlag/shared-types";
import { Settings2 } from "lucide-react";
import { useState } from "react";
import { Link, useLoaderData } from "react-router";

const UsersScreen = () => {
	const users = useLoaderData<AdminUsersListResponse>();
	const [searchQuery, setSearchQuery] = useState("");
	const search = searchQuery.trim().toLowerCase();
	const filteredUsers = users.filter((user) => user.nickname.toLowerCase().includes(search));

	return (
		<ScreenTemplate
			title="Users"
			backPath="/">
			<div className="space-y-6 pb-20">
				<SearchHeader
					searchQuery={searchQuery}
					onSearchChange={setSearchQuery}
					placeholder="Search by nickname..."
				/>

				<div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/4">
					<table
						aria-label="Users"
						className="w-full text-left text-xs">
						<tbody className="divide-y divide-white/10">
							{filteredUsers.length === 0 && (
								<tr>
									<td
										colSpan={2}
										className="px-4 py-12 text-center text-white/60">
										{search ? "No users match your search." : "No users found."}
									</td>
								</tr>
							)}
							{filteredUsers.map((user) => (
								<tr
									key={user.id}
									className="hover:bg-white/5">
									<th
										scope="row"
										className="px-4 py-3 font-semibold">
										<span className="flex items-center gap-3">
											<UserAvatar colors={user.colors} />
											{user.nickname}
										</span>
									</th>
									<td className="px-4 py-3 text-right">
										<Button
											asChild
											className="h-8 gap-2 rounded-lg border border-white/15 bg-white/10 text-xs font-semibold text-white hover:bg-white/20 hover:text-white">
											<Link
												to={`/panel/users/${user.id}`}
												aria-label={`Manage user ${user.nickname}`}>
												<Settings2 className="text-primary size-4" />
												Manage User
											</Link>
										</Button>
									</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
		</ScreenTemplate>
	);
};

export default UsersScreen;
