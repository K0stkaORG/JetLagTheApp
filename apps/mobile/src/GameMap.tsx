import type { JoinGameDataPacket } from "@jetlag/shared-types";
import { Text } from "react-native";
import type { MapPlan } from "./offline-map-plan";

export default function GameMap(_props: { players: JoinGameDataPacket["players"]; plan?: MapPlan | null }) {
	return <Text style={{ color: "#b9c5da" }}>The map is available in the Android and iOS apps.</Text>;
}
