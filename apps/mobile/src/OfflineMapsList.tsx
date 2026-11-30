import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { Action, fonts, themedStyles } from "./Design";
import type { OfflineMapListItem } from "./offline-map-plan";
import { listOfflineMaps, offlineMapsSupported, removeOfflineMap } from "./offline-maps";

export default function OfflineMapsList({
	server,
	nickname,
	onRemoved,
}: {
	server: string;
	nickname: string;
	onRemoved: () => void;
}) {
	const styles = useStyles();
	const [open, setOpen] = useState(false);
	const [items, setItems] = useState<OfflineMapListItem[] | null>(null);
	const [error, setError] = useState("");
	const [removing, setRemoving] = useState<string | null>(null);
	useEffect(() => {
		if (!open) return;
		let active = true;
		let timer: ReturnType<typeof setTimeout>;
		const refresh = async () => {
			try {
				const list = await listOfflineMaps({ server, nickname });
				if (active) setItems(list);
			} catch {
				if (active) setError("Could not load offline maps.");
			} finally {
				if (active) timer = setTimeout(refresh, 1500);
			}
		};
		void refresh();
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [open, server, nickname]);

	if (!offlineMapsSupported) return null;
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
		<View style={styles.panel}>
			<Action
				title={open ? "Hide saved maps" : "Manage offline maps"}
				onPress={() => setOpen(!open)}
			/>
			{open && (
				<>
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
				</>
			)}
		</View>
	);
}

const useStyles = themedStyles((colors) => ({
	panel: { gap: 8 },
	title: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16 },
	caption: { color: colors.muted, fontFamily: fonts.light, fontSize: 15 },
}));
