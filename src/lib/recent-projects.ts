import { createStore, get, getMany, keys, promisifyRequest } from "idb-keyval";
import type { ClassroomProject, LoadedClassroomProject } from "../types";
import { CLASS_BLOCKS_KEY, classBlockForProject, parseClassBlocks, type ClassBlock } from "./class-blocks";
import { createLocalId } from "./id";
import { assertSafeProject, sanitizeProject } from "./safety";

const SUMMARY_PREFIX = "patterdraw:recent:summary:v1:";
const PROJECT_PREFIX = "patterdraw:recent:project:v1:";
const recentStore = createStore("keyval-store", "keyval");
const SWITCH_KEY = "patterdraw:recent:switch:v1";

export interface RecentProjectSummary {
  id: string;
  title: string;
  version: string;
  leftAt: number;
  pdfPageCount: number;
  classBlock?: ClassBlock;
}

export interface RecentProjectSwitch {
  blankId: string;
  blankManifestHash: string;
  recentId: string;
}

export function recentProjectTitle(project: ClassroomProject): string {
  if (project.titleMode !== "custom") {
    const source = Object.values(project.pdfDocuments)[0];
    if (source) return source.name;
  }
  return project.title;
}

export function getRecentProjectSummary(id: string): Promise<RecentProjectSummary | undefined> {
  return get<RecentProjectSummary>(SUMMARY_PREFIX + id);
}

export function recentProjectEntries(
  loaded: LoadedClassroomProject,
  classBlock?: ClassBlock,
): [[string, RecentProjectSummary], [string, LoadedClassroomProject]] {
  const { project } = loaded;
  const summary = {
    id: project.id,
    title: recentProjectTitle(project),
    version: createLocalId(),
    leftAt: Date.now(),
    pdfPageCount: project.pdfPageOrder?.length ?? 0,
    ...(classBlock ? { classBlock } : {}),
  };
  return [
    [SUMMARY_PREFIX + project.id, summary],
    [PROJECT_PREFIX + project.id, loaded],
  ];
}

export async function listRecentProjects(): Promise<RecentProjectSummary[]> {
  const summaryKeys = (await keys()).filter(
    (key): key is string => typeof key === "string" && key.startsWith(SUMMARY_PREFIX),
  );
  if (!summaryKeys.length) return [];
  const summaries = await getMany<RecentProjectSummary>(summaryKeys);
  return summaries
    .filter((entry): entry is RecentProjectSummary => entry !== undefined)
    .sort((first, second) => second.leftAt - first.leftAt);
}

export function recentProjectKeys(id: string): [string, string] {
  return [SUMMARY_PREFIX + id, PROJECT_PREFIX + id];
}

export async function loadRecentProject(id: string): Promise<LoadedClassroomProject & { summary: RecentProjectSummary }> {
  const [summary, loaded] = await getMany(recentProjectKeys(id)) as [
    RecentProjectSummary | undefined, LoadedClassroomProject | undefined,
  ];
  if (!summary || summary.id !== id || !loaded || loaded.project.id !== id) {
    throw new Error("This recent project is no longer available.");
  }
  assertSafeProject(loaded.project);
  return { project: sanitizeProject(loaded.project), pdfBytes: loaded.pdfBytes, summary };
}

export async function deleteRecentProject(entry: RecentProjectSummary): Promise<boolean> {
  return recentStore("readwrite", (store) => {
    let removed = false;
    const request = store.get(SUMMARY_PREFIX + entry.id);
    request.onsuccess = () => {
      const current = request.result as RecentProjectSummary | undefined;
      if (!current || current.version !== entry.version || current.classBlock !== entry.classBlock) return;
      // Never let a stale Remove action clear a different lesson or leave a
      // shortcut pointing at a missing record. Reset both in one transaction.
      const blocksRequest = store.get(CLASS_BLOCKS_KEY);
      blocksRequest.onsuccess = () => {
        let blocks;
        try {
          blocks = parseClassBlocks(blocksRequest.result);
        } catch {
          store.transaction.abort();
          return;
        }
        if (classBlockForProject(blocks, entry.id) !== entry.classBlock) return;
        if (entry.classBlock) {
          delete blocks[entry.classBlock];
          store.put(blocks, CLASS_BLOCKS_KEY);
        }
        store.delete(SUMMARY_PREFIX + entry.id);
        store.delete(PROJECT_PREFIX + entry.id);
        removed = true;
      };
    };
    return promisifyRequest(store.transaction).then(() => removed);
  });
}

export function readRecentProjectSwitch(): RecentProjectSwitch | null {
  try {
    const raw = sessionStorage.getItem(SWITCH_KEY);
    const intent = raw ? JSON.parse(raw) as Partial<RecentProjectSwitch> | null : null;
    return typeof intent?.blankId === "string"
      && typeof intent.blankManifestHash === "string"
      && typeof intent.recentId === "string"
      ? { blankId: intent.blankId, blankManifestHash: intent.blankManifestHash, recentId: intent.recentId }
      : null;
  } catch {
    return null;
  }
}

export function clearRecentProjectSwitch(): void {
  try {
    sessionStorage.removeItem(SWITCH_KEY);
  } catch {
    // The intent only applies to its unique blank project ID.
  }
}
