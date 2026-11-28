import type { GetDatasetResponse } from "@jetlag/shared-types";
import { OfflineManager } from "@maplibre/maplibre-react-native";
import { TurboModuleRegistry, type TurboModule } from "react-native";
import {
	BRIGHT_MAX_BYTES,
	BRIGHT_MAX_TILES,
	CONFIGURED_MAP_STYLE,
	ONLINE_MAP_STYLE,
	planOfflineMap,
	type DatasetMapScope,
	type OfflineMapInfo,
	type OfflineMapListItem,
} from "./offline-map-plan";

import { reuseCoverage, type Coverage, type CoveragePack } from "./offline-map-coverage";
import {
	collectDownloads,
	deleteDataset,
	groupKey,
	readDataset,
	retireDownloads,
	retirePacks,
	withDownloads,
	writeDataset,
	type DownloadEntry,
	type DownloadIndex,
	type Download,
} from "./offline-map-index.native";

export const offlineMapsSupported = true;

const nativeOffline = TurboModuleRegistry.get<TurboModule & { supportsBrightOffline?: () => boolean }>(
	"MLRNOfflineModule",
);
const publicBrightAvailable = nativeOffline?.supportsBrightOffline?.() === true;
const explicitPublicSource = /^https?:\/\/tiles\.openfreemap\.org(?:[/:]|$)/i.test(CONFIGURED_MAP_STYLE ?? "");
export const offlineMapStyle =
	explicitPublicSource || !CONFIGURED_MAP_STYLE
		? publicBrightAvailable
			? ONLINE_MAP_STYLE
			: undefined
		: CONFIGURED_MAP_STYLE;

type Pack = Awaited<ReturnType<typeof OfflineManager.getPack>>;
const jobs = new Map<string, Promise<void>>();
const progress = new Map<string, number>();
const failedJobs = new Set<string>();
let downloadQueue = Promise.resolve();
const jobKey = ({ server, nickname, datasetId }: DatasetMapScope) => JSON.stringify([server, nickname, datasetId]);
const matchesScope = (record: DatasetMapScope, scope: Omit<DatasetMapScope, "datasetId">) =>
	record.server === scope.server && record.nickname === scope.nickname;
const notDownloaded: OfflineMapInfo = { plan: null, status: "Not downloaded" };
const incomplete: OfflineMapInfo = { plan: null, status: "Incomplete" };

function complete(status: Awaited<ReturnType<Pack["status"]>>, style: string) {
	return (
		status.state === "complete" &&
		(style !== ONLINE_MAP_STYLE ||
			(status.completedTileCount <= BRIGHT_MAX_TILES && status.completedResourceSize <= BRIGHT_MAX_BYTES))
	);
}

async function describe(record: Download | undefined, scope: DatasetMapScope) {
	if (jobs.has(jobKey(scope))) return { plan: null, status: "Downloading", percentage: progress.get(jobKey(scope)) } satisfies OfflineMapInfo;
	if (!record) return failedJobs.has(jobKey(scope)) ? incomplete : notDownloaded;
	if (record.coverage.style !== offlineMapStyle || !record.packIds.length) return incomplete;
	const dataset = await readDataset(record).catch(() => null);
	if (dataset?.metadata?.datasetId !== scope.datasetId || dataset.version !== record.version) return incomplete;
	const plan = planOfflineMap(dataset);
	if (!plan || !sameCoverage({ ...record.coverage, ...plan }, record.coverage)) return incomplete;
	const packs = await OfflineManager.getPacks();
	const coverage: CoveragePack[] = [];
	for (const id of record.packIds) {
		const pack = packs.find((candidate) => candidate.id === id);
		if (!pack || !complete(await pack.status(), record.coverage.style)) return incomplete;
		const area = packCoverage(pack);
		if (!area) return incomplete;
		coverage.push({ id, coverage: area });
	}
	if (reuseCoverage(record.coverage, coverage).missing.length) return incomplete;
	return { plan, status: "Ready offline", version: record.version } satisfies OfflineMapInfo;
}

async function recoverDownload(
	index: DownloadIndex,
	entry: DownloadEntry,
	save: () => Promise<void>,
) {
	const { pending, current } = entry;
	if (!pending || jobs.has(jobKey(pending))) return;
	if ((await describe(pending, pending)).status !== "Ready offline") return;
	entry.current = pending;
	delete entry.pending;
	retireDownloads(index, current);
	await save();
}

export function getOfflineMap(scope: DatasetMapScope): Promise<OfflineMapInfo> {
	return withDownloads(async (index, save) => {
		const entries = Object.values(index.entries);
		const matches = (value?: Download): value is Download =>
			!!value && matchesScope(value, scope) && value.datasetId === scope.datasetId;
		const entry = entries.find(({ current, pending }) => matches(current) || matches(pending));
		if (entry) await recoverDownload(index, entry, save);
		if (matches(entry?.pending) && !matches(entry?.current) && !jobs.has(jobKey(scope))) return incomplete;
		return describe(matches(entry?.current) ? entry.current : undefined, scope);
	});
}

