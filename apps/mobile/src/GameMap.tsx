import type { JoinGameDataPacket, MultiPolygon, Polygon } from "@jetlag/shared-types";
import { Text } from "react-native";
import type { MapPlan } from "./offline-map-plan";

export type GameMapProps = {
	players: JoinGameDataPacket["players"];
	plan?: MapPlan | null;
	mode?: "card" | "full";
	gameArea?: Polygon | null;
	possibleArea?: MultiPolygon | null;
	bottomOverlay?: number;
	onCameraMessage?: (message: string) => void;
};

export default function GameMap(_props: GameMapProps) {
	return (
		<Text style={{ color: "#474747", padding: 14, paddingTop: 48 }}>
			The map is available in the Android and iOS apps.
		</Text>
	);
}
