import type { JoinGameDataPacket, MultiPolygon, Polygon } from "@jetlag/shared-types";
import { Text } from "react-native";
import { useTheme } from "./Design";
import type { MapOverlay } from "./map-overlays";
import type { MapPlan } from "./offline-map-plan";

export type GameMapProps = {
	players: JoinGameDataPacket["players"];
	plan?: MapPlan | null;
	mode?: "card" | "full";
	gameArea?: Polygon | null;
	possibleArea?: MultiPolygon | null;
	overlayVisibility?: Partial<Record<MapOverlay, boolean>>;
	bottomOverlay?: number;
	onCreditsAvailable?: (open: (() => void) | null) => void;
	onCameraMessage?: (message: string) => void;
};

export default function GameMap(_props: GameMapProps) {
	const { colors } = useTheme();
	return (
		<Text style={{ color: colors.muted, padding: 14, paddingTop: 48 }}>
			The map is available in the Android and iOS apps.
		</Text>
	);
}
