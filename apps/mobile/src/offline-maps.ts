import type { GetDatasetResponse } from "@jetlag/shared-types";
import type { DatasetMapScope, OfflineMapInfo, OfflineMapListItem } from "./offline-map-plan";

export const offlineMapsSupported = false;
export const offlineMapStyle: string | undefined = undefined;

export async function getOfflineMap(_scope: DatasetMapScope): Promise<OfflineMapInfo> {
	return { plan: null, status: "Not downloaded" };
}

export async function downloadOfflineMap(_scope: DatasetMapScope, _dataset: GetDatasetResponse): Promise<void> {
	throw new Error("Offline maps require the Android or iOS app.");
}

export async function listOfflineMaps(_scope: Omit<DatasetMapScope, "datasetId">): Promise<OfflineMapListItem[]> {
	return [];
}

export async function removeOfflineMap(_scope: Omit<DatasetMapScope, "datasetId">, _id: string) {}
