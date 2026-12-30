import { describe, expect, it, vi } from "vitest";
import { serializeAsJSON } from "@excalidraw/excalidraw";
import type { SerializedScene } from "../types";
import { startTimerRuntime } from "./classroom-time/runtime";
import { createClassroomTimeWidgetScene } from "./classroom-time/scene";
import { createDefaultClassroomTimeWidgetMetadata } from "./classroom-time/types";
import { excalidrawExportElements, exportExcalidrawScene } from "./export-excalidraw";

vi.mock("@excalidraw/excalidraw", () => ({
  serializeAsJSON: vi.fn(() => "{}"),
}));

function drawing(elements: SerializedScene["elements"]): SerializedScene {
  return {
    id: "board", name: "Board", appState: { viewBackgroundColor: "#fffce8" }, elements,
    files: {
      photo: { id: "photo", dataURL: "data:image/png;base64,AA==" },
      private: { id: "private", dataURL: "data:image/png;base64,AQ==" },
    },
  };
}

describe("editable Excalidraw export", () => {
  it("includes nested frame contents, groups and labels but no unrelated shapes or deleted items", () => {
    const scene = drawing([
      { id: "label", type: "text", containerId: "shape" },
      { id: "shape", type: "rectangle", frameId: "nested",
        boundElements: [{ type: "text", id: "label" }, { type: "arrow", id: "external" }] },
      { id: "nested", type: "frame", frameId: "selected" },
      { id: "selected", type: "frame", customData: { classroomSlide: { order: 1 } } },
      { id: "external", type: "arrow", startBinding: { elementId: "shape" } },
      { id: "a", type: "ellipse", groupIds: ["group"] },
      { id: "b", type: "line", groupIds: ["group"], endBinding: { elementId: "external" } },
      { id: "deleted", type: "text", isDeleted: true, frameId: "selected" },
      { id: "constructor", type: "text", groupIds: ["toString"] },
    ]);
    const original = structuredClone(scene);
    const exported = excalidrawExportElements(scene, {
      selectedElementIds: { selected: true, a: true }, selectedGroupIds: { group: true },
    });
    expect(exported.map(({ id }) => id)).toEqual(["label", "shape", "nested", "selected", "a", "b"]);
    expect(exported[1].boundElements).toEqual([{ type: "text", id: "label" }]);
    expect(exported[3]).not.toHaveProperty("customData");
    expect(exported[5]).toMatchObject({ endBinding: null });
    expect(scene).toEqual(original);
  });

  it("ignores stale selected groups, even if a deleted member still has a selection flag", () => {
    const scene = drawing([
      { id: "prior", type: "image", groupIds: ["old"], fileId: "private" },
      { id: "deleted", type: "rectangle", groupIds: ["old"], isDeleted: true },
      { id: "equation", type: "image", fileId: "photo" },
    ]);
    const selection = { selectedElementIds: { equation: true, deleted: true }, selectedGroupIds: { old: true } } as const;
    exportExcalidrawScene(scene, selection);
    expect(serializeAsJSON).toHaveBeenLastCalledWith(
      [expect.objectContaining({ id: "equation" })], scene.appState, { photo: scene.files.photo }, "local",
    );
    expect(() => exportExcalidrawScene(scene, {
      selectedElementIds: {}, selectedGroupIds: { old: true },
    })).toThrow("Select objects");
  });

  it("does not expand an outer group when editing a nested selection", () => {
    const scene = drawing([
      { id: "a", type: "rectangle", groupIds: ["inner", "outer"] },
      { id: "b", type: "ellipse", groupIds: ["inner", "outer"] },
      { id: "other", type: "ellipse", groupIds: ["outer"] },
    ]);
    const elements = excalidrawExportElements(scene, {
      selectedElementIds: { a: true }, selectedGroupIds: { inner: true },
    });
    expect(elements.map(({ id }) => id)).toEqual(["a", "b"]);
  });

  it("captures only the chosen timer at export time without mutating its stored scene", () => {
    const startedAt = 10_000;
    const durationMs = 180_000;
    const createTimer = (ownerId: string) => {
      const base = createDefaultClassroomTimeWidgetMetadata("timer", ownerId);
      if (base.kind !== "timer") throw new Error("Expected timer metadata");
      return createClassroomTimeWidgetScene({
        metadata: {
          ...base, label: ownerId, timer: { ...base.timer, durationMs },
          runtime: startTimerRuntime({ ...base.runtime, remainingMs: durationMs }, durationMs, startedAt),
        },
        x: 0, y: 0, now: startedAt,
      });
    };
    const selected = createTimer("selected-timer");
    const other = createTimer("other-timer");
    const scene = drawing([...selected.elements, ...other.elements]);
    scene.files = Object.fromEntries([...selected.files, ...other.files].map((file) => [file.id, file]));
    const original = structuredClone(scene);
    const selection = { selectedElementIds: { [selected.anchorId]: true }, selectedGroupIds: {} } as const;
    exportExcalidrawScene(scene, selection, { capturedAt: startedAt + 35_000 });
    const [elements, , files] = vi.mocked(serializeAsJSON).mock.calls.at(-1)!;
    expect(elements.map(({ id }) => id)).toEqual(selected.elements.map(({ id }) => id));
    expect(elements).toContainEqual(expect.objectContaining({ text: "02:25", originalText: "02:25" }));
    expect(elements.every((element) => !element.customData)).toBe(true);
    expect(Object.keys(files!)).toEqual([selected.files[0].id]);
    expect(scene).toEqual(original);
  });

  it("disconnects references to excluded objects and leaves selected endpoints connected", () => {
    const scene = drawing([
      { id: "annotation", type: "text", containerId: "container", frameId: "frame" },
      { id: "arrow", type: "arrow", startBinding: { elementId: "included" }, endBinding: { elementId: "other" } },
      { id: "included", type: "rectangle", link: "removed", customData: { privateNote: "removed" } },
    ]);
    const exported = excalidrawExportElements(scene);
    expect(exported).toMatchObject([
      { frameId: null, containerId: null },
      { startBinding: { elementId: "included" }, endBinding: null },
      { link: null },
    ]);
    expect(exported[2]).not.toHaveProperty("customData");
  });

  it("serializes only selected live image bytes and visual data with the native local serializer", () => {
    const scene = drawing([
      { id: "image", type: "image", fileId: "photo", locked: true, customData: { pdfDocumentId: "pdf" } },
      { id: "unselected", type: "image", fileId: "private" },
    ]);
    const blob = exportExcalidrawScene(scene, { selectedElementIds: { image: true }, selectedGroupIds: {} });
    expect(blob.type).toBe("application/vnd.excalidraw+json");
    expect(serializeAsJSON).toHaveBeenLastCalledWith([
      { id: "image", type: "image", fileId: "photo", locked: true, frameId: null, link: null, boundElements: null },
    ], scene.appState, { photo: scene.files.photo }, "local");
  });

  it("refuses empty, stale and incomplete exports", () => {
    expect(() => exportExcalidrawScene(drawing([]))).toThrow("empty");
    const scene = drawing([{ id: "missing", type: "image", fileId: "no-image" }]);
    expect(() => exportExcalidrawScene(scene)).toThrow("unavailable");
    expect(() => exportExcalidrawScene(scene, { selectedElementIds: {}, selectedGroupIds: {} })).toThrow("Select objects");
  });
});
