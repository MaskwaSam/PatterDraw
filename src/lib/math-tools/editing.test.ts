import { describe, expect, it } from "vitest";
import { MATH_TOOL_CATALOGUE } from "./catalogue";
import { editableMathToolConfiguration, editableMathToolSelection, resizedMathToolBounds } from "./editing";
import { sanitizeClassroomMathToolMetadata } from "./types";

function tool(id: string) {
  const definition = MATH_TOOL_CATALOGUE.find((entry) => entry.id === id)!;
  const result = definition.generate(definition.defaultConfiguration);
  return "pieces" in result ? result.pieces[0] : result;
}

describe("editing existing classroom examples", () => {
  it("reconstructs only the editable settings of each single configurable image", () => {
    for (const definition of MATH_TOOL_CATALOGUE) {
      const metadata = tool(definition.id).metadata;
      const editable = definition.configurable && definition.insertionStrategy === "single";
      expect(editableMathToolConfiguration(metadata), definition.id).toEqual(editable ? definition.defaultConfiguration : null);
    }
  });

  it("still reads a stored version 1 graph and rejects unknown versions and fields", () => {
    const current = tool("function-plotter").metadata;
    const previous = { ...current, expression: "-x^2", parserVersion: 1, discontinuityThreshold: 60, plotStrokeColor: "#d63c54" };
    Reflect.deleteProperty(previous, "showNumbers");
    expect(sanitizeClassroomMathToolMetadata(previous)).toEqual(previous);
    expect(editableMathToolConfiguration(previous)).toMatchObject({ kind: "function-plot", expression: "-x^2", showNumbers: false });
    expect(editableMathToolConfiguration({ ...previous, parserVersion: 3 })).toBeNull();
    expect(editableMathToolConfiguration({ ...current, arbitrary: true })).toBeNull();
    expect(editableMathToolConfiguration({ ...current, showNumbers: "false" })).toBeNull();
  });

  it("requires one eligible, unlocked, uncropped image", () => {
    const image = { id: "line", type: "image", fileId: "original", customData: { classroomMathTool: tool("number-line").metadata } };
    const other = { ...image, id: "another" };
    const selected = { line: true };
    expect(editableMathToolSelection([image, other], selected)).toMatchObject({ targetId: "line", fileId: "original" });
    expect(editableMathToolSelection([image, other], { line: true, another: true })).toBeNull();
    for (const change of [{ isDeleted: true }, { locked: true }, { crop: {} }, { fileId: null }, { type: "rectangle" }]) {
      expect(editableMathToolSelection([{ ...image, ...change }], selected)).toBeNull();
    }
    expect(editableMathToolSelection([image], {})).toBeNull();
  });

  it("preserves the centre and teacher's resize scale when the example changes shape", () => {
    expect(resizedMathToolBounds({ x: 10, y: 50, width: 200, height: 100 }, { naturalWidth: 400, naturalHeight: 200 }, { width: 300, height: 240 }))
      .toEqual({ x: 35, y: 40, width: 150, height: 120 });
  });
});