export function listOfflineMaps(scope: Omit<DatasetMapScope, "datasetId">): Promise<OfflineMapListItem[]> {
	return withDownloads(async (index, save) => {
		const list: OfflineMapListItem[] = [];
		for (const [id, entry] of Object.entries(index.entries)) {
			const scoped = entry.current ?? entry.pending;
			if (!scoped || !matchesScope(scoped, scope)) continue;
			await recoverDownload(index, entry, save);
			const { current, pending } = entry;
			const record = current ?? pending;
			if (!record) continue;
			const info = current || jobs.has(jobKey(record)) ? await describe(record, record) : incomplete;
			list.push({
				id,
				name: record.name,
				version: record.version,
				status: info.status,
				updateStatus:
					current && pending ? (jobs.has(jobKey(pending)) ? "Downloading" : "Incomplete") : undefined,
			});
		}
		return list.sort((a, b) => a.name.localeCompare(b.name));
	});
}

export function removeOfflineMap(scope: Omit<DatasetMapScope, "datasetId">, id: string) {
	return withDownloads(async (index, save) => {
		const entry = index.entries[id];
		const record = entry?.current ?? entry?.pending;
		if (!record || !matchesScope(record, scope)) return;
		if ([entry.current, entry.pending].some((item) => item && jobs.has(jobKey(item)))) {
			throw new Error("Wait for the map download to finish before removing it.");
		}
		delete index.entries[id];
		for (const item of [entry.current, entry.pending]) if (item) failedJobs.delete(jobKey(item));
		retireDownloads(index, entry.current, entry.pending);
		await save();
		await collectDownloads(index);
	});
}

function sameCoverage(left: Coverage, right: Coverage) {
	return (
		left.style === right.style &&
		left.source === right.source &&
		left.minZoom === right.minZoom &&
		left.maxZoom === right.maxZoom &&
		left.bounds.every((coordinate, index) => coordinate === right.bounds[index])
	);
}

function packCoverage(pack: Pack): Coverage | null {
	const value = pack.metadata.jetlagCoverage;
	if (
		value &&
		typeof value === "object" &&
		"style" in value &&
		typeof value.style === "string" &&
		"minZoom" in value &&
		typeof value.minZoom === "number" &&
		"maxZoom" in value &&
		typeof value.maxZoom === "number"
	) {
		return { style: value.style, source: "source" in value && typeof value.source === "string" ? value.source : undefined, minZoom: value.minZoom, maxZoom: value.maxZoom, bounds: pack.bounds };
	}
	// Packs created before the download index stored style and zooms in the coverage key.
	const key = pack.metadata.coverage;
	if (typeof key === "string") {
		try {
			const separator = key.lastIndexOf(":[");
			const style = JSON.parse(key.slice(0, separator)) as string;
			const [, , , minZoom, maxZoom] = JSON.parse(key.slice(separator + 1));
			if (typeof style === "string" && typeof minZoom === "number" && typeof maxZoom === "number")
				return { style, minZoom, maxZoom, bounds: pack.bounds };
		} catch {
			// This pack does not identify its coverage.
		}
	}
	return null;
}

export async function downloadOfflineMap(scope: DatasetMapScope, dataset: GetDatasetResponse) {
	const style = offlineMapStyle;
	const plan = planOfflineMap(dataset);
	if (!style || !plan || dataset.metadata.datasetId !== scope.datasetId) {
		throw new Error("Offline coverage is unavailable for this dataset.");
	}
	const key = jobKey(scope);
	if (jobs.has(key)) return;
	const target: Coverage = { style, bounds: plan.bounds, minZoom: plan.minZoom, maxZoom: plan.maxZoom };
	failedJobs.delete(key);
	const task = downloadQueue.then(() => runDownload(scope, dataset, target));
	jobs.set(key, task);
	downloadQueue = task
		.catch(() => {
			failedJobs.add(key);
		})
		.finally(() => {
			jobs.delete(key);
			progress.delete(key);
		});
}

