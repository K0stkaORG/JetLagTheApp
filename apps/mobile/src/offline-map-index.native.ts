import type { GetDatasetResponse } from "@jetlag/shared-types";
import { OfflineManager } from "@maplibre/maplibre-react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { File, Paths } from "expo-file-system";
import { unreferencedPacks, type Coverage } from "./offline-map-coverage";
import { planOfflineMap, type DatasetMapScope } from "./offline-map-plan";

export type Download = DatasetMapScope & {
	metadataId: number;
	name: string;
	version: number;
	file: string;
	size: number;
	coverage: Coverage;
	packIds: string[];
};

export type DownloadEntry = { current?: Download; pending?: Download };
export type DownloadIndex = { entries: Record<string, DownloadEntry>; garbage: string[]; unusedFiles?: string[] };
const indexKey = "jetlag:offline-map-index:v2";
const legacyPrefix = "jetlag:offline-map:";
let operations = Promise.resolve();

export const groupKey = (
	{ server, nickname, metadataId }: Pick<Download, "server" | "nickname" | "metadataId">,
	revision?: number,
) =>
	JSON.stringify(revision === undefined ? [server, nickname, metadataId] : [server, nickname, metadataId, revision]);

export function withDownloads<T>(operation: (index: DownloadIndex, save: () => Promise<void>) => Promise<T>) {
	const task = operations.then(async () => {
		const raw = await AsyncStorage.getItem(indexKey);
		const index = raw ? (JSON.parse(raw) as DownloadIndex) : await migrate();
		await collectDownloads(index);
		return operation(index, () => saveIndex(index));
	});
	operations = task.then(
		() => {},
		() => {},
	);
	return task;
}

const saveIndex = (index: DownloadIndex) => AsyncStorage.setItem(indexKey, JSON.stringify(index));

export function retirePacks(index: DownloadIndex, ids: string[]) {
	index.garbage = unreferencedPacks(
		[...index.garbage, ...ids],
		Object.values(index.entries).flatMap(({ current, pending }) => [
			current?.packIds ?? [],
			pending?.packIds ?? [],
		]),
	);
}

export function retireDownloads(index: DownloadIndex, ...downloads: (Download | undefined)[]) {
	retirePacks(index, downloads.flatMap((item) => item?.packIds ?? []));
	index.unusedFiles = [...(index.unusedFiles ?? []), ...downloads.flatMap((item) => (item ? [item.file] : []))];
}

export async function collectDownloads(index: DownloadIndex) {
	if (!index.garbage.length && !index.unusedFiles?.length) return;
	const packs = index.garbage.length ? await OfflineManager.getPacks().catch(() => null) : [];
	if (index.unusedFiles?.length) {
		index.unusedFiles = index.unusedFiles.filter((file) => !deleteDataset({ file }));
	}
	if (!packs) {
		await saveIndex(index);
		return;
	}
	retirePacks(index, []);
	const remaining: string[] = [];
	for (const id of index.garbage) {
		if (!packs.some((pack) => pack.id === id)) continue;
		try {
			await OfflineManager.deletePack(id);
		} catch {
			remaining.push(id);
		}
	}
	index.garbage = remaining;
	await saveIndex(index);
}

function datasetFile(name: string) {
	if (!/^jetlag-dataset-[\w.-]+\.json$/.test(name)) throw new Error("Invalid offline dataset file");
	return new File(Paths.document, name);
}

export async function readDataset(download: Pick<Download, "file" | "size">): Promise<GetDatasetResponse | null> {
	const file = datasetFile(download.file);
	if (!file.exists || file.size !== download.size) return null;
	const raw = await file.text();
	try {
		return JSON.parse(raw) as GetDatasetResponse;
	} catch {
		return null;
	}
}

export function writeDataset(dataset: GetDatasetResponse) {
	const file = datasetFile(`jetlag-dataset-${Date.now()}-${Math.random().toString(36).slice(2)}.json`);
	try {
		file.create();
		file.write(JSON.stringify(dataset));
		return { file: file.name, size: file.size };
	} catch (error) {
		deleteDataset({ file: file.name });
		throw error;
	}
}

export function deleteDataset(download?: Pick<Download, "file">) {
	if (!download) return;
	try {
		const file = datasetFile(download.file);
		if (file.exists) file.delete();
		return true;
	} catch {
		return false;
	}
}

async function migrate(): Promise<DownloadIndex> {
	const index: DownloadIndex = { entries: {}, garbage: [] };
	const keys = (await AsyncStorage.getAllKeys()).filter((key) => key.startsWith(legacyPrefix));
	if (!keys.length) return index;
	const packs = await OfflineManager.getPacks();
	const migrated: { key: string; download: Download; ready: boolean }[] = [];
	for (const key of keys) {
		const raw = await AsyncStorage.getItem(key);
		if (!raw) continue;
		let scope: [string, string, number];
		let legacy: Pick<Download, "file" | "size" | "version"> & { coverage: string };
		let style: string;
		try {
			scope = JSON.parse(key.slice(legacyPrefix.length));
			legacy = JSON.parse(raw);
			style = JSON.parse(legacy.coverage.slice(0, legacy.coverage.lastIndexOf(":[")));
			if (!Array.isArray(scope) || scope.length !== 3) continue;
			datasetFile(legacy.file);
		} catch {
			continue;
		}
		const [server, nickname, datasetId] = scope;
		const dataset = await readDataset(legacy);
		if (!dataset || dataset.metadata?.datasetId !== datasetId || dataset.version !== legacy.version) continue;
		const plan = planOfflineMap(dataset);
		if (!plan || typeof style !== "string") continue;
		const pack = packs.find((candidate) => candidate.metadata.coverage === legacy.coverage);
		const ready = !!pack && (await pack.status()).state === "complete";
		migrated.push({
			key,
			ready,
			download: {
				file: legacy.file,
				size: legacy.size,
				version: legacy.version,
				server,
				nickname,
				datasetId,
				metadataId: dataset.metadata.metadataId,
				name: dataset.metadata.name,
				coverage: { style, bounds: plan.bounds, minZoom: plan.minZoom, maxZoom: plan.maxZoom },
				packIds: pack ? [pack.id] : [],
			},
		});
	}
	migrated.sort((a, b) => Number(b.ready) - Number(a.ready) || b.download.version - a.download.version);
	for (const { download, ready } of migrated) {
		const base = groupKey(download);
		const key = index.entries[base] ? groupKey(download, download.datasetId) : base;
		index.entries[key] = ready ? { current: download } : { pending: download };
	}
	await saveIndex(index);
	if (migrated.length) await AsyncStorage.multiRemove(migrated.map(({ key }) => key)).catch(() => {});
	return index;
}
