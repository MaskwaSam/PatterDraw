import { functionPlotConfigurationFromMetadata } from "./function-plotter";
import { sanitizeClassroomMathToolMetadata, type MathToolAsset, type MathToolConfiguration } from "./types";

export interface MathToolEdit {
  targetId: string;
  fileId: string;
  initialConfiguration: MathToolConfiguration;
}

// Only single, configurable images can be updated. An individual fraction
// or tile is never a request to replace a kit the teacher has rearranged.
export function editableMathToolConfiguration(value: unknown): MathToolConfiguration | null {
  const metadata = sanitizeClassroomMathToolMetadata(value);
  if (!metadata) return null;
  switch (metadata.kind) {
    case "function-plot":
      return { kind: metadata.kind, ...functionPlotConfigurationFromMetadata(metadata) };
    case "cartesian-plane": {
      const { xMin, xMax, yMin, yMax, xLabel, yLabel, majorStep, minorDivisions, showGrid, showAxes, showNumbers, showQuadrantLabels } = metadata;
      return { kind: metadata.kind, xMin, xMax, yMin, yMax, xLabel, yLabel, majorStep, minorDivisions, showGrid, showAxes, showNumbers, showQuadrantLabels };
    }
    case "number-line": {
      const { minimum, maximum, majorStep, minorDivisions, labelFormat, arrowMode, axisLabel } = metadata;
      return { kind: metadata.kind, minimum, maximum, majorStep, minorDivisions, labelFormat, arrowMode, axisLabel };
    }
    case "unit-circle":
      return { kind: metadata.kind, labelMode: metadata.labelMode, showCoordinates: metadata.showCoordinates };
    case "grid":
      return { kind: metadata.kind, variant: metadata.variant };
    case "set-square":
      return { kind: metadata.kind, variant: metadata.variant };
    default:
      return null;
  }
}

interface ImageCandidate {
  id: string;
  type: string;
  isDeleted?: boolean;
  locked?: boolean;
  fileId?: string | null;
  crop?: unknown;
  customData?: Record<string, unknown>;
}

export function editableMathToolSelection(elements: readonly ImageCandidate[], selectedIds: Readonly<Record<string, boolean>>): MathToolEdit | null {
  const selected = elements.filter((element) => !element.isDeleted && selectedIds[element.id]);
  if (selected.length !== 1) return null;
  const [target] = selected;
  if (target.type !== "image" || target.locked || target.crop || !target.fileId) return null;
  const initialConfiguration = editableMathToolConfiguration(target.customData?.classroomMathTool);
  return initialConfiguration ? { targetId: target.id, fileId: target.fileId, initialConfiguration } : null;
}

export function resizedMathToolBounds(
  target: { x: number; y: number; width: number; height: number },
  previous: { naturalWidth: number; naturalHeight: number },
  asset: Pick<MathToolAsset, "width" | "height">,
) {
  const width = target.width * (asset.width / previous.naturalWidth);
  const height = target.height * (asset.height / previous.naturalHeight);
  return { x: target.x + (target.width - width) / 2, y: target.y + (target.height - height) / 2, width, height };
}