async function runDownload(scope: DatasetMapScope, dataset: GetDatasetResponse, target: Coverage) {
	const base = groupKey({ ...scope, metadataId: dataset.metadata.metadataId });
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 12_000);
	const { sources, sprite, glyphs } = await (async () => {
		try {
			const response = await fetch(target.style, {
				signal: controller.signal,
				headers: target.style === ONLINE_MAP_STYLE ? { "User-Agent": "JetLagTheApp/1.0 (Android)" } : undefined,
			});
			if (!response.ok) throw new Error("Could not load the offline map style.");
			return await response.json();
		} finally {
			clearTimeout(timer);
		}
	})();
	if (!sources || typeof sources !== "object") throw new Error("The offline map style has no sources.");
	target = { ...target, source: JSON.stringify({ sources, sprite, glyphs }) };
	let group = base;
	const gaps = await withDownloads(async (index, save) => {
		const version = index.entries[base]?.current?.version;
		const revision = groupKey({ ...scope, metadataId: dataset.metadata.metadataId }, scope.datasetId);
		if (index.entries[revision] || (version !== undefined && version > dataset.version)) group = revision;
		const entry = (index.entries[group] ??= {});
		const previous = entry.pending;
		const compatible: CoveragePack[] = [];
		const packs = await OfflineManager.getPacks();
		for (const pack of packs) {
			const coverage = packCoverage(pack);
			if (coverage?.style === target.style && complete(await pack.status(), coverage.style)) {
				compatible.push({ id: pack.id, coverage });
			}
		}
		const { ids, missing } = reuseCoverage(target, compatible);
		const resumable = packs
			.filter((pack) => {
				const coverage = packCoverage(pack);
				return coverage && missing.some((gap) => sameCoverage(coverage, gap));
			})
			.map((pack) => pack.id);
		const files = writeDataset(dataset);
		entry.pending = {
			...scope,
			...files,
			version: dataset.version,
			metadataId: dataset.metadata.metadataId,
			name: dataset.metadata.name,
			coverage: target,
			packIds: [...new Set([...ids, ...resumable])],
		};
		retireDownloads(index, previous);
		try {
			await save();
		} catch (error) {
			deleteDataset(files);
			throw error;
		}
		return missing;
	});

	for (const [gapIndex, gap] of gaps.entries()) {
		const job = await withDownloads(async (index, save) => {
			const pending = index.entries[group].pending!;
			const packs = await OfflineManager.getPacks();
			let pack = packs.find((candidate) => {
				const coverage = packCoverage(candidate);
				return coverage && sameCoverage(coverage, gap);
			});
			const existing = !!pack;
			const onError = (failed: Pack) => {
				void failed.pause().catch(() => {});
			};
			if (pack) {
				await OfflineManager.addListener(pack.id, () => {}, onError);
			} else {
				pack = await OfflineManager.createPack(
					{
						mapStyle: gap.style,
						bounds: gap.bounds,
						minZoom: gap.minZoom,
						maxZoom: gap.maxZoom,
						metadata: { jetlagCoverage: gap },
					},
					() => {},
					onError,
				);
			}
			pending.packIds = [...new Set([...pending.packIds, pack.id])];
			try {
				await save();
			} catch (error) {
				OfflineManager.removeListener(pack.id);
				await pack.pause().catch(() => {});
				if (!existing) await OfflineManager.deletePack(pack.id).catch(() => {});
				throw error;
			}
			return pack;
		});
		try {
			let status = await job.status();
			if (!complete(status, gap.style) && status.state !== "active") {
				await job.resume();
				status = await job.status();
			}
			let lastProgressAt = Date.now();
			let resources = -1;
			while (!complete(status, gap.style)) {
				const fraction = status.requiredResourceCount > 0
					? Math.min(1, status.completedResourceCount / status.requiredResourceCount)
					: 0;
				progress.set(jobKey(scope), Math.floor(100 * (gapIndex + fraction) / gaps.length));
				if (status.state !== "active") throw new Error("Offline download stopped.");
				if (resources !== status.completedResourceCount) {
					resources = status.completedResourceCount;
					lastProgressAt = Date.now();
				}
				if (Date.now() - lastProgressAt > 30_000) {
					await job.pause();
					throw new Error("Offline download stalled.");
				}
				await new Promise((resolve) => setTimeout(resolve, 650));
				status = await job.status();
			}
		} finally {
			OfflineManager.removeListener(job.id);
		}
	}

	await withDownloads(async (index, save) => {
		const entry = index.entries[group];
		const previous = entry.current;
		const pending = entry.pending!;
		const packs = await OfflineManager.getPacks();
		const finished: CoveragePack[] = [];
		for (const id of pending.packIds) {
			const pack = packs.find((candidate) => candidate.id === id);
			const coverage = pack && packCoverage(pack);
			if (pack && coverage && complete(await pack.status(), coverage.style)) finished.push({ id, coverage });
		}
		const result = reuseCoverage(target, finished);
		if (result.missing.length) throw new Error("Offline coverage is incomplete.");
		entry.current = { ...pending, packIds: result.ids };
		delete entry.pending;
		retireDownloads(index, previous);
		retirePacks(index, pending.packIds);
		await save();
		await collectDownloads(index);
	});
}
