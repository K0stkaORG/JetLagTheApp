export type MapOverlay = "gameArea" | "playerMarkers" | "possibleArea";

export function visibleMapOverlays(
	visibility: Partial<Record<MapOverlay, boolean>> | undefined,
	hasPossibleArea: boolean,
): Record<MapOverlay, boolean> {
	return {
		gameArea: visibility?.gameArea ?? true,
		playerMarkers: visibility?.playerMarkers ?? true,
		possibleArea: hasPossibleArea && (visibility?.possibleArea ?? true),
	};
}
