import { get } from "idb-keyval";

export const CLASS_BLOCKS = ["B1", "B2", "B3", "B4"] as const;
export type ClassBlock = (typeof CLASS_BLOCKS)[number];
export type ClassBlockAssignments = Partial<Record<ClassBlock, string>>;
export const CLASS_BLOCKS_KEY = "patterdraw:class-blocks:v1";

// Only project IDs belong in this device-local index. The active lesson lives
// in autosave and inactive lessons use the existing complete Recent Projects
// records. Renaming or exporting a lesson cannot move a class shortcut.
export function parseClassBlocks(value: unknown): ClassBlockAssignments {
  if (value === undefined) return {};
  const invalid = () => new Error("Class shortcuts could not be read. Your saved projects have been kept.");
  if (!value || typeof value !== "object" || Object.getPrototypeOf(value) !== Object.prototype) throw invalid();
  const assignments: ClassBlockAssignments = {};
  const seen = new Set<string>();
  for (const [label, id] of Object.entries(value)) {
    const block = CLASS_BLOCKS.find((candidate) => candidate === label);
    if (!block || typeof id !== "string" || !id.trim() || seen.has(id)) throw invalid();
    assignments[block] = id;
    seen.add(id);
  }
  return assignments;
}

export async function loadClassBlocks(): Promise<ClassBlockAssignments> {
  return parseClassBlocks(await get(CLASS_BLOCKS_KEY));
}

export function classBlockForProject(
  assignments: ClassBlockAssignments,
  projectId: string | undefined,
): ClassBlock | undefined {
  return projectId ? CLASS_BLOCKS.find((block) => assignments[block] === projectId) : undefined;
}
