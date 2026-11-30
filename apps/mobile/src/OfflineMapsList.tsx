import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Action, fonts, themedStyles } from "./Design";
import type { OfflineMapListItem } from "./offline-map-plan";
import { listOfflineMaps, removeOfflineMap } from "./offline-maps";

export default function OfflineMapsList({
	server,
	nickname,
	onRemoved,
	onClose,
}: {
	server: string;
	nickname: string;
	onRemoved: () => void;
	onClose: () => void;
}) {
	const styles = useStyles();
	const [items, setItems] = useState<OfflineMapListItem[] | null>(null);
	const [loadError, setLoadError] = useState(false);
	const [error, setError] = useState("");
	const [removing, setRemoving] = useState<string | null>(null);
	useEffect(() => {
		let active = true;
		let timer: ReturnType<typeof setTimeout>;
		const refresh = async () => {
			try {
				const list = await listOfflineMaps({ server, nickname });
				if (active) {
					setItems(list);
					setLoadError(false);
				}
			} catch {
				if (active) setLoadError(true);
			} finally {
				if (active) timer = setTimeout(refresh, 1500);
			}
		};
		void refresh();
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [server, nickname]);

	const remove = async (id: string) => {
		setError("");
		setRemoving(id);
		try {
			await removeOfflineMap({ server, nickname }, id);
			setItems((list) => list?.filter((item) => item.id !== id) ?? null);
			onRemoved();
		} catch (failure) {
			setError(failure instanceof Error ? failure.message : "Could not remove the offline map.");
		} finally {
			setRemoving(null);
		}
	};
	return (
		<Modal
			animationType="slide"
			onRequestClose={onClose}>
			<SafeAreaView style={styles.screen}>
				<View style={styles.header}>
					<Text
						accessibilityRole="header"
						style={styles.heading}>
						Saved maps
					</Text>
					<Action
						title="Close"
						accessibilityLabel="Close saved maps"
						onPress={onClose}
					/>
				</View>
				<ScrollView contentContainerStyle={styles.list}>
					{items === null && !loadError && <ActivityIndicator accessibilityLabel="Loading saved maps" />}
					{loadError && (
						<Text
							accessibilityRole="alert"
							style={styles.caption}>
							Could not load offline maps.
						</Text>
					)}
					{items?.length === 0 && <Text style={styles.caption}>No offline maps for this account.</Text>}
					{items?.map((item) => (
						<View
							key={item.id}
							style={styles.panel}>
							<Text style={styles.title}>{item.name}</Text>
							<Text style={styles.caption}>
								Version {item.version} · {item.status}
								{item.updateStatus ? ` · Update ${item.updateStatus.toLowerCase()}` : ""}
							</Text>
							<Action
								title="Remove offline map"
								accessibilityLabel={`Remove offline map for ${item.name}`}
								disabled={
									removing !== null ||
									item.status === "Downloading" ||
									item.updateStatus === "Downloading"
								}
								onPress={() => remove(item.id)}
							/>
						</View>
					))}
					{error ? (
						<Text
							accessibilityRole="alert"
							style={styles.caption}>
							{error}
						</Text>
					) : null}
				</ScrollView>
			</SafeAreaView>
		</Modal>
	);
}

const useStyles = themedStyles((colors) => ({
	screen: { flex: 1, backgroundColor: colors.surface },
	header: { padding: 16, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
	heading: { color: colors.ink, fontFamily: fonts.bold, fontSize: 24 },
	list: { padding: 16, gap: 16 },
	panel: { gap: 8 },
	title: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16 },
	caption: { color: colors.muted, fontFamily: fonts.light, fontSize: 15 },
}));
