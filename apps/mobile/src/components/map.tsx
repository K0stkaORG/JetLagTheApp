import { DEFAULT_STYLE } from "@/constants/map";
import type { MapBounds } from "@/lib/datasetLayers";
import { Camera, Map as MapLibreMap, UserLocation } from "@maplibre/maplibre-react-native";
import type { PressEvent, PressEventWithFeatures } from "@maplibre/maplibre-react-native";
import { useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import type { NativeSyntheticEvent } from "react-native";

/** Map tap event; `features` is present when the tap bubbled up from a source with its own `onPress`. */
export type MapPressEvent = NativeSyntheticEvent<PressEvent> | NativeSyntheticEvent<PressEventWithFeatures>;

type MapProps = {
	mapStyle?: string;
	center?: [number, number];
	zoom?: number;
	/** When set, the camera fits these bounds instead of using center/zoom. */
	bounds?: MapBounds | null;
	boundsPadding?: number;
	showUserLocation?: boolean;
	/** Called when the user taps the map (source presses that stop propagation never reach it). */
	onPress?: (event: MapPressEvent) => void;
	children?: React.ReactNode;
};

export default function Map({
	mapStyle = DEFAULT_STYLE,
	center = [0, 20],
	zoom = 2,
	bounds = null,
	boundsPadding = 60,
	showUserLocation = true,
	onPress,
	children,
}: MapProps) {
	const [isLoading, setIsLoading] = useState(true);

	return (
		<View style={styles.container}>
			<MapLibreMap
				style={styles.map}
				mapStyle={mapStyle}
				logo={false}
				attribution
				scaleBar={false}
				touchPitch={false}
				onPress={onPress}
				onDidFinishLoadingMap={() => setIsLoading(false)}>
				{bounds ? (
					<Camera
						// MapLibre bounds order: west, south, east, north
						bounds={[bounds.sw[0], bounds.sw[1], bounds.ne[0], bounds.ne[1]]}
						padding={{
							left: boundsPadding,
							right: boundsPadding,
							top: boundsPadding,
							bottom: boundsPadding,
						}}
						duration={0}
					/>
				) : (
					<Camera
						center={center}
						zoom={zoom}
						duration={0}
					/>
				)}
				{showUserLocation && <UserLocation />}
				{children}
			</MapLibreMap>
			{isLoading && (
				<View style={styles.loader}>
					<ActivityIndicator size="large" />
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
	},
	map: {
		flex: 1,
	},
	loader: {
		position: "absolute",
		left: 0,
		right: 0,
		top: 0,
		bottom: 0,
		justifyContent: "center",
		alignItems: "center",
		backgroundColor: "rgba(255,255,255,0.7)",
	},
});
