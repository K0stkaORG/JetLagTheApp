import ConfirmButton from "@/components/ConfirmButton";
import GameTime from "@/components/GameTime";
import ScreenTemplate from "@/components/ScreenTemplate";
import StatusBadge from "@/components/StatusBadge";
import UserAvatar from "@/components/UserAvatar";
import UserColorPicker from "@/components/UserColorPicker";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useServer } from "@/lib/server";
import { zodResolver } from "@hookform/resolvers/zod";
import { AdminEditUserRequest, type AdminUserIdRequest, type AdminUserInfoResponse } from "@jetlag/shared-types";
import { ChevronRight, Clock, Gamepad2, Trash2 } from "lucide-react";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Link, useLoaderData, useNavigate } from "react-router";
import { toast } from "sonner";

const phaseLabels = {
	"not-started": "Not started",
	"in-progress": "In progress",
	paused: "Paused",
	ended: "Ended",
};

const ManageUserScreen = () => {
	const user = useLoaderData<AdminUserInfoResponse>();
	const navigate = useNavigate();
	const [isDeleting, setIsDeleting] = useState(false);
	const form = useForm({
		resolver: zodResolver(AdminEditUserRequest),
		values: { userId: user.id, nickname: user.nickname, colors: user.colors },
	});
	const colors = useWatch({ control: form.control, name: "colors" });
	const busy = form.formState.isSubmitting || isDeleting;

	const handleSave = async (data: AdminEditUserRequest) => {
		const response = await useServer<AdminEditUserRequest, void>({
			path: "/users/edit",
			data,
			voidResponse: true,
		});

		if (response.result === "success") {
			form.reset(data);
			toast.success("User updated");
		}
	};

	const handleDelete = async () => {
		setIsDeleting(true);

		const response = await useServer<AdminUserIdRequest, void>({
			path: "/users/delete",
			data: { userId: user.id },
			voidResponse: true,
		});

		if (response.result === "success") {
			toast.success("User deleted");
			await navigate("/panel/users", { replace: true });
		}

		setIsDeleting(false);
	};

	return (
		<ScreenTemplate
			title="Manage User"
			backPath="/panel/users">
			<div className="mx-auto grid w-full max-w-sm items-start gap-5 pb-12 md:max-w-5xl md:grid-cols-[19rem_minmax(0,1fr)]">
				<section className="space-y-4 rounded-2xl border border-white/10 bg-white/4 p-5">
					<Form {...form}>
						<form
							id="user-profile-form"
							onSubmit={form.handleSubmit(handleSave)}
							className="space-y-4">
							<fieldset
								disabled={busy}
								className="space-y-4">
								<FormField
									control={form.control}
									name="nickname"
									render={({ field }) => (
										<FormItem>
											<FormLabel className="sr-only">Nickname</FormLabel>
											<div className="flex items-center gap-3">
												<UserAvatar colors={colors} />
												<FormControl>
													<Input
														{...field}
														placeholder="Nickname"
														className="min-w-0 border-white/10 bg-white/5"
													/>
												</FormControl>
											</div>
											<FormMessage />
										</FormItem>
									)}
								/>
								<FormField
									control={form.control}
									name="colors"
									render={({ field }) => (
										<UserColorPicker
											colors={field.value}
											onChange={field.onChange}
											disabled={busy}
										/>
									)}
								/>
							</fieldset>
						</form>
					</Form>
					<fieldset
						disabled={busy}
						className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
						<ConfirmButton
							variant="ghost"
							size="sm"
							className="text-destructive hover:text-destructive"
							confirmTitle={`Delete user ${user.nickname}?`}
							confirmMessage={`Are you sure you want to delete ${user.nickname}? They will lose access to their account and be disconnected from any games.`}
							confirmButtonText="Delete User"
							onClick={handleDelete}>
							<Trash2 className="size-3.5" />
							Delete User
						</ConfirmButton>
						<Button
							form="user-profile-form"
							type="submit"
							size="sm"
							disabled={!form.formState.isDirty}>
							Save Changes
						</Button>
					</fieldset>
				</section>

				<section className="space-y-4">
					<h2 className="text-base font-bold">Currently in</h2>
					{user.games.length === 0 ? (
						<div className="flex items-center gap-3 rounded-xl border border-dashed border-white/15 p-4 text-sm text-white/60">
							<Gamepad2 className="size-5 shrink-0" />
							This user currently isn't in any game.
						</div>
					) : (
						<ul className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10">
							{user.games.map((game) => (
								<li key={game.id}>
									<Link
										to={`/panel/games/${game.id}`}
										className="group focus-visible:outline-primary flex items-center gap-3 px-3 py-3 transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2">
										<span className="text-primary flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5">
											<Gamepad2 className="size-5" />
										</span>
										<div className="min-w-0 flex-1 space-y-1">
											<p className="text-sm font-semibold">{game.name}</p>
											<div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/60">
												<span className="flex items-center gap-1.5">
													<Clock className="size-3.5" />
													<GameTime {...game.timeline} />
												</span>
												<span aria-hidden="true">·</span>
												<span>{phaseLabels[game.timeline.phase]}</span>
											</div>
										</div>
										<StatusBadge
											variant={game.isOnline ? "running" : "neutral"}
											label={game.isOnline ? "Player online" : "Player offline"}
										/>
										<ChevronRight className="size-4 shrink-0 text-white/45 group-hover:text-white" />
									</Link>
								</li>
							))}
						</ul>
					)}
				</section>
			</div>
		</ScreenTemplate>
	);
};

export default ManageUserScreen;
