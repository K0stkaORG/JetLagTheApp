import type { GetDatasetResponse, Polygon } from "@jetlag/shared-types";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { Action, fonts, themedStyles } from "./Design";
import GameMap from "./GameMap";
import {
	MAP_MARGIN_METERS,
	datasetGameArea,
	offlineMapStatus,
	planOfflineMap,
	type DatasetMapScope,
	type MapPlan,
	type OfflineMapInfo,
} from "./offline-map-plan";
import { downloadOfflineMap, getOfflineMap, offlineMapStyle, offlineMapsSupported } from "./offline-maps";
import { getDataset } from "./server";

export default function OfflineMapDownload({
	server,
	nickname,
	datasetId,
	token,
	onPlan,
	onArea,
	onStatus,
	loadArea = false,
	open,
	renderPreview,
}: DatasetMapScope & {
	token: string;
	onArea?: (area: Polygon | null) => void;
	onPlan?: (plan: MapPlan | null) => void;
	onStatus?: (status: string) => void;
	loadArea?: boolean;
	open?: boolean;
	renderPreview?: (plan: MapPlan | null, name?: string, offlineAction?: ReactNode) => ReactNode;
}) {
	const styles = useStyles();
	const [expandedInternally, setExpanded] = useState(false);
	const expanded = open ?? expandedInternally;
	const [dataset, setDataset] = useState<GetDatasetResponse | null>(null);
	const [info, setInfo] = useState<OfflineMapInfo>({ plan: null, status: "Not downloaded" });
	const [starting, setStarting] = useState(false);
	const [error, setError] = useState("");
	const [reload, setReload] = useState(0);
	const [attempt, setAttempt] = useState(0);
	const shouldLoad =
		loadArea || Boolean(renderPreview) || (expanded && offlineMapsSupported && Boolean(offlineMapStyle));
	const plan = useMemo(() => (dataset ? planOfflineMap(dataset) : info.plan), [dataset, info.plan]);

	useEffect(() => {
		if (!offlineMapsSupported) return;
		let active = true;
		let timer: ReturnType<typeof setTimeout>;
		const refresh = async () => {
			const state = await getOfflineMap({ server, nickname, datasetId }).catch((): OfflineMapInfo => ({
				plan: null,
				status: "Incomplete",
			}));
			if (!active) return;
			setInfo(state);
			if (state.status === "Downloading") timer = setTimeout(refresh, 1000);
		};
		void refresh();
		return () => {
			active = false;
			clearTimeout(timer);
		};
	}, [server, nickname, datasetId, reload]);

	useEffect(() => {
		onPlan?.(plan);
	}, [onPlan, plan]);

	useEffect(() => {
		if (!onArea) return;
		onArea(dataset ? datasetGameArea(dataset) : (plan?.area ?? null));
	}, [dataset, onArea, plan]);

	useEffect(() => {
		if (!shouldLoad) return;
		let active = true;
		void getDataset(server, token, datasetId)
			.then((result) => {
				if (active) setDataset(result);
			})
			.catch((failure: unknown) => {
				if (active) setError(failure instanceof Error ? failure.message : "Could not load the dataset.");
			});
		return () => {
			active = false;
		};
	}, [shouldLoad, server, token, datasetId, attempt]);

	const status = starting ? "Downloading" : offlineMapStatus(info, dataset?.version, plan);
	const statusLabel =
		status === "Downloading" && info.percentage !== undefined
			? `Downloading · ${Math.floor(info.percentage)}%`
			: status;

	useEffect(() => {
		onStatus?.(statusLabel);
	}, [onStatus, statusLabel]);

	if (!offlineMapsSupported)
		return (
			renderPreview?.(plan, dataset?.metadata.name) ??
			(open ? <Text style={styles.caption}>Offline maps are available in the Android and iOS apps.</Text> : null)
		);
	const start = async () => {
		if (!dataset || starting) return;
		setStarting(true);
		setError("");
		try {
			await downloadOfflineMap({ server, nickname, datasetId }, dataset);
		} catch {
			setError("The offline map download could not start. Try again.");
			setInfo({ plan, status: "Incomplete" });
		} finally {
			setStarting(false);
			setReload((value) => value + 1);
		}
	};
	const loading = expanded && Boolean(offlineMapStyle) && !dataset && !error;
	const canDownload = Boolean(offlineMapStyle && dataset && plan);
	const actionLabel =
		status === "Ready offline"
			? "Inspect saved offline map"
			: status === "Incomplete"
				? "Retry offline map download"
				: status === "Downloading"
					? statusLabel
					: "Download offline map";
	const offlineAction = (canDownload || status === "Ready offline" || status === "Downloading") && (
		<Pressable
			accessibilityRole="button"
			accessibilityLabel={expanded ? "Hide offline map details" : actionLabel}
			accessibilityState={{ expanded }}
			style={({ pressed }) => [styles.compact, pressed && styles.pressed]}
			onPress={() => {
				if (!expanded && canDownload && (status === "Not downloaded" || status === "Incomplete")) {
					void start();
					return;
				}
				setExpanded(!expanded);
			}}>
			<Text style={styles.compactText}>
				{status === "Ready offline"
					? "✓"
					: status === "Downloading"
						? info.percentage === undefined
							? "…"
							: `${Math.floor(info.percentage)}%`
						: status === "Incomplete"
							? "↻"
							: "↓"}
			</Text>
		</Pressable>
	);
	return (
		<View style={styles.panel}>
			{renderPreview?.(plan, dataset?.metadata.name, offlineAction)}
			{expanded && (
				<>
					<Text
						accessibilityLiveRegion="polite"
						style={styles.caption}>
						{statusLabel}
					</Text>
					{!offlineMapStyle && (
						<Text style={styles.caption}>Offline maps require an offline-enabled map source.</Text>
					)}
					{loading && <Text style={styles.caption}>Loading game area…</Text>}
					{plan && (
						<>
							<Text style={styles.caption}>
								Game area + {MAP_MARGIN_METERS} m margin · Zoom {plan.minZoom}–{plan.maxZoom}
							</Text>
							<GameMap
								key={plan.bounds.join(",")}
								plan={plan}
								players={[]}
							/>
						</>
					)}
					{dataset && !plan && (
						<Text style={styles.caption}>This dataset has no downloadable game area.</Text>
					)}
					{error ? (
						<Text
							accessibilityRole="alert"
							style={styles.caption}>
							{error}
						</Text>
					) : null}
					{error && !dataset && (
						<Action
							title="Retry loading game area"
							onPress={() => {
								setError("");
								setAttempt((value) => value + 1);
							}}
						/>
					)}
					{offlineMapStyle && dataset && plan && status !== "Ready offline" && (
						<Action
							title={status === "Incomplete" || error ? "Retry download" : "Download offline map"}
							disabled={starting || status === "Downloading"}
							onPress={start}
						/>
					)}
				</>
			)}
		</View>
	);
}

const useStyles = themedStyles((colors) => ({
	panel: { gap: 8 },
	compact: {
		minWidth: 44,
		minHeight: 44,
		alignItems: "center",
		justifyContent: "center",
		borderRadius: 22,
		backgroundColor: colors.purple,
		paddingHorizontal: 8,
	},
	compactText: { color: colors.onAccent, fontSize: 18 },
	pressed: { opacity: 0.7 },
	caption: { color: colors.muted, fontFamily: fonts.light, fontSize: 15 },
}));
