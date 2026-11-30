import type { JoinGameDataPacket } from "@jetlag/shared-types";
import { Text } from "react-native";
import type { MapPlan } from "./offline-map-plan";

export default function GameMap(_props: {
	players: JoinGameDataPacket["players"];
	plan?: MapPlan | null;
	mode?: "card" | "full";
}) {
	return (
		<Text style={{ color: "#474747", padding: 14, paddingTop: 48 }}>
			The map is available in the Android and iOS apps.
		</Text>
	);
}
