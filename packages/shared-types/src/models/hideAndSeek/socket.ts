import { Point } from "../../geoJSON";

export type HideAndSeekClientToServerEvents = {
	"hideAndSeek.hiders.pickHidingZoneCenter": (data: { centerId: number }) => void;
	"hideAndSeek.hiders.pickHidingZoneCenter.overrideGPS": (data: { centerId: number }) => void;
	"hideAndSeek.hiders.pickHidingSpot": (data: { point: Point }) => void;
	"hideAndSeek.hiders.pickHidingSpot.overrideGPS": (data: { point: Point }) => void;
	"hideAndSeek.hiders.pickCards": (data: { cardIds: number[] }) => void;
};

export type HideAndSeekServerToClientEvents = {
	"hideAndSeek.hiders.pickHidingZoneCenter.GPSCheckFailed": (data: {
		type: "failedToGetHiderTeamPosition" | "outsideOfHidingZone";
	}) => void;
	"hideAndSeek.hiders.pickHidingSpot.GPSCheckFailed": (data: {
		type: "failedToGetHiderTeamPosition" | "tooFarFromHidingSpot";
	}) => void;
};
