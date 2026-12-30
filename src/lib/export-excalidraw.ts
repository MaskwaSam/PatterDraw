import { serializeAsJSON } from "@excalidraw/excalidraw";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { ClassroomProject, SerializedScene } from "../types";
import {
  canonicalizeClassroomTimeWidgetsForPersistence,
  expandClassroomTimeWidgetElementIds,
} from "./classroom-time/scene";
import { assertImportBlobBytes, MAX_NATIVE_SCENE_BLOB_BYTES } from "./structural-limits";

type Selection = Pick<AppState, "selectedElementIds" | "selectedGroupIds">;

// Follow ownership, never proximity or connector endpoints. Selecting a
// rectangle includes its label, not the other end of every attached arrow.
function selectedIds(elements: readonly ExcalidrawElement[], selection: Selection): ReadonlySet<string> {
  const included = new Set<string>();
  const groups = new Set<string>();
  const children = new Map<string, string[]>();
  for (const element of elements) {
    if (selection.selectedElementIds[element.id] === true) {
      included.add(element.id);
      // A programmatic selection can leave stale group flags behind. Only
      // expand a group vouched for by a live, explicitly selected member.
      for (const group of element.groupIds ?? []) {
        if (selection.selectedGroupIds[group] === true) groups.add(group);
      }
    }
    for (const parent of [element.frameId, element.type === "text" && element.containerId]) {
      if (!parent) continue;
      const list = children.get(parent) ?? [];
      list.push(element.id);
      children.set(parent, list);
    }
  }
  if (groups.size) {
    for (const element of elements) {
      if (element.groupIds?.some((group) => groups.has(group))) included.add(element.id);
    }
  }
  // Set iteration visits newly added children once, even for nested frames.
  for (const id of included) {
    for (const child of children.get(id) ?? []) included.add(child);
  }
  // The widget controls select their anchor. Keep its owned display parts
  // together even when the surrounding Excalidraw group isn't selected.
  return expandClassroomTimeWidgetElementIds(elements, included);
}

/** Input is the canonical, project-only scene, never the live display cache. */
export function excalidrawExportElements(
  scene: Pick<SerializedScene, "elements">,
  selection?: Selection,
): readonly ExcalidrawElement[] {
  const live = (scene.elements as unknown as readonly ExcalidrawElement[])
    .filter((element) => !element.isDeleted);
  const ids = selection ? selectedIds(live, selection) : new Set(live.map((element) => element.id));
  return live.filter((element) => ids.has(element.id)).map((element) => {
    // A native drawing contains editable visual elements, not PatterDraw
    // controls, timer generations, calendar caches or PDF document metadata.
    const { customData: _private, ...native } = element;
    return {
      ...native,
      link: null,
      frameId: element.frameId && ids.has(element.frameId) ? element.frameId : null,
      boundElements: element.boundElements?.filter((binding) => ids.has(binding.id)) ?? null,
      ...(element.type === "text" && element.containerId && !ids.has(element.containerId)
        ? { containerId: null } : {}),
      ...((element.type === "line" || element.type === "arrow") ? {
        startBinding: element.startBinding && ids.has(element.startBinding.elementId) ? element.startBinding : null,
        endBinding: element.endBinding && ids.has(element.endBinding.elementId) ? element.endBinding : null,
      } : {}),
    } as ExcalidrawElement;
  });
}

export function exportExcalidrawScene(
  scene: SerializedScene,
  selection?: Selection,
  { projectCalendar, capturedAt = Date.now() }: {
    projectCalendar?: ClassroomProject["projectCalendar"];
    capturedAt?: number;
  } = {},
): Blob {
  // Display ticks intentionally skip autosave. Refresh the active scene once,
  // before stripping widget metadata, without ever reading the device calendar.
  const snapshot = canonicalizeClassroomTimeWidgetsForPersistence(
    scene.elements as unknown as readonly ExcalidrawElement[],
    scene.files as unknown as BinaryFiles,
    projectCalendar,
    capturedAt,
  );
  const elements = excalidrawExportElements(snapshot, selection);
  if (!elements.length) {
    throw new Error(selection ? "Select objects before exporting." : "The drawing is empty.");
  }
  const files: BinaryFiles = Object.create(null);
  for (const element of elements) {
    if (element.type !== "image") continue;
    if (!element.fileId || !Object.hasOwn(snapshot.files, element.fileId)) {
      throw new Error("An image in the drawing is unavailable. Try opening the project again.");
    }
    files[element.fileId] = snapshot.files[element.fileId];
  }
  const json = serializeAsJSON(elements, scene.appState as unknown as AppState, files, "local");
  const blob = new Blob([json], { type: "application/vnd.excalidraw+json" });
  assertImportBlobBytes(blob, MAX_NATIVE_SCENE_BLOB_BYTES, "Excalidraw file");
  return blob;
}
