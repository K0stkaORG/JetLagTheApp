import { useTheme } from "@/hooks/use-theme";
import { getLayerSwatch, type MapOverlayLayer } from "@/lib/datasetLayers";
import { useMemo } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";

type DatasetLayersPanelProps = {
	layers: MapOverlayLayer[];
	visibleIds: ReadonlySet<string>;
	onToggle: (id: string, visible: boolean) => void;
	onShowAll: () => void;
	onHideAll: () => void;
};

/**
 * Toggle list for the dataset map overlay layers, shown in the game screen's
 * floating "layers" panel. Rows show the layer's swatch, its label and a
 * switch; the header offers show/hide-all shortcuts.
 */
export function DatasetLayersPanel({ layers, visibleIds, onToggle, onShowAll, onHideAll }: DatasetLayersPanelProps) {
	const theme = useTheme();
	const styles = useMemo(() => createStyles(theme), [theme]);

	const allVisible = layers.length > 0 && layers.every((layer) => visibleIds.has(layer.id));

	return (
		<View style={styles.container}>
			<View style={styles.headerRow}>
				<Text style={styles.sectionLabel}>Map layers</Text>
				<Pressable
					onPress={allVisible ? onHideAll : onShowAll}
					style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}>
					<Text style={styles.headerButtonText}>{allVisible ? "Hide all" : "Show all"}</Text>
				</Pressable>
			</View>

			{layers.length === 0 ? (
				<Text style={styles.emptyText}>No layers available for this dataset.</Text>
			) : (
				layers.map((layer) => {
					const visible = visibleIds.has(layer.id);
					return (
						<View
							key={layer.id}
							style={styles.layerRow}>
							<View style={[styles.swatch, { backgroundColor: getLayerSwatch(layer) }]} />
							<Text
								style={[styles.layerLabel, !visible && styles.layerLabelHidden]}
								numberOfLines={1}>
								{layer.label}
							</Text>
							<Switch
								value={visible}
								onValueChange={(value) => onToggle(layer.id, value)}
								trackColor={{ true: theme.backgroundSelected, false: theme.border }}
								thumbColor={visible ? theme.text : theme.textSecondary}
								style={styles.switch}
							/>
						</View>
					);
				})
			)}
		</View>
	);
}

const createStyles = (theme: ReturnType<typeof useTheme>) =>
	StyleSheet.create({
		container: {
			gap: 4,
		},
		headerRow: {
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "space-between",
			paddingBottom: 4,
		},
		sectionLabel: {
			fontSize: 12,
			color: theme.textSecondary,
			textTransform: "uppercase",
			letterSpacing: 1,
			fontWeight: "600",
		},
		headerButton: {
			paddingHorizontal: 10,
			paddingVertical: 5,
			borderRadius: 8,
			backgroundColor: theme.backgroundSelected,
		},
		headerButtonText: {
			fontSize: 12,
			fontWeight: "600",
			color: theme.text,
		},
		pressed: {
			opacity: 0.7,
		},
		layerRow: {
			flexDirection: "row",
			alignItems: "center",
			gap: 10,
			paddingVertical: 4,
		},
		swatch: {
			width: 14,
			height: 14,
			borderRadius: 7,
			borderWidth: 1,
			borderColor: theme.border,
		},
		layerLabel: {
			flex: 1,
			fontSize: 14,
			color: theme.text,
		},
		layerLabelHidden: {
			color: theme.textSecondary,
		},
		switch: {
			transform: [{ scale: 0.8 }],
		},
		emptyText: {
			fontSize: 14,
			color: theme.textSecondary,
			fontStyle: "italic",
			paddingVertical: 6,
		},
	});
