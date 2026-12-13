import { DEFAULT_PROJECT_TITLE, type ClassroomProject } from "../types";

function hasLiveSceneElement(project: ClassroomProject): boolean {
  return Object.values(project.scenes).some((scene) => (
    scene.elements.some((element) => element.isDeleted !== true)
  ));
}

export const DEFAULT_BOARD_APPEARANCE = {
  viewBackgroundColor: "#ffffff",
  gridSize: 20,
  gridStep: 5,
} as const;

/**
 * These values affect the saved classroom surface even when it has no drawn
 * elements. Deliberately do not compare the complete Excalidraw app state:
 * scroll, zoom, selection, active tool, native Zen mode, and similar browser
 * state must not turn an untouched startup board into protected content.
 */
function hasContentBearingSceneAppearance(project: ClassroomProject): boolean {
  return Object.values(project.scenes).some((scene) => {
    const background = scene.appState.viewBackgroundColor;
    if (
      typeof background === "string"
      && background.toLowerCase() !== DEFAULT_BOARD_APPEARANCE.viewBackgroundColor
    ) return true;

    const gridSize = scene.appState.gridSize;
    if (typeof gridSize === "number" && gridSize !== DEFAULT_BOARD_APPEARANCE.gridSize) return true;

    const gridStep = scene.appState.gridStep;
    return typeof gridStep === "number" && gridStep !== DEFAULT_BOARD_APPEARANCE.gridStep;
  });
}

/**
 * Decide whether replacing the active board needs the explicit backup gate.
 * View-only state such as zoom is ignored, while any user-created structure,
 * content, title, PDF, slide, or project calendar event is protected.
 */
export function projectNeedsSwitchProtection(project: ClassroomProject): boolean {
  if (project.titleMode === "custom" || project.title !== DEFAULT_PROJECT_TITLE) return true;
  if (Object.keys(project.scenes).length > 1) return true;
  if (hasLiveSceneElement(project)) return true;
  if (hasContentBearingSceneAppearance(project)) return true;
  if (project.slideOrder.length > 0) return true;
  if ((project.pdfPageOrder?.length ?? 0) > 0) return true;
  if (Object.keys(project.pdfDocuments).length > 0) return true;
  if ((project.projectCalendar?.events.length ?? 0) > 0) return true;
  return false;
}
