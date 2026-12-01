import { TypedPlayer } from "@/lib/gameServer/player";
import { distanceMeters, GameTime, Point, pointInPolygon, User } from "@jetlag/shared-types";
import { HideAndSeekServer } from "./hideAndSeekServer";
import { getHiderTeamPosition } from "./utility";

export class HideAndSeekPlayer extends TypedPlayer<"hideAndSeek"> {
	declare protected readonly server: HideAndSeekServer;

	public constructor(
		server: HideAndSeekServer,
		user: User,
		initialCords: Point,
		lastCordsUpdate: GameTime,
		public readonly team: "hiders" | "seekers",
	) {
		super(server, user, initialCords, lastCordsUpdate);
	}

	protected registerSocketEventListenersHook(): void {
		switch (this.team) {
			case "hiders":
				this._socket!.on("hideAndSeek.hiders.pickHidingZoneCenter", ({ centerId }) => {
					this.pickHidingZoneCenter(centerId);
				});

				this._socket!.on("hideAndSeek.hiders.pickHidingZoneCenter.overrideGPS", ({ centerId }) => {
					this.pickHidingZoneCenter(centerId, true);
				});

				this._socket!.on("hideAndSeek.hiders.pickHidingSpot", ({ point }) => {
					this.pickHidingSpot(point);
				});

				this._socket!.on("hideAndSeek.hiders.keepCards", ({ ids }) => {
					this.keepCards(ids);
				});

				break;

			case "seekers":
				break;
		}
	}

	protected pickHidingZoneCenter(centerId: number, overrideGPS?: boolean) {
		this.server.scheduleUnattended("PickHidingZoneCenter", async () => {
			if (!this.server.timeline.running)
				return this.throwError("Cannot pick hiding zone center because the game is not running.");

			if (this.server.state.current.gamePhase !== "hiding")
				return this.throwError("Cannot pick hiding zone center because the game is not in the hiding phase.");

			const hidingZoneCenter = this.server.dataset.gameArea.hidingZoneCenters[centerId];

			if (!hidingZoneCenter) return this.throwError(`Selected hiding zone center does not exist.`);

			if (!overrideGPS) {
				const [hiderTeamPosition, error] = getHiderTeamPosition(this.server);

				if (error)
					return void this._socket?.emit("hideAndSeek.hiders.pickHidingZoneCenter.GPSCheckFailed", {
						type: "failedToGetHiderTeamPosition",
					});

				const distanceFromHidingZone =
					distanceMeters(hidingZoneCenter, hiderTeamPosition) - this.server.dataset.hidingZoneRadiusMeters;

				if (distanceFromHidingZone > 0)
					return void this._socket?.emit("hideAndSeek.hiders.pickHidingZoneCenter.GPSCheckFailed", {
						type: "outsideOfHidingZone",
					});
			}

			await this.server.state
				.set((state) => {
					state.hidingZoneCenterId = centerId;
				})
				.commit();
		});
	}

	protected pickHidingSpot(point: Point) {
		this.server.scheduleUnattended("PickHidingSpot", async () => {
			if (!this.server.timeline.running)
				return this.throwError("Cannot pick hiding spot because the game is not running.");

			if (!pointInPolygon(point, this.server.state.current.hidingZone!))
				return this.throwError("Cannot pick this hiding spot because it is not within the hiding zone.");

			await this.server.state
				.set((state) => {
					state.hidingSpot = point;
				})
				.commit();
		});
	}

	protected keepCards(ids: number[]) {
		this.server.scheduleUnattended("KeepCards", async () => {
			const [success, error] = await this.server.cards.keepSync(ids);

			if (!success) this.throwError(error);
		});
	}
}
