import { distanceMeters, GameTime, isPointInPolygon, isPointValid, Point, User } from "@jetlag/shared-types";
import { UserRequestError } from "~/lib/errors";
import { TypedPlayer } from "~/lib/gameServer/player";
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

				this._socket!.on("hideAndSeek.hiders.pickHidingSpot.overrideGPS", ({ point }) => {
					this.pickHidingSpot(point, true);
				});

				this._socket!.on("hideAndSeek.hiders.pickCards", ({ cardIds }) => {
					this.pickCards(cardIds);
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

			// A previously picked spot is only kept if it still lies inside the new zone
			const spotOutsideNewZone =
				this.server.state.current.hidingSpot !== null &&
				distanceMeters(this.server.state.current.hidingSpot, hidingZoneCenter) -
					this.server.dataset.hidingZoneRadiusMeters >
					0;

			await this.server.state
				.set((state) => {
					state.hidingZoneCenterId = centerId;

					if (spotOutsideNewZone) state.hidingSpot = null;
				})
				.commit();

			if (spotOutsideNewZone)
				this.server.players
					.filter((p) => p.team === "hiders")
					.forEach((p) =>
						p.socket?.emit("general.notification", {
							message: `Your hiding spot is outside the new hiding zone, so it has been cleared — pick a new one.`,
						}),
					);
		});
	}

	protected pickHidingSpot(point: Point, overrideGPS?: boolean) {
		this.server.scheduleUnattended("PickHidingSpot", async () => {
			if (!this.server.timeline.running)
				return this.throwError("Cannot pick a hiding spot because the game is not running.");

			if (this.server.state.current.gamePhase !== "hiding")
				return this.throwError("Cannot pick a hiding spot because the game is not in the hiding phase.");

			const parsedPoint = Point.safeParse(point);

			if (!parsedPoint.success) return this.throwError(`Invalid hiding spot coordinates.`);

			const spot = parsedPoint.data;

			if (!isPointValid(spot)) return this.throwError(`Invalid hiding spot coordinates.`);

			const hidingZoneCenterId = this.server.state.current.hidingZoneCenterId;

			if (hidingZoneCenterId === null)
				return this.throwError(`Cannot pick a hiding spot before picking a hiding zone center.`);

			const hidingZoneCenter = this.server.dataset.gameArea.hidingZoneCenters[hidingZoneCenterId];

			if (!hidingZoneCenter) return this.throwError(`The picked hiding zone center no longer exists.`);

			const distanceFromHidingZone =
				distanceMeters(spot, hidingZoneCenter) - this.server.dataset.hidingZoneRadiusMeters;

			if (distanceFromHidingZone > 0)
				return this.throwError(`The hiding spot must be inside the picked hiding zone.`);

			if (!isPointInPolygon(spot, this.server.dataset.gameArea.polygon))
				return this.throwError(`The hiding spot must be inside the game area.`);

			if (!overrideGPS) {
				const [hiderTeamPosition, error] = getHiderTeamPosition(this.server);

				if (error)
					return void this._socket?.emit("hideAndSeek.hiders.pickHidingSpot.GPSCheckFailed", {
						type: "failedToGetHiderTeamPosition",
					});

				const distanceFromTeam = distanceMeters(spot, hiderTeamPosition) - this.server.dataset.hidingZoneRadiusMeters;

				if (distanceFromTeam > 0)
					return void this._socket?.emit("hideAndSeek.hiders.pickHidingSpot.GPSCheckFailed", {
						type: "tooFarFromHidingSpot",
					});
			}

			await this.server.state
				.set((state) => {
					state.hidingSpot = spot;
				})
				.commit();
		});
	}

	protected pickCards(cardIds: number[]) {
		this.server.scheduleUnattended("PickCards", async () => {
			if (!this.server.timeline.running)
				return this.throwError("Cannot pick cards because the game is not running.");

			if (!Array.isArray(cardIds) || cardIds.some((id) => !Number.isInteger(id)))
				return this.throwError(`Invalid card selection.`);

			try {
				await this.server.dealer.commit(cardIds);
			} catch (error) {
				this.throwError(error instanceof UserRequestError ? error.message : `Failed to pick cards.`);
			}
		});
	}
}
