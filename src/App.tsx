import { isWritableElement } from "@excalidraw/common";
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ClipboardEvent as ReactClipboardEvent, type DragEvent as ReactDragEvent, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from "react";
import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  DefaultSidebar,
  Excalidraw,
  getDataURL,
  getCommonBounds,
  getTextFromElements,
  newElementWith,
  sceneCoordsToViewportCoords,
  serializeAsJSON,
  Sidebar,
  viewportCoordsToSceneCoords,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type {
  AppState,
  BinaryFileData,
  BinaryFiles,
  DataURL,
  ExcalidrawImperativeAPI,
  ExcalidrawProps,
  LibraryItems,
} from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement, FileId } from "@excalidraw/excalidraw/element/types";
import type { LassoGeometrySnapshot } from "./lib/lasso/stable-element-adapter";
import { captureFreehandInput } from "./lib/freehand-input";
import { TopBar } from "./components/TopBar";
import { ClearBoardDialog } from "./components/ClearBoardDialog";
import { boardClearSummary, slideOrderForBoardClearUndo } from "./lib/board-clear";
import { useAutosaveStatus } from "./lib/autosave-status";
import { SlideRail } from "./components/SlideRail";
import { SlideRotationDialog } from "./components/SlideRotationDialog";
import { PDF_RAIL_DEFAULT_WIDTH, PdfPageRail } from "./components/PdfPageRail";
import { PdfLinkOverlay } from "./components/PdfLinkOverlay";
import {
  PdfInsertDialog,
  defaultPdfPageRange,
  type PdfInsertFileRowMetadata,
  type PdfInsertOperationProgress,
  type PdfInsertSubmission,
} from "./components/PdfInsertDialog";
import {
  ClearPdfAnnotationsDialog,
  type PdfAnnotationScopeSummaries,
} from "./components/ClearPdfAnnotationsDialog";
import { VisualPdfFallbackDialog } from "./components/VisualPdfFallbackDialog";
import { PdfCompatibilityImportDialog } from "./components/PdfCompatibilityImportDialog";
import { ProjectSwitchDialog } from "./components/ProjectSwitchDialog";
import {
  RecoveryHistoryDialog,
  type RecoveryHistoryStatus,
} from "./components/RecoveryHistoryDialog";
import {
  PresentationOverlay,
  type PresentationTool,
} from "./components/PresentationOverlay";
import { KeyboardShortcutsDialog } from "./components/KeyboardShortcutsDialog";
import { StrokeWidthExtensions } from "./components/StrokeWidthExtensions";
import { MathToolsMenuExtension } from "./components/MathToolsMenuExtension";
import { LibraryCapacityAdvice } from "./components/LibraryCapacityAdvice";
import { MathToolsDialog } from "./components/MathToolsDialog";
import type { CalculatorScreenDragSession } from "./components/calculator-screen-drag";
const CalculatorPanel = lazy(() => import("./components/CalculatorPanel"));
import {
  ClassroomTimeDialog,
  type ClassroomCalendarEventDraft,
  type ClassroomCalendarEventCreateResult,
} from "./components/ClassroomTimeDialog";
import {
  ClassroomTimeOverlay,
  type ClassroomTimeOverlayCommand,
  type ClassroomTimeOverlayTarget,
} from "./components/ClassroomTimeOverlay";
import { GeoGonDialog } from "./components/GeoGonDialog";
import { MathInteractionOverlay, type CapturedMathPoint } from "./components/MathInteractionOverlay";
import { ProbabilityRandomizer } from "./components/ProbabilityRandomizer";
import { SpinnerPointerOverlay, type SpinnerPointerAnimation } from "./components/SpinnerPointerOverlay";
import {
  CLASSROOM_LASSO_TOOL,
  LassoOverlay,
  lassoSelectionSnapshot,
  type LassoInitialSelection,
} from "./components/LassoOverlay";
import { BucketFillMenuExtension } from "./components/BucketFillMenuExtension";
import {
  BucketFillOverlay,
  CLASSROOM_BUCKET_FILL_TOOL,
} from "./components/BucketFillOverlay";
import { EquationDialog } from "./components/EquationDialog";
import { MermaidDialog } from "./components/MermaidDialog";
import { ProjectFindPanel } from "./components/ProjectFindPanel";
import { useModalDialog } from "./components/useModalDialog";
import { RecentProjectsDialog } from "./components/RecentProjectsDialog";
import { classBlockForProject, loadClassBlocks, type ClassBlock } from "./lib/class-blocks";
import {
  clearRecentProjectSwitch,
  deleteRecentProject,
  getRecentProjectSummary,
  listRecentProjects,
  loadRecentProject,
  readRecentProjectSwitch,
  recentProjectTitle,
  type RecentProjectSummary,
} from "./lib/recent-projects";
import { ScreenshotCaptureOverlay } from "./components/ScreenshotCaptureOverlay";
import { ObsCaptureGuide } from "./components/ObsCaptureGuide";
import { WorkspaceStatusControls } from "./components/WorkspaceStatusControls";
import {
  SCREENSHOT_DRAG_MIME,
  SCREENSHOT_SIDEBAR_TAB,
  ScreenshotLibrary,
} from "./components/ScreenshotLibrary";
import {
  ScreenshotIcon,
  SearchIcon,
  ShowBottomBarIcon,
  ShowPanelIcon,
  ShowTopBarIcon,
} from "./components/Icons";
import type {
  ClassroomProject,
  ClassroomSlide,
  LoadedClassroomProject,
  PdfDocumentId,
  SerializedScene,
  SlideFrameAspectRatio,
} from "./types";
import { createBlankProject } from "./types";
import {
  AutosaveConflictError,
  autosaveManifestHash,
  autosaveManifestsMatch,
  loadAutosave,
  observedAutosaveBase,
  saveAutosave,
  subscribeToAutosaveCommits,
  type UnreadableAutosaveTarget,
} from "./lib/persistence";
import {
  AUTOSAVE_BASE_INTERVAL_MS,
  getAutosaveCooldownMs,
  getAutosaveFollowupDelayMs,
  shouldDeferFreehandPersistence,
} from "./lib/autosave-policy";
import {
  loadLibraryItems,
  loadSafeLibraryFromBlob,
  sanitizeLibraryItems,
  saveLibraryItems,
} from "./lib/library-persistence";
// Save, Open and conflict recovery must work after the first disconnect,
// even on browsers without a service worker or a populated offline cache.
import { decodeProjectFile, encodePreparedProjectFile } from "./lib/project-file";
import type { AutosaveHistorySummary } from "./lib/autosave-history";
import type { PdfImportRecovery } from "./lib/pdf/import-compatibility";
import type { InspectedPdfFile } from "./lib/pdf/import-pdf";
import type { ProjectArchiveWorkerReadiness } from "./lib/project-archive-client";
import type { StorageReadiness } from "./lib/storage-readiness";
import { DEFAULT_BOARD_APPEARANCE, projectNeedsSwitchProtection } from "./lib/project-switch-safety";
import { createSceneNavigationProjectUpdate } from "./lib/scene-navigation";
import { bytesForBlob } from "./lib/blob-bytes";
import { downloadBlob, safeFileStem } from "./lib/download";
import { exportFullBoardPng } from "./lib/export-board";
import { createLocalId } from "./lib/id";
import { isEditableKeyboardTarget } from "./lib/keyboard-targets";
import {
  beginPngClipboardWrite,
  downsamplePngToByteLimit,
  exportScreenshotArea,
  pngBlobToDataUrl,
  viewportCaptureRectToSceneBounds,
  type ClipboardWriteResult,
  type ViewportCaptureRect,
} from "./lib/screenshots/capture";
import {
  addScreenshotToLibrary,
  loadScreenshotLibrary,
  saveScreenshotLibrary,
  type StoredScreenshot,
} from "./lib/screenshots/persistence";
import type { RenderedLatex } from "./lib/latex/render-latex";
import type { RenderedMermaid } from "./lib/mermaid/safe-mermaid";
import { canonicalizePdfBackground } from "./lib/pdf/background";
import { retireDarkPdfDisplayFile } from "./lib/pdf/dark-display-file";
import {
  createActivePdfPagePreviewKey,
  getActivePdfPagePreviewTarget,
  renderLightPdfPagePreview,
  shouldRenderLightPdfPageRefinement,
  type PdfPagePreviewQuality,
  type PdfPagePreviewTheme,
} from "./lib/pdf/active-page-preview";
import {
  fitPdfRasterDimensions,
  getPdfRasterDimensions,
  renderDarkPdfPreview,
} from "./lib/pdf/dark-preview";
import {
  getBrowserPdfRasterBudget,
  getBrowserPdfRasterDeviceTier,
  type PdfRasterDeviceTier,
} from "./lib/pdf/raster-limits";
import { getPdfStorageAdmissionRequirement } from "./lib/pdf/storage-admission";
import { projectForPdfReplacement, replaceProjectPdf } from "./lib/pdf/replacement";
import {
  darkPdfThumbnailRenderSceneIds,
  pruneDarkPdfThumbnails,
  retainedDarkPdfThumbnailSceneIds,
  storeDarkPdfThumbnail,
  type DarkPdfThumbnailCacheEntry,
} from "./lib/pdf/dark-thumbnail-cache";
import {
  movePdfPage,
  orderedPdfScenes,
  reconcilePdfPageOrder,
  shiftPdfPage,
  type PdfPageDropEdge,
} from "./lib/pdf/page-order";
import {
  assertProjectCanAcceptPdfPages,
  remainingProjectPdfPageCapacity,
} from "./lib/pdf/capacity";
import {
  clearPdfAnnotations,
  countPdfPageAnnotations,
  getPdfAnnotationScopeSummary,
  undoPdfAnnotationClear,
  type PdfAnnotationClearScope,
  type PdfAnnotationClearTransaction,
} from "./lib/pdf/annotations";
import { assertPdfAdditionPreservesAnnotationUndo } from "./lib/pdf/annotation-undo-reservation";
import {
  deletePdfPageReversibly,
  deletePdfPagesReversibly,
  duplicatePdfPage,
  pdfAdditionPreservesPageDeleteUndo,
  pdfAdditionPreservesPdfPageBatchDeleteUndo,
  undoPdfPageBatchDelete,
  undoPdfPageDelete,
  type PdfPageBatchDeleteTransaction,
  type PdfPageDeleteTransaction,
} from "./lib/pdf/page-actions";
import {
  retainedPdfActiveTool,
  type PdfActiveTool,
} from "./lib/pdf/active-tool";
import {
  centeredPdfViewport,
  normalizeSharedPdfZoom,
} from "./lib/pdf/shared-viewport";
import {
  getPdfPageDisplayGeometry,
  getPdfPageEffectiveRotation,
  getPdfPageViewRotation,
  rotatePdfSceneQuarterTurn,
  type PdfPageRotationDirection,
} from "./lib/pdf/page-rotation";
import type { PdfExportMode } from "./lib/pdf/export-pdf";
import type { PdfOperationProgress } from "./lib/pdf/operation-progress";
import {
  deleteSlideBoundary,
  detachElementsFromSlideFrames,
  focusSlide,
  moveSlide,
  reconcileSlides,
  removeSlide,
  syncSlideFrameNames,
} from "./lib/slides";
import { rotateSlideContent } from "./lib/slide-content-rotation";
import {
  DEFAULT_SLIDE_MORPH_DURATION_MS,
  normalizeSlideMorphDurationMs,
} from "./lib/slide-transition";
import {
  assertLoadedProjectRasterSafety,
  canonicalizePersistedWrapperTool,
  countProjectClassroomTimeWidgets,
  isPersistedWrapperTool,
  MAX_PROJECT_BYTES,
  sanitizeProject,
  sanitizeScene,
} from "./lib/safety";
import {
  addLocalProjectRasterUsage,
  generateSafeLocalImageFileId,
  inspectLocalProjectRasterUsage,
  inspectLocalImageDataUrl,
  inspectLocalImageBlob,
  measureLocalProjectRasterUsage,
  rasterizeLocalImageForInsertion,
  rasterizeLocalPngForInsertion,
  remainingLocalProjectRasterCapacity,
  stripExcalidrawSvgSceneMetadata,
} from "./lib/image-safety";
import { geoGonSvgFromClipboardText } from "./lib/geogon";
import {
  assertClipboardTextPayloadsWithinLimit,
  clipboardElementsContainBlockedContent,
  clipboardHtmlContainsBlockedContent,
  installSafeClipboardReadGuard,
  isBlockedEmbeddedElementType,
  isSafeLocalImageClipboardType,
  validateEmbeddedContentUrl,
} from "./lib/embedded-content-policy";
import {
  assertProjectCanAcceptAdditionalBytes,
  assertProjectFitsContentBudget,
  getProjectContentSize,
  getJsonUtf8ByteLength,
} from "./lib/project-budget";
import { MAX_PROJECT_ARCHIVE_BYTES } from "./lib/project-size-limits";
import {
  MAX_NATIVE_SCENE_BLOB_BYTES,
  assertImportBlobBytes,
  assertSceneStructure,
  parseBoundedImportJson,
} from "./lib/structural-limits";
import {
  DEFAULT_FEATURE_PREFERENCES,
  persistFeaturePreference,
  persistFeaturePreferences,
  readFeaturePreferences,
  subscribeToFeaturePreferences,
  type FeaturePreferenceKey,
  type FeaturePreferences,
} from "./lib/feature-preferences";
import {
  persistPdfPreference,
  readPdfPreferences,
  restoreDefaultPdfPreferences,
  subscribeToPdfPreferences,
  type PdfPreferenceKey,
} from "./lib/pdf/pdf-preferences";
import {
  DEFAULT_THEME_PREFERENCE,
  persistThemePreference,
  readThemePreference,
  resolvedTheme,
  subscribeToSystemTheme,
  subscribeToThemePreference,
  systemPrefersDark,
  type ThemePreference,
} from "./lib/theme-preference";
import type { ProjectSearchResult } from "./lib/project-search";
import {
  activateSlideFrameTool,
  addBlankSlideFrame,
  addSlideFrameAtBounds,
  frameBoundsFromDrag,
  freeformFrameBoundsFromDrag,
  slideFrameAspectRatioValue,
  type SlideFrameBounds,
  type SlideFramePoint,
} from "./lib/slide-frame-tool";
import {
  sanitizeClassroomMathToolMetadata,
  type GeneratedMathToolInsertion,
} from "./lib/math-tools/types";
import { editableMathToolSelection, resizedMathToolBounds, type MathToolEdit } from "./lib/math-tools/editing";
import type { MathToolCommit, MathToolViewport } from "./components/MathToolPreview";
import type { MathInteractionKind } from "./lib/math-tools/catalogue";
import {
  createAngleMeasurement,
  createCompassConstruction,
  transformElementGeometry,
  transformationMetadata,
  type AngleMeasurementOptions,
  type CompassOptions,
  type TransformationOptions,
} from "./lib/math-tools/interactive";
import {
  randomizeProbabilityPiece,
  spinnerPointerAngle,
  spinnerPointerAnimationEndAngle,
  summarizeSelectedProbabilityPieces,
  type ProbabilitySelectionSummary,
} from "./lib/math-tools/probability-randomizer";
import {
  DEFAULT_CLASSROOM_TIME_PREFERENCES,
  CLASSROOM_ALARM_REGISTRY_STORAGE_KEY,
  acknowledgeBlockedClassroomAlarmJobs,
  activateClassroomAlarmTransaction,
  activeClassroomTimeAlarmDescriptors,
  advanceExpiredClassroomTimeWidget,
  applyClassroomAlarmCancellationAuthority,
  applyClassroomTimeControl,
  cancelExpectedClassroomAlarmGenerationsWithReceipt,
  classroomAlarmBrowserStorageAvailability,
  classroomAlarmTransactionReceiptHasPendingAuthority,
  classroomTimePreferencePatchForMetadata,
  classroomTimeRenderContext,
  claimAndMarkDueClassroomAlarmJobs,
  createClassroomAlarmJob,
  createClassroomCalendarStoreV1,
  createClassroomTimeMetadataFromPreferences,
  createProjectCalendarTransferCache,
  hasClassroomAlarmDeliveredGeneration,
  importProjectCalendarTransferCache,
  isClassroomAlarmJobCancelled,
  listStagedClassroomAlarmTransactions,
  matchStagedClassroomAlarmTransaction,
  mutateDeviceClassroomCalendar,
  nextClassroomAlarmGenerationStartMs,
  playClassroomAlarmTone,
  prepareClassroomAlarmAudio,
  projectTrackedStagedClassroomAlarmTransactionsAsPending,
  pruneClassroomAlarmCancellationTombstones,
  pruneClassroomAlarmDeliveryTombstones,
  persistClassroomTimePreferencePatch,
  readClassroomAlarmRegistry,
  tryReadClassroomAlarmRegistry,
  readClassroomTimePreferences,
  readDeviceClassroomCalendar,
  recoverClassroomAlarmJob,
  replayBlockedClassroomAlarmJobs,
  rollbackClassroomAlarmTransaction,
  selectedClassroomTimeWidget,
  subscribeToClassroomTimePreferences,
  subscribeToDeviceClassroomCalendar,
  stageCancelledClassroomAlarmReceipt,
  stageRecoveredClassroomAlarmJobs,
  stageSchedulerClassroomAlarmJobs,
  extendPendingClassroomAlarm,
  stageTrustedClassroomAlarmJobs,
  testClassroomAlarmTone,
  upsertClassroomCalendarEvent,
  type ClassroomAlarmJobV1,
  type ClassroomAlarmIdentity,
  type ClassroomAlarmCompletedGenerationExpectation,
  type ClassroomAlarmCancellationReceiptV1,
  type ClassroomAlarmStorage,
  type ClassroomAlarmTone,
  type ClassroomAlarmTransactionReceiptV1,
  type ClassroomAlarmRegistryStateV1,
  type ClassroomAlarmRegistryV1,
  type ClassroomCalendarEventV1,
  type ClassroomDeviceCalendarStoreV1,
  type ClassroomProjectCalendarStoreV1,
  type ClassroomTimePreferencesV1,
  type ClassroomTimeAlarmDescriptor,
  type ClassroomTimeWidgetKind,
  type ClassroomTimeWidgetMetadataV1,
  type SelectedClassroomTimeWidget,
} from "./lib/classroom-time";
import {
  MAX_CLASSROOM_TIME_WIDGETS,
  canonicalizeClassroomTimeWidgetsForClipboard,
  canonicalizeClassroomTimeWidgetsForPersistence,
  classroomTimeWidgetAnchorCustomData,
  classroomTimeWidgetMetadata,
  classroomTimeWidgetOwnerId,
  classroomTimeWidgetRole,
  createClassroomTimeWidgetScene,
  forkDuplicatedClassroomTimeWidgets,
  forkClassroomTimeWidgets,
  materializeClassroomTimeWidgetsForExport,
  reconcileClassroomTimeWidgets,
  tickClassroomTimeWidgets,
  ungroupClassroomTimeWidget,
  type ClassroomTimeRenderContext,
} from "./lib/classroom-time/scene";
import {
  browserUnsavedAlarmGenerationStorage,
  createUnsavedAlarmGenerationMarker,
  ensureUnsavedAlarmGenerationTabLock,
  projectUnsavedAlarmGenerationMetadata,
  readUnsavedAlarmGenerationMarkers,
  recordUnsavedAlarmGenerationMarker,
  recoverUnsavedAlarmGenerationsAtStartup,
  unsavedAlarmGenerationMarkersAfterCommit,
  writeUnsavedAlarmGenerationMarkers,
  type UnsavedAlarmGenerationJob,
} from "./lib/classroom-time/unsaved-generation";
import { createUnitCircleMathJaxAsset } from "./lib/math-tools/unit-circle-latex";
import {
  activatePresentationInk,
  DEFAULT_PRESENTATION_INK_COLOUR,
  DEFAULT_PRESENTATION_INK_WIDTH,
  promoteNewPresentationInk,
  type PresentationInkColour,
  type PresentationInkWidth,
} from "./lib/presentation-ink";
import {
  boardSceneId,
  projectForBoardStartup,
  workspaceModeClassName,
  type WorkspaceMode,
} from "./lib/workspace-mode";
import "./styles.css";

type AutosaveRecoveryKind = "conflict" | "unreadable";
type PresentationState = {
  kind: "pdf" | "slides";
  index: number;
  tool: PresentationTool;
  inkColour: PresentationInkColour;
  inkWidth: PresentationInkWidth;
};
export type PresentationClassroomTimeSelection = SelectedClassroomTimeWidget & {
  projectId: string;
  sceneId: string;
};

export function classroomAlarmStartWarning(
  preparationStatus: "blocked" | "ready" | "unavailable",
  muted: boolean,
  masterVolume: number,
): string | null {
  if (muted) {
    return "Countdown started, but classroom alarms are muted on this device. Unmute alarms before time is up.";
  }
  if (!Number.isFinite(masterVolume) || masterVolume <= 0) {
    return "Countdown started, but alarm volume is 0%. Raise the alarm volume before time is up.";
  }
  if (preparationStatus === "blocked") {
    return "Countdown started, but your browser blocked alarm sound. Test the alarm before relying on it.";
  }
  if (preparationStatus === "unavailable") {
    return "Countdown started, but alarm sound is unavailable in this browser.";
  }
  return null;
}
type EquationEditorState = { targetId: string | null; initialSource: string };
type MermaidEditorState = {
  projectId: string;
  sceneId: string;
  targetDiagramId: string | null;
  initialSource: string;
};
type MathInteractionState = {
  kind: MathInteractionKind;
  points: CapturedMathPoint[];
  compassOptions: CompassOptions;
  angleOptions: AngleMeasurementOptions;
  transformationOptions: TransformationOptions;
  sourceElementIds: string[];
};
type SlideFrameAction =
  | { kind: "add"; frameId: string; title: string }
  | { kind: "draw" };
type PendingSlideFrameAction = {
  action: SlideFrameAction;
  sceneId: string;
};
type PendingSlideRotationAction = {
  degrees: number;
  frameId: string;
  sceneId: string;
  slideId: string;
  title: string;
};
type SlideFrameGesture = {
  current: SlideFramePoint;
  origin: SlideFramePoint;
  pointerId: number;
};
type PendingPresentationTransition = { frameId: string; animate: boolean; durationMs: number };
type PendingProjectSearchTarget = Pick<ProjectSearchResult, "elementId" | "sceneId">;
type PendingVisualPdfFallback = {
  project: ClassroomProject;
  pdfBytes: Record<PdfDocumentId, Uint8Array>;
  deviceCalendarSnapshot: ClassroomDeviceCalendarStoreV1;
  mode: PdfExportMode;
  capturedAt: number;
  boardTheme: "light" | "dark";
};
type PendingProjectSwitch = {
  keepOutgoingInRecents?: boolean;
  file: File;
  processing: boolean;
};
type PdfCompatibilityAttempt = {
  originalFailure: unknown;
  originalFile: File;
  rejectedOriginalInspection: Readonly<Pick<InspectedPdfFile, "pageCount" | "sha256">>;
};
type PendingPdfCompatibilityImport = {
  failure: unknown;
  file: File;
  processing: boolean;
  rejectedOriginalInspection?: Readonly<Pick<InspectedPdfFile, "pageCount" | "sha256">>;
  recovery: PdfImportRecovery;
} & (
  | { context: "direct" }
  | {
    context: "batch";
    sourceInstanceId: string;
    submission: PdfInsertSubmission;
  }
);
export type ClassroomTimeLibraryTransferIntent = {
  baselineItemIds: ReadonlySet<string>;
  cacheByAnchorId: ReadonlyMap<string, {
    ownerId: string;
    kind: "calendar" | "dashboard";
    transferCache: NonNullable<
      Extract<ClassroomTimeWidgetMetadataV1, { kind: "calendar" | "dashboard" }>["calendar"]["transferCache"]
    >;
  }>;
  expiresAt: number;
};
type ClassroomTimeSchedulerSceneIndex = {
  sceneId: string;
  ownerIds: readonly string[];
  nextTransitionAtMs: number | null;
};
export type ClassroomTimeSchedulerIndex = {
  projectId: string | null;
  widgetCount: number;
  scenes: ReadonlyMap<string, ClassroomTimeSchedulerSceneIndex>;
};
type ClassroomTimeDialogState = {
  mode: "insert" | "update";
  metadata: ClassroomTimeWidgetMetadataV1;
  anchorId?: string;
};
type PendingMinuteAdjustments = {
  anchorId: string;
  target: ClassroomTimeOverlayTarget;
  queued: number;
  fence: ClassroomTimeSchedulerPublicationFence | null;
};
export type ClassroomTimeAlarmNotice = {
  jobs: readonly ClassroomAlarmJobV1[];
  jobIds: readonly string[];
  message: string;
  blocked: boolean;
  deliveryPending: boolean;
};
export type ClassroomTimeTickFence = {
  sceneId: string;
  elementFingerprint: string;
  fileFingerprint: string;
  /**
   * Ordinary clock/timer redraws are display-only. Excalidraw may normalize
   * revision bookkeeping while applying updateScene(), so retain the exact
   * expected content and accept revision-only drift without weakening the
   * user-edit fence.
   */
  expectedDisplayContentFingerprint?: string;
};
type UndoPageRecords = Pick<PdfAnnotationClearTransaction["pages"][number], "sceneId" | "retainedElements">;
export type PendingScenePersistence = {
  sceneId: string;
  elements: readonly ExcalidrawElement[];
  appState: AppState;
  files: BinaryFiles;
  preserveDeleted?: boolean;
  undoPage?: UndoPageRecords;
};

/**
 * Keep normal debounced scene work ahead of a hydration-window buffer across
 * scene boundaries. For the same scene, the buffered snapshot is newer than
 * the earlier debounced snapshot and therefore replaces it. A buffer for
 * another scene is retained so the caller can commit the pending scene first
 * and then replay the buffered snapshot in order.
 */
export function preservePendingScenePersistence(
  pending: PendingScenePersistence | null,
  buffered: PendingScenePersistence | null,
): { pending: PendingScenePersistence | null; buffered: PendingScenePersistence | null } {
  if (!buffered) return { pending, buffered: null };
  if (!pending) return { pending: buffered, buffered: null };
  if (pending.sceneId === buffered.sceneId) return { pending: buffered, buffered: null };
  return { pending, buffered };
}

export function preserveDeletedForPendingPdfUndo(
  pending: PendingScenePersistence | null,
  pages: readonly UndoPageRecords[] | undefined,
): PendingScenePersistence | null {
  if (!pending) return null;
  const undoPage = pages?.find((page) => page.sceneId === pending.sceneId);
  if (undoPage === pending.undoPage) return pending;
  return { ...pending, undoPage };
}

export type SceneHydrationSnapshot = {
  appState: Record<string, unknown>;
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
  sceneId: string;
};
type SceneHydrationBaseline = {
  generation: number;
  snapshot: SceneHydrationSnapshot;
};
type ParkedWorkspace = { projectId: string; blankId: string };
type FileOpenOperation = {
  generation: number;
  signal: AbortSignal;
};
type PendingPdfInsertFile = PdfInsertFileRowMetadata & {
  compatibilityAttempted?: boolean;
  compatibilityOriginal?: {
    failure: unknown;
    file: File;
    rejectedOriginalInspection: Readonly<Pick<InspectedPdfFile, "pageCount" | "sha256">>;
  };
  file: File;
  sha256: string;
};
type PendingPdfInsert = {
  files: PendingPdfInsertFile[];
  projectId: string;
  selectedPageId: string;
  hydrationGeneration: number;
};
type PendingPdfAnnotationClear = {
  projectId: string;
  sceneId: string;
  summaries: PdfAnnotationScopeSummaries;
  sourceName?: string;
};
type PendingPdfUndo =
  | {
      kind: "clear-annotations";
      token: number;
      transaction: PdfAnnotationClearTransaction;
      cancelledAlarmIdentities: readonly ClassroomAlarmIdentity[];
      cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null;
    }
  | {
      kind: "delete-page";
      token: number;
      transaction: PdfPageDeleteTransaction;
      cancelledAlarmIdentities: readonly ClassroomAlarmIdentity[];
      cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null;
    }
  | {
      kind: "delete-pages";
      token: number;
      transaction: PdfPageBatchDeleteTransaction;
      cancelledAlarmIdentities: readonly ClassroomAlarmIdentity[];
      cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null;
    };
type PdfUndoToast =
  | {
      kind: "clear-annotations";
      token: number;
      annotationCount: number;
      affectedPageCount: number;
      expiresAt: number;
    }
  | {
      kind: "delete-page";
      token: number;
      deletedPageNumber: number;
      expiresAt: number;
    }
  | {
      kind: "delete-pages";
      token: number;
      deletedPageNumbers: readonly number[];
      expiresAt: number;
    };

function pendingPdfAnnotationClearTransaction(
  pending: PendingPdfUndo | null,
): PdfAnnotationClearTransaction | undefined {
  return pending?.kind === "clear-annotations" ? pending.transaction : undefined;
}

const PDF_UNDO_RESERVATION_ERROR =
  "This PDF action cannot be completed while Undo is available because it would leave too little room to restore the previous content. Use Undo now or wait a few seconds, then try again.";

export function assertPdfAdditionPreservesPendingUndo(
  project: ClassroomProject,
  pdfData: Record<PdfDocumentId, Uint8Array>,
  pending: PendingPdfUndo | null,
  now = Date.now(),
): void {
  if (!pending || now >= pending.transaction.expiresAt) return;
  if (pending.kind === "clear-annotations") {
    assertPdfAdditionPreservesAnnotationUndo(
      project,
      pdfData,
      pending.transaction,
      { now },
    );
    return;
  }
  try {
    const preservesUndo = pending.kind === "delete-pages"
      ? pdfAdditionPreservesPdfPageBatchDeleteUndo(
        project,
        pdfData,
        pending.transaction,
        { now },
      )
      : pdfAdditionPreservesPageDeleteUndo(
        project,
        pdfData,
        pending.transaction,
        { now },
      );
    if (!preservesUndo) throw new Error(PDF_UNDO_RESERVATION_ERROR);
  } catch {
    throw new Error(PDF_UNDO_RESERVATION_ERROR);
  }
}

function projectAfterPdfUndo(
  project: ClassroomProject,
  pdfBytes: Record<PdfDocumentId, Uint8Array>,
  pending: PendingPdfUndo,
  now: number,
): LoadedClassroomProject {
  const options = { now, updatedAt: project.updatedAt };
  if (pending.kind === "clear-annotations") {
    return { project: undoPdfAnnotationClear(project, pending.transaction, options).project, pdfBytes };
  }
  return pending.kind === "delete-pages"
    ? undoPdfPageBatchDelete(project, pdfBytes, pending.transaction, options)
    : undoPdfPageDelete(project, pdfBytes, pending.transaction, options);
}

const NATIVE_IMAGE_NOT_ADDED = "This image was not added.";
const IMAGE_CAPACITY_MESSAGE =
  "This image change would make the project too large to save. Your existing work is unchanged. Remove an image or a PDF page, or start a separate project.";

function assertImageEditFits(
  project: ClassroomProject,
  pdfBytes: Record<PdfDocumentId, Uint8Array>,
  pending: PendingPdfUndo | null,
  now = Date.now(),
): void {
  const rasterBudget = getBrowserPdfRasterBudget();
  try {
    measureLocalProjectRasterUsage(project, rasterBudget);
    assertProjectFitsContentBudget(project, pdfBytes);
  } catch (error) {
    if (error instanceof Error && /too large|unsupported dimensions/.test(error.message)) {
      throw new Error(IMAGE_CAPACITY_MESSAGE);
    }
    throw error;
  }
  if (!pending || now >= pending.transaction.expiresAt) return;
  try {
    const restored = projectAfterPdfUndo(project, pdfBytes, pending, now);
    measureLocalProjectRasterUsage(restored.project, rasterBudget);
    assertProjectFitsContentBudget(restored.project, restored.pdfBytes);
  } catch {
    throw new Error(PDF_UNDO_RESERVATION_ERROR);
  }
}

async function assertPdfAdditionPreservesPendingUndoRaster(
  project: ClassroomProject,
  pdfData: Record<PdfDocumentId, Uint8Array>,
  pending: PendingPdfUndo | null,
  now = Date.now(),
  signal?: AbortSignal,
): Promise<void> {
  if (!pending || now >= pending.transaction.expiresAt) return;
  try {
    const restored = projectAfterPdfUndo(project, pdfData, pending, now);
    await inspectLocalProjectRasterUsage(restored.project, {
      rasterBudget: getBrowserPdfRasterBudget(),
      signal,
    });
  } catch {
    throw new Error(PDF_UNDO_RESERVATION_ERROR);
  }
}

function pdfAnnotationScopeSummaries(
  project: ClassroomProject,
  sceneId: string,
): PdfAnnotationScopeSummaries {
  return {
    page: getPdfAnnotationScopeSummary(project, sceneId, "page"),
    "source-document": getPdfAnnotationScopeSummary(project, sceneId, "source-document"),
    "all-pdf-pages": getPdfAnnotationScopeSummary(project, sceneId, "all-pdf-pages"),
  };
}

export function pdfAnnotationSummaryMatches(
  displayed: PdfAnnotationScopeSummaries[PdfAnnotationClearScope],
  fresh: PdfAnnotationScopeSummaries[PdfAnnotationClearScope],
): boolean {
  return displayed.annotationCount === fresh.annotationCount
    && displayed.affectedPageCount === fresh.affectedPageCount
    && displayed.sourceIdentity === fresh.sourceIdentity
    && displayed.affectedPageIds.length === fresh.affectedPageIds.length
    && displayed.affectedPageIds.every((sceneId, index) => sceneId === fresh.affectedPageIds[index]);
}

export function pdfAnnotationUndoFitsContentBudget(
  project: ClassroomProject,
  pdfData: Record<PdfDocumentId, Uint8Array>,
  maxBytes = MAX_PROJECT_BYTES,
): boolean {
  if (!Number.isSafeInteger(maxBytes) || maxBytes <= 0) {
    throw new Error("The project size limit is invalid.");
  }
  return getProjectContentSize(project, pdfData).totalBytes <= maxBytes;
}
export type SceneOperationFence = {
  projectId: string;
  sceneId: string;
  hydrationGeneration: number;
};
type SceneOperation = SceneOperationFence & {
  controller: AbortController;
  signal: AbortSignal;
};

/**
 * Async work that started against a canvas scene may only mutate that same
 * scene after its awaited work resolves. Keep this pure so lifecycle tests
 * can exercise the boundary without mounting the full Excalidraw wrapper.
 */
export function sceneOperationIsCurrent(
  operation: SceneOperationFence,
  current: SceneOperationFence & { cancelled?: boolean },
): boolean {
  return current.cancelled !== true
    && operation.projectId === current.projectId
    && operation.sceneId === current.sceneId
    && operation.hydrationGeneration === current.hydrationGeneration;
}

export function darkPdfDisplaySceneIsCurrent(
  sceneId: string,
  activeSceneId: string | null,
  hydratedSceneId: string | null,
  switchingScene: boolean,
): boolean {
  return !switchingScene
    && sceneId === activeSceneId
    && sceneId === hydratedSceneId;
}

/**
 * Browsers without matchMedia (and test/embedded hosts that expose a broken
 * implementation) should keep the normal animation path instead of leaving
 * presentation mode half-entered.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches === true;
  } catch {
    return false;
  }
}

export function presentationInkStrokeIsCurrent(
  stroke: { sceneId: string; generation: number },
  current: {
    sceneId: string | null;
    generation: number;
    tool: PresentationTool | null;
  },
): boolean {
  return current.tool === "freedraw"
    && current.sceneId === stroke.sceneId
    && current.generation === stroke.generation;
}

export function presentationInkPointerDownIsCurrent(
  sceneId: string | null,
  hydratedSceneId: string | null,
  switching: boolean,
): boolean {
  return !switching
    && Boolean(sceneId)
    && hydratedSceneId === sceneId;
}

/**
 * Keep the classroom-time widget chosen before presentation as presentation
 * state, rather than as an Excalidraw selection. Scene hydration necessarily
 * clears the editor selection; a matching live selection may refresh the
 * remembered metadata, but a missing or different selection must not replace
 * the presentation target.
 */
export function updateRememberedPresentationClassroomTimeSelection(
  remembered: PresentationClassroomTimeSelection | null,
  liveSelection: SelectedClassroomTimeWidget | null,
  liveContext: {
    projectId: string | null;
    sceneId: string | null;
  },
): PresentationClassroomTimeSelection | null {
  if (
    !remembered
    || !liveSelection
    || liveContext.projectId !== remembered.projectId
    || liveContext.sceneId !== remembered.sceneId
    || liveSelection.anchorId !== remembered.anchorId
    || liveSelection.ownerId !== remembered.ownerId
  ) return remembered;
  return {
    ...liveSelection,
    projectId: remembered.projectId,
    sceneId: remembered.sceneId,
  };
}

export function classroomTimeActiveTargetAfterSelection(
  current: ClassroomTimeOverlayTarget,
  liveSelection: SelectedClassroomTimeWidget | null,
  presentationActive: boolean,
): ClassroomTimeOverlayTarget {
  if (presentationActive) return current;
  if (liveSelection?.metadata.kind === "pomodoro") return "pomodoro";
  if (liveSelection?.metadata.kind === "timer") return "timer";
  return current;
}

/**
 * Presentation controls may use a remembered selection only after the live
 * editor has finished hydrating the active scene and confirms the exact
 * widget anchor and owner. This prevents a stale control from mutating a
 * different widget while rapidly moving between slides in separate scenes.
 */
export function presentationClassroomTimeSelectionForLiveScene(
  remembered: PresentationClassroomTimeSelection | null,
  liveElements: readonly ExcalidrawElement[],
  sceneState: {
    activeSceneId: string | null;
    hydratedSceneId: string | null;
    projectId: string | null;
    switching: boolean;
  },
): PresentationClassroomTimeSelection | null {
  if (
    !remembered
    || sceneState.switching
    || !sceneState.activeSceneId
    || sceneState.projectId !== remembered.projectId
    || sceneState.activeSceneId !== remembered.sceneId
    || sceneState.activeSceneId !== sceneState.hydratedSceneId
  ) return null;
  const anchor = liveElements.find((element) => (
    !element.isDeleted && element.id === remembered.anchorId
  ));
  const metadata = anchor ? classroomTimeWidgetMetadata(anchor) : null;
  if (!metadata || metadata.ownerId !== remembered.ownerId) return null;
  return {
    anchorId: remembered.anchorId,
    elementIds: liveElements.flatMap((element) => (
      !element.isDeleted && classroomTimeWidgetOwnerId(element) === remembered.ownerId
        ? [element.id]
        : []
    )),
    metadata,
    ownerId: remembered.ownerId,
    projectId: remembered.projectId,
    sceneId: remembered.sceneId,
  };
}

/**
 * Excalidraw's native eraser reports only the final deletion set: when a
 * gesture touches a frame boundary, it does not distinguish children erased
 * by the frame cascade from children hit directly by that same gesture.
 * Conservatively reject all newly deleted members of that protected frame as
 * one atomic gesture. Previously deleted children stay deleted, erasures
 * outside the frame remain valid, and a separate child-only gesture remains
 * erasable while the slide frame itself stays intact.
 */
export function protectPresentationSlideFrameElements(
  elements: readonly ExcalidrawElement[],
  protectedFrameIds: ReadonlySet<string>,
  previousElements: readonly ExcalidrawElement[] = [],
): readonly ExcalidrawElement[] {
  const previousById = new Map(previousElements.map((element) => [element.id, element]));
  const erasedProtectedFrameIds = new Set(elements.flatMap((element) => (
    element.type === "frame"
    && element.isDeleted
    && protectedFrameIds.has(element.id)
    && previousById.get(element.id)?.isDeleted !== true
      ? [element.id]
      : []
  )));
  if (!erasedProtectedFrameIds.size) return elements;
  return elements.map((element) => (
    element.isDeleted
    && previousById.get(element.id)?.isDeleted !== true
    && (
      erasedProtectedFrameIds.has(element.id)
      || (element.frameId !== null && erasedProtectedFrameIds.has(element.frameId))
    )
      ? newElementWith(element, { isDeleted: false })
      : element
  ));
}

export function startupLoadGenerationIsCurrent(
  startupGeneration: number,
  currentGeneration: number,
  cancelled: boolean,
): boolean {
  return !cancelled && startupGeneration === currentGeneration;
}

/**
 * Read a classroom project only after its cheap Blob-size boundary has passed.
 * Keep this guard adjacent to arrayBuffer(): future call-site refactors must
 * not move the potentially very large allocation ahead of the import limit.
 */
export async function readBoundedProjectFileBytes(file: Blob): Promise<Uint8Array> {
  assertImportBlobBytes(file, MAX_PROJECT_ARCHIVE_BYTES, "Project file");
  return new Uint8Array(await file.arrayBuffer());
}
type ProjectFindShortcutBridge = {
  enabled: boolean;
  open: (() => void) | null;
};
const PROJECT_FIND_SHORTCUT_BRIDGE_KEY = "__patterdrawProjectFindShortcutBridgeV1";

function hasVisibleModalSurface(): boolean {
  if (typeof document === "undefined") return false;
  return Array.from(document.querySelectorAll<HTMLElement>(
    [
      '.modal-backdrop [role="dialog"]',
      '.settings-popover[role="dialog"]',
      '.slide-settings-popover[role="dialog"]',
      '.math-interaction-panel[role="dialog"]',
      '.classroom-time-dialog[role="dialog"]',
      '.classroom-time-overlay-menu[role="menu"]',
      '.topbar-menu-popover[role="menu"]',
      '.slide-thumbnail-menu[role="menu"]',
      '.editor-host .excalidraw .dropdown-menu',
      '.editor-host .excalidraw .context-menu',
      '.screenshot-capture-overlay',
      '.slide-frame-draw-overlay',
      '.lasso-overlay',
      '.busy-overlay',
      '.Modal',
    ].join(", "),
  )).some((dialog) => (
    !dialog.hidden
    && dialog.getClientRects().length > 0
  ));
}

function installProjectFindShortcutBridge(): ProjectFindShortcutBridge | null {
  if (typeof window === "undefined") return null;
  const browserWindow = window as Window & {
    [PROJECT_FIND_SHORTCUT_BRIDGE_KEY]?: ProjectFindShortcutBridge;
  };
  const existing = browserWindow[PROJECT_FIND_SHORTCUT_BRIDGE_KEY];
  if (existing) return existing;
  const bridge: ProjectFindShortcutBridge = { enabled: false, open: null };
  browserWindow[PROJECT_FIND_SHORTCUT_BRIDGE_KEY] = bridge;
  // Register before Excalidraw mounts. Its native scene-search shortcut stops
  // later listeners on the same window, while PatterDraw owns Ctrl/Cmd+F once
  // mounted: it opens project-wide Find when enabled and suppresses the native
  // search when the user has turned the feature off.
  window.addEventListener("keydown", (event) => {
    if (
      !bridge.open
      || event.altKey
      || event.shiftKey
      || (!event.ctrlKey && !event.metaKey)
      || event.key.toLowerCase() !== "f"
    ) return;
    if (isEditableKeyboardTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    // PatterDraw owns this shortcut across the editor. While a modal is open,
    // consume it without opening either project search or Excalidraw's
    // canvas search behind the modal.
    if (hasVisibleModalSurface()) return;
    if (bridge.enabled) bridge.open();
  }, true);
  return bridge;
}

const projectFindShortcutBridge = installProjectFindShortcutBridge();

type ShortcutHelpBridge = {
  open: (() => void) | null;
};
const SHORTCUT_HELP_BRIDGE_KEY = "__patterdrawShortcutHelpBridgeV1";

function installShortcutHelpBridge(): ShortcutHelpBridge | null {
  if (typeof window === "undefined") return null;
  const browserWindow = window as Window & {
    [SHORTCUT_HELP_BRIDGE_KEY]?: ShortcutHelpBridge;
  };
  const existing = browserWindow[SHORTCUT_HELP_BRIDGE_KEY];
  if (existing) return existing;
  const bridge: ShortcutHelpBridge = { open: null };
  browserWindow[SHORTCUT_HELP_BRIDGE_KEY] = bridge;
  // Own the question-mark shortcut before Excalidraw mounts so PatterDraw's
  // complete wrapper and editor shortcut guide replaces the narrower native
  // drawing-only help dialog.
  window.addEventListener("keydown", (event) => {
    const isQuestionMark = event.key === "?"
      || (event.code === "Slash" && event.shiftKey);
    if (
      !bridge.open
      || event.repeat
      || event.altKey
      || event.ctrlKey
      || event.metaKey
      || !isQuestionMark
    ) return;
    if (isEditableKeyboardTarget(event.target)) return;
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    if (hasVisibleModalSurface()) return;
    bridge.open();
  }, true);
  return bridge;
}

const shortcutHelpBridge = installShortcutHelpBridge();

/**
 * Excalidraw's public-library URL importer is an optional consumer hook, not
 * part of the component's normal local-library path. Strip its URL token at
 * the wrapper boundary so a future/default hook cannot turn a classroom URL
 * into a network fetch. Local personal-library state still arrives through
 * initialData and local .excalidrawlib imports.
 */
function stripPublicLibraryImportToken(): void {
  if (typeof window === "undefined") return;
  const current = new URL(window.location.href);
  let changed = false;
  const hash = new URLSearchParams(current.hash.slice(1));
  if (hash.has("addLibrary")) {
    hash.delete("addLibrary");
    hash.delete("token");
    changed = true;
  }
  const search = new URLSearchParams(current.search);
  if (search.has("addLibrary")) {
    search.delete("addLibrary");
    search.delete("token");
    changed = true;
  }
  if (!changed) return;
  current.search = search.toString();
  current.hash = hash.toString();
  window.history.replaceState(window.history.state, document.title, `${current.pathname}${current.search}${current.hash}`);
}

if (typeof window !== "undefined") {
  stripPublicLibraryImportToken();
  window.addEventListener("hashchange", stripPublicLibraryImportToken, true);
}

const CLASSROOM_UI_OPTIONS: ExcalidrawProps["UIOptions"] = {
  canvasActions: {
    changeViewBackgroundColor: false,
    clearCanvas: false,
    export: false,
    loadScene: false,
    saveToActiveFile: false,
    saveAsImage: true,
    toggleTheme: false,
  },
  tools: { image: true },
};
const SPINNER_ANIMATION_DURATION_MS = 1_100;
const UNIT_CIRCLE_BUSY_MESSAGE = "Rendering unit-circle notation…";
const SCENE_PERSISTENCE_DELAY_MS = 150;
const MAX_DARK_PDF_THUMBNAILS = 48;
// Pinned Excalidraw's native image insertion boundary. Its JSON clipboard
// route bypasses generateIdForFile and resizeImageFile, so enforce the same
// limit before allowing those files into the live scene.
const MAX_EXCALIDRAW_CLIPBOARD_IMAGE_EDGE = 1_440;
const MAX_EXCALIDRAW_CLIPBOARD_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_EXCALIDRAW_CLIPBOARD_IMAGE_FILES = 32;
const PERSONAL_LIBRARY_SIDEBAR_TAB = "library";
const PROJECT_FIND_SIDEBAR_TAB = "project-find";
const EXCALIDRAW_LIBRARY_MIME = "application/vnd.excalidrawlib+json";
type LibrarySidebarTab = typeof PERSONAL_LIBRARY_SIDEBAR_TAB | typeof SCREENSHOT_SIDEBAR_TAB;
type ScreenshotItemsUpdate =
  | readonly StoredScreenshot[]
  | ((current: readonly StoredScreenshot[]) => readonly StoredScreenshot[]);

// A non-null node prevents Excalidraw's embeddable renderer from falling back
// to its native frame. Native iframe elements are separately kept out of the
// live scene by the default-off embedded-content policy.
const renderDisabledEmbeddable: NonNullable<ExcalidrawProps["renderEmbeddable"]> = () => (
  <span aria-hidden="true" />
);

type LocalDropImageMime = "image/png" | "image/jpeg" | "image/gif" | "image/webp" | "image/svg+xml";

const LOCAL_DROP_IMAGE_EXTENSIONS: Record<string, LocalDropImageMime> = {
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
};

function localDropImageMimeFromType(value: string): LocalDropImageMime | null {
  const normalized = value.split(";", 1)[0].trim().toLowerCase();
  if (normalized === "image/jpg") return "image/jpeg";
  if (
    normalized === "image/png"
    || normalized === "image/jpeg"
    || normalized === "image/gif"
    || normalized === "image/webp"
    || normalized === "image/svg+xml"
  ) return normalized;
  return null;
}

function localDropImageMimeFromName(name: string): LocalDropImageMime | null {
  const lowerName = name.trim().toLowerCase();
  const extension = lowerName.slice(lowerName.lastIndexOf("."));
  return LOCAL_DROP_IMAGE_EXTENSIONS[extension] || null;
}

function localDropImageMimeFromBytes(bytes: Uint8Array): LocalDropImageMime | null {
  if (
    bytes.length >= 8
    && bytes[0] === 0x89
    && bytes[1] === 0x50
    && bytes[2] === 0x4e
    && bytes[3] === 0x47
    && bytes[4] === 0x0d
    && bytes[5] === 0x0a
    && bytes[6] === 0x1a
    && bytes[7] === 0x0a
  ) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 6
    && (
      String.fromCharCode(...bytes.subarray(0, 6)) === "GIF87a"
      || String.fromCharCode(...bytes.subarray(0, 6)) === "GIF89a"
    )
  ) return "image/gif";
  if (
    bytes.length >= 12
    && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF"
    && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP"
  ) return "image/webp";

  // Read only the bounded sniff prefix. inspectLocalImageBlob() remains the
  // authoritative full SVG validator once this candidate is canonicalized.
  const text = new TextDecoder("utf-8").decode(bytes).replace(/^\uFEFF/, "");
  return /^\s*(?:<!--[\s\S]*?-->\s*|<\?xml[\s\S]*?\?>\s*|<!doctype\s+svg[^>]*>\s*)*<svg(?:\s|>)/i.test(text)
    ? "image/svg+xml"
    : null;
}

async function guessLocalDropImageMime(file: File): Promise<LocalDropImageMime | null> {
  const sniffLength = Math.min(file.size, 1 * 1024 * 1024);
  const bytes = new Uint8Array(await file.slice(0, sniffLength).arrayBuffer());
  return localDropImageMimeFromBytes(bytes)
    || localDropImageMimeFromName(file.name)
    || localDropImageMimeFromType(file.type);
}

function canonicalLocalDropImageFile(file: File, mimeType: LocalDropImageMime): File {
  if (file.type.trim().toLowerCase() === mimeType) return file;
  return new File([file], file.name || `patterdraw-drop.${mimeType.slice("image/".length)}`, {
    type: mimeType,
    lastModified: file.lastModified,
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function afterNextPaint(): Promise<void> {
  return new Promise((resolve) => {
    let complete = false;
    const finish = () => {
      if (complete) return;
      complete = true;
      window.clearTimeout(fallback);
      resolve();
    };
    const fallback = window.setTimeout(finish, 100);
    window.requestAnimationFrame(() => window.requestAnimationFrame(finish));
  });
}

function waitForAbortableDelay(milliseconds: number, signal: AbortSignal): Promise<boolean> {
  if (signal.aborted) return Promise.resolve(false);
  return new Promise((resolve) => {
    let settled = false;
    const finish = (completed: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal.removeEventListener("abort", abort);
      resolve(completed);
    };
    const abort = () => finish(false);
    const timer = window.setTimeout(() => finish(true), milliseconds);
    signal.addEventListener("abort", abort, { once: true });
  });
}

async function waitForSceneHydrationToSettle(isSwitching: () => boolean): Promise<void> {
  for (let attempt = 0; attempt < 4 && isSwitching(); attempt += 1) {
    await afterNextPaint();
  }
  if (isSwitching()) {
    throw new Error("The canvas is still loading. Wait a moment and try exporting again.");
  }
}

function screenshotDownloadName(createdAt: number): string {
  const timestamp = new Date(createdAt).toISOString().replace(/:\d{2}\.\d{3}Z$/, "Z").replaceAll(":", "-");
  return `patterdraw-screenshot-${timestamp}.png`;
}

function clipboardCaptureToast(result: ClipboardWriteResult): string {
  if (result === "success") return "Screenshot copied to the clipboard and saved to the Screenshot Library.";
  if (result === "denied") return "Screenshot saved. Clipboard permission was denied; use Copy in the Screenshot Library to retry.";
  if (result === "unsupported") return "Screenshot saved. Image clipboard access is unavailable in this browser.";
  return "Screenshot saved, but it could not be copied. Use Copy in the Screenshot Library to retry.";
}

function unavailableFileRecoveryMessage(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  return `${detail} File recovery tools could not load. Save a backup before reloading PatterDraw online.`;
}

function autosaveFailureMessage(error: unknown): string {
  const detail = error instanceof Error ? error.message : String(error);
  if (/persisted images? (?:are|is) too large|complete project is too large/i.test(detail)) {
    return "The project is too large to save. Keep this tab open. Export the annotated PDF or board, then undo the latest image change or remove an image before saving again.";
  }
  const storageFull = isQuotaExceededLikeError(error);
  return storageFull
    ? "Autosave failed because browser storage is full. Download a .patterdraw backup now, then remove Personal Library items or Screenshot Library captures."
    : `Autosave failed: ${detail} Download a .patterdraw backup before closing this page.`;
}

function isQuotaExceededLikeError(error: unknown): boolean {
  return Boolean(
    error
    && typeof error === "object"
    && (error as { name?: unknown }).name === "QuotaExceededError",
  );
}

function isAbortLikeError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError"
    || error instanceof Error && error.name === "AbortError";
}

function pdfOperationProgressMessage(progress: Readonly<PdfOperationProgress>): string {
  const name = progress.documentName ? ` ${progress.documentName}` : "";
  if (progress.pagePosition > 0 && progress.pageTotal > 0) {
    const action = progress.phase === "measuring" ? "Preparing" : "Rendering";
    return `${action}${name} — page ${progress.pagePosition} of ${progress.pageTotal}…`;
  }
  const action: Record<PdfOperationProgress["phase"], string> = {
    reading: "Reading",
    validating: "Checking",
    preflighting: "Checking compatibility for",
    loading: "Opening",
    measuring: "Preparing",
    rendering: "Rendering",
    embedding: "Combining",
    saving: "Finishing",
  };
  return `${action[progress.phase]}${name || " PDF"}…`;
}

function autosaveSnapshotsMatch(
  snapshot: LoadedClassroomProject | null,
  project: ClassroomProject,
  pdfBytes: Record<PdfDocumentId, Uint8Array>,
): boolean {
  return snapshot?.project === project && snapshot.pdfBytes === pdfBytes;
}

class ObsoleteQueuedClassroomAlarmAutosaveError extends Error {
  constructor() {
    super("A newer local classroom timer snapshot replaced this queued autosave.");
    this.name = "ObsoleteQueuedClassroomAlarmAutosaveError";
  }
}

function latexSourceForElement(element: ExcalidrawElement | undefined): string | null {
  if (!element || element.type !== "image" || !element.customData) return null;
  const latex = (element.customData as Record<string, unknown>).classroomLatex;
  if (!latex || typeof latex !== "object") return null;
  const source = (latex as Record<string, unknown>).source;
  return typeof source === "string" ? source : null;
}

function mermaidDataForElement(element: ExcalidrawElement | undefined): {
  diagramId: string;
  source: string;
} | null {
  if (!element?.customData) return null;
  const mermaid = (element.customData as Record<string, unknown>).classroomMermaid;
  if (!mermaid || typeof mermaid !== "object") return null;
  const data = mermaid as Record<string, unknown>;
  return typeof data.diagramId === "string" && typeof data.source === "string"
    ? { diagramId: data.diagramId, source: data.source }
    : null;
}

export function preserveDeletedSceneRecords(
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  serializedElements: readonly Record<string, unknown>[],
  serializedFiles: Record<string, Record<string, unknown>>,
): {
  elements: readonly Record<string, unknown>[];
  files: Record<string, Record<string, unknown>>;
} {
  const serializedById = new Map(serializedElements.map((element) => [element.id, element]));
  const orderedElements: Record<string, unknown>[] = [];
  for (const element of elements) {
    if (element.isDeleted === true) {
      orderedElements.push(element as unknown as Record<string, unknown>);
      continue;
    }
    const serialized = serializedById.get(element.id);
    if (!serialized) continue;
    orderedElements.push(serialized);
    serializedById.delete(element.id);
  }
  orderedElements.push(...serializedById.values());
  const preservedFiles = { ...serializedFiles };
  for (const element of elements) {
    if (element.isDeleted !== true || element.type !== "image" || !element.fileId) continue;
    const file = files[element.fileId];
    if (file) preservedFiles[element.fileId] = file as unknown as Record<string, unknown>;
  }
  return { elements: orderedElements, files: preservedFiles };
}

function serializedSceneFromChange(
  previous: SerializedScene,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
  { preserveDeleted, undoPage }: Pick<PendingScenePersistence, "preserveDeleted" | "undoPage">,
): SerializedScene {
  // Keep Excalidraw's own export filtering and JSON normalization. An image
  // data URL is already an immutable string, so don't stringify and parse its
  // megabytes on each edit. Restore only the files the serializer selected.
  const metadata = Object.fromEntries(Object.entries(files).map(([id, file]) => (
    [id, { ...file, dataURL: "" as DataURL }]
  ))) as BinaryFiles;
  const exported = JSON.parse(serializeAsJSON(elements, appState, metadata, "local")) as {
    elements: readonly Record<string, unknown>[];
    appState: Record<string, unknown>;
    files: Record<string, Record<string, unknown>>;
  };
  for (const [id, file] of Object.entries(exported.files ?? {})) {
    file.dataURL = files[id as FileId]?.dataURL;
  }
  // Theme and grid visibility are device preferences. Excalidraw serializes
  // them by default, so remove only those toggles while retaining scene data
  // such as the configured grid size and background colour.
  delete exported.appState.theme;
  delete exported.appState.gridModeEnabled;
  canonicalizePersistedWrapperTool(exported.appState);
  if (preserveDeleted || undoPage) {
    // Only a pending Clear snapshot can require an otherwise unreferenced
    // image. Previous saves may contain a deleted duplicate whose live twin
    // has since been removed. Native Undo keeps its own files in the editor.
    const retainedImageIds = undoPage && new Set(undoPage.retainedElements
      .filter(({ element }) => element.type === "image" && element.isDeleted)
      .map(({ id }) => id));
    const preserved = preserveDeletedSceneRecords(
      elements.filter((element) => (
        element.type !== "image" || !element.isDeleted || retainedImageIds?.has(element.id)
          || (element.fileId && Object.hasOwn(exported.files || {}, element.fileId))
      )),
      files,
      exported.elements,
      exported.files || {},
    );
    exported.elements = preserved.elements;
    exported.files = preserved.files;
  }
  return sanitizeScene({
    ...previous,
    elements: exported.elements,
    appState: exported.appState,
    files: exported.files || {},
  }, files as unknown as SerializedScene["files"]);
}

// updateScene merges partial app state. Replace group and element selection
// together so commands on a new object cannot act on a previous group.
function replacementSelection(
  ids: readonly string[],
  groupId?: string,
): Pick<AppState, "selectedElementIds" | "selectedGroupIds" | "editingGroupId"> {
  return {
    selectedElementIds: Object.fromEntries(ids.map((id) => [id, true] as const)),
    selectedGroupIds: groupId ? { [groupId]: true } : {},
    editingGroupId: null,
  };
}

function serializedPersistableAppState(appState: AppState): Record<string, unknown> {
  // Excalidraw filters appState independently. The hydration fence compares
  // elements and files separately, so neither belongs in this serialization.
  const exported = JSON.parse(serializeAsJSON([], appState, {}, "local")) as {
    appState: Record<string, unknown>;
  };
  // Theme and grid visibility are device preferences. Excalidraw keeps both
  // in its local export, but PatterDraw deliberately owns them outside the
  // classroom project.
  delete exported.appState.theme;
  delete exported.appState.gridModeEnabled;
  canonicalizePersistedWrapperTool(exported.appState);
  // sanitizeScene canonicalizes these UI-only browser fields to null before
  // persistence. Match that canonical form so opening a menu/sidebar during
  // the hydration window does not look like a classroom edit.
  exported.appState.openMenu = null;
  exported.appState.openSidebar = null;
  return exported.appState;
}

function persistentFilesForScene(
  scene: SerializedScene,
  liveFiles: BinaryFiles,
  transientFileIds: ReadonlySet<string>,
): BinaryFiles {
  if (!scene.pdfPage && transientFileIds.size === 0) return liveFiles;
  const files = { ...liveFiles } as BinaryFiles;
  for (const transientFileId of transientFileIds) {
    delete files[transientFileId as FileId];
  }
  const background = scene.pdfPage
    ? scene.elements.find((element) => element.id === scene.pdfPage?.backgroundElementId)
    : undefined;
  const lightFileId = typeof background?.fileId === "string"
    ? background.fileId as FileId
    : null;
  const lightFile = lightFileId
    ? scene.files[lightFileId] as unknown as BinaryFileData | undefined
    : undefined;
  if (lightFileId && lightFile) files[lightFileId] = lightFile;
  return files;
}

/**
 * Exports can yield to PDF/image workers while Excalidraw continues mutating
 * its live file map. Snapshot both the map and its records before handing it
 * to an async renderer so a later navigation cannot change the export input.
 */
function cloneBinaryFiles(files: BinaryFiles): BinaryFiles {
  return Object.fromEntries(
    Object.entries(files).map(([fileId, file]) => [
      fileId,
      file && typeof file === "object" ? { ...file } : file,
    ]),
  ) as BinaryFiles;
}

function clonePdfBytes(pdfBytes: Record<PdfDocumentId, Uint8Array>): Record<PdfDocumentId, Uint8Array> {
  // Source PDF byte arrays are immutable after import. Snapshot the map so a
  // later file-open cannot change which document an export sees, without
  // duplicating as much as 75 MiB of source data at export time.
  return Object.fromEntries(
    Object.entries(pdfBytes),
  );
}

function normalizedHydrationChange(
  scene: SerializedScene,
  elements: readonly ExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
  transientFileIds: ReadonlySet<string>,
): PendingScenePersistence {
  const backgroundSafeElements = canonicalizePdfBackgroundForPersistence(
    scene,
    elements as unknown as readonly Record<string, unknown>[],
  ) as unknown as readonly ExcalidrawElement[];
  return {
    sceneId: scene.id,
    elements: detachElementsFromSlideFrames(backgroundSafeElements),
    appState,
    files: persistentFilesForScene(scene, files, transientFileIds),
  };
}

/**
 * Freeze the comparison side of the hydration fence. Excalidraw may retain
 * and normalize element objects handed to updateScene(); keeping those same
 * references in the baseline would let an in-place user move mutate both
 * sides and be misclassified as a synthetic hydration echo.
 */
export function snapshotSceneHydrationChange(
  pending: PendingScenePersistence,
): SceneHydrationSnapshot {
  return {
    sceneId: pending.sceneId,
    elements: structuredClone(pending.elements),
    appState: serializedPersistableAppState(pending.appState),
    // BinaryFileData is flat and its potentially large dataURL is an
    // immutable string. Clone each record to sever mutable object aliases
    // without duplicating the encoded image bytes.
    files: Object.fromEntries(
      Object.entries(pending.files).map(([fileId, file]) => [fileId, { ...file }]),
    ) as BinaryFiles,
  };
}

export function hydrationChangeMatchesSnapshot(
  pending: PendingScenePersistence,
  snapshot: SceneHydrationSnapshot,
): boolean {
  return pending.sceneId === snapshot.sceneId
    && serializedValuesEqual(pending.elements, snapshot.elements)
    && serializedValuesEqual(pending.files, snapshot.files)
    && serializedValuesEqual(
      serializedPersistableAppState(pending.appState),
      snapshot.appState,
    );
}

export function hydrationChangesMatch(
  left: PendingScenePersistence,
  right: PendingScenePersistence,
): boolean {
  return left.sceneId === right.sceneId
    && serializedValuesEqual(left.elements, right.elements)
    && serializedValuesEqual(left.files, right.files)
    // Compare Excalidraw's persistable appState rather than the live object.
    // This retains real zoom/pan edits made during hydration while ignoring
    // transient selection, pointer, dialog, and layout state.
    && serializedValuesEqual(
      serializedPersistableAppState(left.appState),
      serializedPersistableAppState(right.appState),
    );
}

function pdfPagePreviewCacheKey(
  project: ClassroomProject | null | undefined,
  scene: SerializedScene,
  preview: {
    deviceTier: PdfRasterDeviceTier;
    height: number;
    quality: PdfPagePreviewQuality;
    theme: PdfPagePreviewTheme;
    width: number;
  },
): string | null {
  const workspace = scene.pdfPage;
  const sourceSha256 = workspace
    ? project?.pdfDocuments[workspace.documentId]?.sha256
    : undefined;
  if (!workspace?.backgroundElementId || !sourceSha256) return null;
  // PDF source bytes and background identity are immutable project metadata.
  // Keeping element-array traversal out of this key prevents every ordinary
  // annotation edit from rescanning all page contents.
  return createActivePdfPagePreviewKey({
    sourceSha256,
    pageIndex: workspace.pageIndex,
    effectiveRotation: getPdfPageEffectiveRotation(workspace),
    theme: preview.theme,
    quality: preview.quality,
    deviceTier: preview.deviceTier,
    width: preview.width,
    height: preview.height,
    occurrenceId: scene.id,
  });
}

function darkPdfThumbnailCacheKey(
  project: ClassroomProject | null | undefined,
  scene: SerializedScene,
): string | null {
  const workspace = scene.pdfPage;
  if (!workspace) return null;
  const display = getPdfPageDisplayGeometry(workspace);
  const dimensions = fitPdfRasterDimensions({
    width: Math.max(1, Math.ceil(display.width)),
    height: Math.max(1, Math.ceil(display.height)),
  }, undefined, 256);
  return pdfPagePreviewCacheKey(project, scene, {
    ...dimensions,
    deviceTier: getBrowserPdfRasterDeviceTier(),
    quality: "thumbnail",
    theme: "dark",
  });
}

function serializedValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((value, index) => serializedValuesEqual(value, right[index]));
  }
  if (
    !left
    || !right
    || typeof left !== "object"
    || typeof right !== "object"
  ) return false;
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord);
  const rightKeys = Object.keys(rightRecord);
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key) => (
    Object.prototype.hasOwnProperty.call(rightRecord, key)
    && serializedValuesEqual(leftRecord[key], rightRecord[key])
  ));
}

function classroomTimeElementFingerprint(elements: readonly ExcalidrawElement[]): string {
  return elements.map((element) => (
    `${element.id}:${element.version}:${element.versionNonce}:${element.updated}:${element.isDeleted ? 1 : 0}`
  )).join("|");
}

const CLASSROOM_TIME_TRANSIENT_ELEMENT_REVISION_KEYS = new Set([
  "version",
  "versionNonce",
  "updated",
]);

/**
 * Returns true only when Excalidraw changed its element revision bookkeeping.
 * Every persisted/user-editable field, including fractional z-order index,
 * remains part of the signature, so a draw, move, delete, style edit,
 * widget-state transition, or layer-order change cannot be mistaken for a
 * wrapper-owned display tick.
 */
export function classroomTimeDisplayTickContentFingerprint(
  elements: readonly ExcalidrawElement[],
): string {
  return JSON.stringify(elements.map((element) => Object.fromEntries(
    Object.entries(element as unknown as Record<string, unknown>).filter(
      ([key]) => !CLASSROOM_TIME_TRANSIENT_ELEMENT_REVISION_KEYS.has(key),
    ),
  )));
}

export function classroomTimeDisplayTickElementsMatch(
  expected: readonly ExcalidrawElement[],
  actual: readonly ExcalidrawElement[],
): boolean {
  return classroomTimeDisplayTickContentFingerprint(expected)
    === classroomTimeDisplayTickContentFingerprint(actual);
}

function classroomTimeFileFingerprint(files: BinaryFiles): string {
  return Object.values(files)
    .map((file) => `${file.id}:${file.created}:${file.dataURL.length}`)
    .sort()
    .join("|");
}

/**
 * A dark/sharp PDF preview is a device-only replacement for the immutable
 * source background. Persistence must retain the scene's stable canonical
 * background record while preserving every live annotation in exact order.
 * Canonicalizing the live preview itself would continually bump the locked
 * background revision and turn display refinement into project edits.
 */
export function canonicalizePdfBackgroundForPersistence(
  scene: SerializedScene,
  liveElements: readonly Record<string, unknown>[],
): readonly Record<string, unknown>[] {
  const backgroundId = scene.pdfPage?.backgroundElementId;
  if (!backgroundId) return liveElements;
  const canonicalSceneElements = canonicalizePdfBackground(
    scene,
    scene.elements as unknown as readonly Record<string, unknown>[],
  );
  const background = canonicalSceneElements.find((element) => element.id === backgroundId);
  if (!background) return liveElements;
  return [
    background,
    ...liveElements.filter((element) => element.id !== backgroundId),
  ];
}

export function classroomTimeOperationSceneSignature(
  scene: SerializedScene | null | undefined,
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  transientFileIds: ReadonlySet<string>,
): Pick<
  ClassroomTimeSchedulerPublicationFence,
  "elementContentFingerprint" | "elementFingerprint" | "fileFingerprint"
> {
  const persistentElements = scene
    ? canonicalizePdfBackgroundForPersistence(
      scene,
      elements as unknown as readonly Record<string, unknown>[],
    ) as unknown as readonly ExcalidrawElement[]
    : elements;
  const persistentFiles = scene
    ? persistentFilesForScene(scene, files, transientFileIds)
    : files;
  return {
    elementContentFingerprint: classroomTimeDisplayTickContentFingerprint(persistentElements),
    elementFingerprint: classroomTimeElementFingerprint(persistentElements),
    fileFingerprint: classroomTimeFileFingerprint(persistentFiles),
  };
}

export function classroomTimeTickFenceMatches(
  fence: ClassroomTimeTickFence,
  sceneId: string | null,
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
): boolean {
  if (fence.sceneId !== sceneId || fence.fileFingerprint !== classroomTimeFileFingerprint(files)) {
    return false;
  }
  return fence.elementFingerprint === classroomTimeElementFingerprint(elements)
    || (
      !!fence.expectedDisplayContentFingerprint
      && fence.expectedDisplayContentFingerprint
        === classroomTimeDisplayTickContentFingerprint(elements)
    );
}

export type ClassroomTimeConfirmationToast = {
  token: number;
  message: string;
};

export const CLASSROOM_TIME_CONFIRMATION_TOAST_DURATION_MS = 2_500;

/**
 * Wrapper-owned confirmations use a hard deadline: Excalidraw's native toast
 * timer restarts during live widget redraws and pauses while hovered. Keeping
 * the current token in a ref prevents an older deadline from clearing a newer
 * confirmation while remaining independent of React/Excalidraw rerenders.
 */
export function scheduleClassroomTimeConfirmationToast(
  toast: ClassroomTimeConfirmationToast,
  currentToastRef: { current: ClassroomTimeConfirmationToast | null },
  publish: (toast: ClassroomTimeConfirmationToast | null) => void,
  durationMs = CLASSROOM_TIME_CONFIRMATION_TOAST_DURATION_MS,
): () => void {
  currentToastRef.current = toast;
  publish(toast);
  const timeoutId = window.setTimeout(() => {
    if (currentToastRef.current?.token !== toast.token) return;
    currentToastRef.current = null;
    publish(null);
  }, durationMs);
  return () => window.clearTimeout(timeoutId);
}

function classroomTimeGestureInProgress(appState: AppState): boolean {
  const extended = appState as AppState & {
    draggingElement?: unknown;
    selectedElementsAreBeingDragged?: boolean;
  };
  return Boolean(
    appState.newElement
    || appState.resizingElement
    || appState.isResizing
    || appState.isRotating
    || appState.multiElement
    || extended.draggingElement
    || extended.selectedElementsAreBeingDragged,
  );
}

function replaceClassroomTimeMetadata(
  element: ExcalidrawElement,
  metadata: ClassroomTimeWidgetMetadataV1,
): ExcalidrawElement {
  return newElementWith(element, {
    customData: classroomTimeWidgetAnchorCustomData(element, metadata),
  });
}

export function attachProjectCalendarTransferCache(
  elements: readonly ExcalidrawElement[],
  project: ClassroomProject,
  ownerIds?: ReadonlySet<string>,
): readonly ExcalidrawElement[] {
  const projectCalendar = project.projectCalendar
    ?? createClassroomCalendarStoreV1("project");
  let changed = false;
  const updated = elements.map((element) => {
    const metadata = classroomTimeWidgetMetadata(element);
    if (!metadata || (metadata.kind !== "calendar" && metadata.kind !== "dashboard")) return element;
    if (ownerIds && !ownerIds.has(metadata.ownerId)) return element;
    const existingCache = metadata.calendar.transferCache;
    if (existingCache && existingCache.sourceProjectId !== project.id) return element;
    const referenced = new Set(metadata.calendar.projectEventIds);
    const events = referenced.size
      ? projectCalendar.events.filter((event) => referenced.has(event.id))
      : projectCalendar.events;
    const transferCache = createProjectCalendarTransferCache(
      project.id,
      createClassroomCalendarStoreV1("project", events),
    );
    if (serializedValuesEqual(metadata.calendar.transferCache, transferCache)) return element;
    changed = true;
    return replaceClassroomTimeMetadata(element, {
      ...metadata,
      calendar: { ...metadata.calendar, transferCache },
    });
  });
  return changed ? updated : elements;
}

export type PreparedClassroomTimeLibraryItem = {
  item: LibraryItems[number];
  ownerIds: readonly string[];
};

export function shouldAllowNativePersonalLibraryCanvasDrop(
  nativeLibraryCardDragStarted: boolean,
  dataTransferTypes: readonly string[],
  hasFile: boolean,
): boolean {
  return nativeLibraryCardDragStarted
    && !hasFile
    && dataTransferTypes.includes(EXCALIDRAW_LIBRARY_MIME);
}

/**
 * Builds the one library item that Excalidraw's native image guard cannot.
 * The selection must consist exclusively of complete Classroom Time owner
 * groups. Device-calendar display rows are canonicalized away first, while a
 * bounded project-event transfer cache is attached to each Calendar or
 * Dashboard anchor. Native library v2 has no file table, so its image anchor
 * remains a local logical reference; insertion regenerates the deterministic
 * SVG shell from sanitized metadata before the scene is published.
 */
export function prepareClassroomTimeLibraryItemForSelection(
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  project: ClassroomProject,
  selectedElementIds: Readonly<Record<string, boolean>>,
  now = Date.now(),
  createId: () => string = createLocalId,
): PreparedClassroomTimeLibraryItem | null {
  const liveElements = elements.filter((element) => !element.isDeleted);
  const selectedElements = liveElements.filter((element) => selectedElementIds[element.id]);
  if (!selectedElements.length) return null;
  const hasSelectedClassroomTimeElement = selectedElements.some((element) => (
    classroomTimeWidgetOwnerId(element) !== null
  ));
  if (!hasSelectedClassroomTimeElement) return null;
  const selectedWidget = selectedClassroomTimeWidget(elements, selectedElementIds);
  if (!selectedWidget) {
    throw new Error("Select one complete Classroom Time widget before adding it to Personal Library.");
  }
  if (selectedElements.some((element) => (
    classroomTimeWidgetOwnerId(element) !== selectedWidget.ownerId
  ))) {
    throw new Error("Add the Classroom Time widget by itself so its complete local content stays together.");
  }
  const ownerIds = new Set([selectedWidget.ownerId]);

  const canonical = canonicalizeClassroomTimeWidgetsForPersistence(
    elements,
    files,
    project.projectCalendar,
    now,
    createId,
  );
  const portable = attachProjectCalendarTransferCache(
    canonical.elements,
    project,
    ownerIds,
  );
  const itemElements = portable.filter((element) => (
    !element.isDeleted
    && ownerIds.has(classroomTimeWidgetOwnerId(element) ?? "")
  ));
  for (const ownerId of ownerIds) {
    const anchor = itemElements.find((element) => (
      classroomTimeWidgetMetadata(element)?.ownerId === ownerId
    ));
    const file = anchor?.type === "image" && anchor.fileId
      ? canonical.files[anchor.fileId]
      : undefined;
    if (
      !anchor
      || !file
      || file.mimeType !== "image/svg+xml"
      || !String(file.dataURL).startsWith("data:image/svg+xml")
      || String(file.dataURL).length > MAX_EXCALIDRAW_CLIPBOARD_IMAGE_BYTES
    ) {
      throw new Error("The selected Classroom Time widget does not have a safe local SVG shell.");
    }
  }

  const firstMetadata = itemElements
    .map((element) => classroomTimeWidgetMetadata(element))
    .find((metadata): metadata is ClassroomTimeWidgetMetadataV1 => metadata !== null);
  const item = {
    id: createId(),
    status: "unpublished" as const,
    elements: itemElements.map((element) => ({ ...element, frameId: null })),
    created: now,
    name: ownerIds.size === 1
      ? firstMetadata?.label || "Classroom Time"
      : `${ownerIds.size} Classroom Time widgets`,
  } as LibraryItems[number];
  const safe = sanitizeLibraryItems([item]);
  if (safe.length !== 1) {
    throw new Error("The selected Classroom Time widget could not be prepared safely.");
  }
  return { item: safe[0], ownerIds: [...ownerIds] };
}

/**
 * Applies a one-shot Add-to-library transfer snapshot to at most one new,
 * source-matching item. Existing portable caches are authoritative and are
 * never rewritten from the project that merely happens to be open now.
 */
export function applyClassroomTimeLibraryTransferIntent(
  items: LibraryItems,
  intent: ClassroomTimeLibraryTransferIntent | null,
): { items: LibraryItems; matchedItemId: string | null } {
  if (!intent?.cacheByAnchorId.size) return { items, matchedItemId: null };
  let matchedItemId: string | null = null;
  let changed = false;
  const prepared = items.map((item) => {
    if (matchedItemId || intent.baselineItemIds.has(item.id)) return item;
    let itemMatched = false;
    let itemChanged = false;
    const elements = (item.elements as unknown as readonly ExcalidrawElement[]).map((element) => {
      const source = intent.cacheByAnchorId.get(element.id);
      if (!source) return element;
      const metadata = classroomTimeWidgetMetadata(element);
      if (
        !metadata
        || (metadata.kind !== "calendar" && metadata.kind !== "dashboard")
        || metadata.ownerId !== source.ownerId
        || metadata.kind !== source.kind
      ) return element;
      itemMatched = true;
      if (metadata.calendar.transferCache !== null) return element;
      itemChanged = true;
      return replaceClassroomTimeMetadata(element, {
        ...metadata,
        calendar: {
          ...metadata.calendar,
          transferCache: source.transferCache,
        },
      });
    });
    if (!itemMatched) return item;
    matchedItemId = item.id;
    if (!itemChanged) return item;
    changed = true;
    return { ...item, elements };
  }) as LibraryItems;
  return { items: changed ? prepared : items, matchedItemId };
}

export function importClassroomTimeCalendarTransfer(
  metadata: ClassroomTimeWidgetMetadataV1,
  currentProjectId: string,
  projectCalendar: ClassroomProjectCalendarStoreV1,
): {
  metadata: ClassroomTimeWidgetMetadataV1;
  projectCalendar: ClassroomProjectCalendarStoreV1;
  calendarChanged: boolean;
} {
  if (
    (metadata.kind !== "calendar" && metadata.kind !== "dashboard")
    || metadata.calendar.transferCache === null
  ) return { metadata, projectCalendar, calendarChanged: false };
  const transfer = metadata.calendar.transferCache;
  if (transfer.sourceProjectId === currentProjectId) {
    return {
      metadata: {
        ...metadata,
        calendar: { ...metadata.calendar, transferCache: null },
      },
      projectCalendar,
      calendarChanged: false,
    };
  }
  const imported = importProjectCalendarTransferCache(projectCalendar, transfer);
  const sourceIds = metadata.calendar.projectEventIds.length
    ? metadata.calendar.projectEventIds
    : transfer.events.map((event) => event.id);
  const projectEventIds = [...new Set(sourceIds.flatMap((eventId) => {
    const destinationId = imported.idMap[eventId];
    return destinationId ? [destinationId] : [];
  }))];
  return {
    metadata: {
      ...metadata,
      calendar: {
        ...metadata.calendar,
        showProjectEvents: sourceIds.length > 0
          ? metadata.calendar.showProjectEvents
          : false,
        projectEventIds,
        transferCache: null,
      },
    },
    projectCalendar: imported.store,
    calendarChanged: imported.importedEventIds.length > 0,
  };
}

function classroomTimeNextTransitionAtMs(
  metadata: ClassroomTimeWidgetMetadataV1,
): number | null {
  const deadlines: number[] = [];
  const collect = (runtime: { status: string; deadlineMs: number | null }) => {
    if (runtime.status === "running" && runtime.deadlineMs !== null) {
      deadlines.push(runtime.deadlineMs);
    }
  };
  if (metadata.kind === "timer" || metadata.kind === "pomodoro") {
    collect(metadata.runtime);
  } else if (metadata.kind === "dashboard") {
    if (metadata.panels.timer) collect(metadata.timerRuntime);
    if (metadata.panels.pomodoro) collect(metadata.pomodoroRuntime);
  }
  return deadlines.length ? Math.min(...deadlines) : null;
}

function classroomTimeSchedulerSceneIndex(
  sceneId: string,
  elements: readonly ExcalidrawElement[],
  capacity: number,
): ClassroomTimeSchedulerSceneIndex | null {
  const ownerIds: string[] = [];
  const seenOwners = new Set<string>();
  let nextTransitionAtMs: number | null = null;
  for (const element of elements) {
    if (ownerIds.length >= capacity) break;
    if (element.isDeleted) continue;
    const metadata = classroomTimeWidgetMetadata(element);
    if (!metadata || seenOwners.has(metadata.ownerId)) continue;
    seenOwners.add(metadata.ownerId);
    ownerIds.push(metadata.ownerId);
    const deadline = classroomTimeNextTransitionAtMs(metadata);
    if (deadline !== null && (nextTransitionAtMs === null || deadline < nextTransitionAtMs)) {
      nextTransitionAtMs = deadline;
    }
  }
  return ownerIds.length ? { sceneId, ownerIds, nextTransitionAtMs } : null;
}

export function createClassroomTimeSchedulerIndex(
  project: ClassroomProject | null,
): ClassroomTimeSchedulerIndex {
  if (!project) return { projectId: null, widgetCount: 0, scenes: new Map() };
  const scenes = new Map<string, ClassroomTimeSchedulerSceneIndex>();
  let widgetCount = 0;
  for (const scene of Object.values(project.scenes)) {
    if (widgetCount >= MAX_CLASSROOM_TIME_WIDGETS) break;
    const entry = classroomTimeSchedulerSceneIndex(
      scene.id,
      scene.elements as unknown as readonly ExcalidrawElement[],
      MAX_CLASSROOM_TIME_WIDGETS - widgetCount,
    );
    if (!entry) continue;
    scenes.set(scene.id, entry);
    widgetCount += entry.ownerIds.length;
  }
  return { projectId: project.id, widgetCount, scenes };
}

export function updateClassroomTimeSchedulerSceneIndex(
  current: ClassroomTimeSchedulerIndex,
  projectId: string,
  sceneId: string,
  elements: readonly ExcalidrawElement[],
): ClassroomTimeSchedulerIndex {
  const scenes = new Map(
    current.projectId === projectId ? current.scenes : [],
  );
  scenes.delete(sceneId);
  let widgetCount = [...scenes.values()].reduce(
    (count, entry) => count + entry.ownerIds.length,
    0,
  );
  const entry = classroomTimeSchedulerSceneIndex(
    sceneId,
    elements,
    Math.max(0, MAX_CLASSROOM_TIME_WIDGETS - widgetCount),
  );
  if (entry) {
    scenes.set(sceneId, entry);
    widgetCount += entry.ownerIds.length;
  }
  return { projectId, widgetCount, scenes };
}

function classroomTimeOwnerIds(project: ClassroomProject): ReadonlySet<string> {
  const ownerIds = new Set<string>();
  for (const scene of Object.values(project.scenes)) {
    for (const element of scene.elements as unknown as readonly ExcalidrawElement[]) {
      if (element.isDeleted) continue;
      const metadata = classroomTimeWidgetMetadata(element);
      if (metadata) ownerIds.add(metadata.ownerId);
    }
  }
  return ownerIds;
}

function projectHasClassroomAlarmIdentity(project: ClassroomProject): boolean {
  for (const scene of Object.values(project.scenes)) {
    for (const element of scene.elements as unknown as readonly ExcalidrawElement[]) {
      if (element.isDeleted) continue;
      const metadata = classroomTimeWidgetMetadata(element);
      if (!metadata) continue;
      if (metadata.kind === "timer" || metadata.kind === "pomodoro") return true;
      if (metadata.kind === "dashboard" && (metadata.panels.timer || metadata.panels.pomodoro)) {
        return true;
      }
    }
  }
  return false;
}

function completedClassroomTimeAlarmGenerationsForElements(
  projectId: string,
  elements: readonly ExcalidrawElement[],
  now = Date.now(),
): readonly ClassroomAlarmCompletedGenerationExpectation[] {
  const generations = new Map<string, ClassroomAlarmCompletedGenerationExpectation>();
  const collect = (
    metadata: ClassroomTimeWidgetMetadataV1,
    target: "timer" | "pomodoro",
    runtime: {
      status: string;
      remainingMs: number;
      deadlineMs: number | null;
      completedAtMs: number | null;
      generationCreatedAtMs?: number | null;
    },
  ) => {
    if (
      (metadata.kind !== "timer" && metadata.kind !== "pomodoro" && metadata.kind !== "dashboard")
      || !metadata.alarm.enabled
    ) return;
    const deadlineMs = runtime.status === "completed"
      ? runtime.completedAtMs
      : runtime.status === "running" && runtime.deadlineMs !== null && runtime.deadlineMs <= now
        ? runtime.deadlineMs
        : null;
    if (deadlineMs === null) return;
    const createdAtMs = runtime.status === "completed"
      ? runtime.generationCreatedAtMs
      : runtime.generationCreatedAtMs ?? Math.max(0, deadlineMs - runtime.remainingMs);
    // Legacy completed runtimes did not persist the generation start. Treat
    // them as unproven absence so the locked registry validator fails closed
    // if any generation currently occupies the identity.
    if (createdAtMs === null || createdAtMs === undefined) return;
    const generation = {
      sourceProjectId: projectId,
      ownerId: metadata.ownerId,
      target,
      createdAtMs,
      deadlineMs,
    } as const;
    const key = classroomAlarmIdentityKey(generation);
    const existing = generations.get(key);
    if (existing && (
      existing.createdAtMs !== generation.createdAtMs
      || existing.deadlineMs !== generation.deadlineMs
    )) {
      throw new Error("A project contains conflicting completed classroom alarm generations.");
    }
    generations.set(key, generation);
  };
  for (const element of elements) {
    if (element.isDeleted) continue;
    const metadata = classroomTimeWidgetMetadata(element);
    if (!metadata) continue;
    if (metadata.kind === "timer") collect(metadata, "timer", metadata.runtime);
    else if (metadata.kind === "pomodoro") collect(metadata, "pomodoro", metadata.runtime);
    else if (metadata.kind === "dashboard") {
      if (metadata.panels.timer) collect(metadata, "timer", metadata.timerRuntime);
      if (metadata.panels.pomodoro) collect(metadata, "pomodoro", metadata.pomodoroRuntime);
    }
  }
  return [...generations.values()];
}

function projectCompletedClassroomTimeAlarmGenerations(
  project: ClassroomProject,
  now = Date.now(),
): readonly ClassroomAlarmCompletedGenerationExpectation[] {
  return Object.values(project.scenes).flatMap((scene) => (
    completedClassroomTimeAlarmGenerationsForElements(
      project.id,
      scene.elements as unknown as readonly ExcalidrawElement[],
      now,
    )
  ));
}

export function removedClassroomTimeAlarmIdentities(
  previous: ClassroomProject,
  next: ClassroomProject,
): readonly ClassroomAlarmIdentity[] {
  if (previous.id !== next.id) return [];
  const retainedOwners = classroomTimeOwnerIds(next);
  return [...classroomTimeOwnerIds(previous)]
    .filter((ownerId) => !retainedOwners.has(ownerId))
    .flatMap((ownerId) => ([
      { sourceProjectId: previous.id, ownerId, target: "timer" as const },
      { sourceProjectId: previous.id, ownerId, target: "pomodoro" as const },
    ]));
}

// Image export includes geometric frame overlaps even without a frameId.
function imageExportOwnerIds(elements: readonly ExcalidrawElement[]): ReadonlySet<string> {
  return new Set(elements.flatMap((element) => {
    const ownerId = !element.isDeleted && classroomTimeWidgetOwnerId(element);
    return ownerId ? [ownerId] : [];
  }));
}

export function effectiveClassroomTimeClipboardOwnerIds(
  elements: readonly ExcalidrawElement[],
  selection: Pick<AppState, "selectedElementIds" | "selectedGroupIds">,
): ReadonlySet<string> {
  const selectedIds = new Set(Object.keys(selection.selectedElementIds).filter((id) => (
    selection.selectedElementIds[id]
  )));
  const selectedGroupIds = new Set(Object.keys(selection.selectedGroupIds).filter((id) => (
    selection.selectedGroupIds[id]
  )));
  const selectedFrameIds = new Set(elements.flatMap((element) => (
    selectedIds.has(element.id) && (element.type === "frame" || element.type === "magicframe")
      ? [element.id]
      : []
  )));
  // Match Excalidraw's effective Copy selection, including nested frame
  // descendants, rather than only the IDs painted as explicitly selected.
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const element of elements) {
      if (!element.frameId || !selectedFrameIds.has(element.frameId)) continue;
      if ((element.type === "frame" || element.type === "magicframe")
        && !selectedFrameIds.has(element.id)) {
        selectedFrameIds.add(element.id);
        expanded = true;
      }
    }
  }
  return new Set(elements.flatMap((element) => {
    const effectivelySelected = selectedIds.has(element.id)
      || (!!element.frameId && selectedFrameIds.has(element.frameId))
      || element.groupIds.some((groupId) => selectedGroupIds.has(groupId));
    if (!effectivelySelected) return [];
    const ownerId = classroomTimeWidgetOwnerId(element);
    return ownerId ? [ownerId] : [];
  }));
}

function exactAlarmJobsForDescriptors(
  descriptors: readonly ClassroomTimeAlarmDescriptor[],
): readonly ClassroomAlarmJobV1[] {
  const byIdentity = new Map<string, ClassroomAlarmJobV1>();
  for (const descriptor of descriptors) {
    const job = classroomAlarmJobFromDescriptor(descriptor);
    const key = classroomAlarmIdentityKey(job);
    const existing = byIdentity.get(key);
    if (existing && !classroomAlarmJobMatchesDescriptor(existing, descriptor)) {
      throw new Error("A project contains conflicting classroom alarm generations.");
    }
    byIdentity.set(key, job);
  }
  return [...byIdentity.values()];
}

export function removedClassroomTimeAlarmJobs(
  previous: ClassroomProject,
  next: ClassroomProject,
): readonly ClassroomAlarmJobV1[] {
  if (previous.id !== next.id) return [];
  const retainedOwners = classroomTimeOwnerIds(next);
  return exactAlarmJobsForDescriptors(
    projectClassroomTimeAlarmDescriptors(previous).filter((descriptor) => (
      !retainedOwners.has(descriptor.ownerId)
    )),
  );
}

export interface ClassroomAlarmCancellationExpectation {
  jobs: readonly ClassroomAlarmJobV1[];
  completedGenerations: readonly ClassroomAlarmCompletedGenerationExpectation[];
  absentIdentities: readonly ClassroomAlarmIdentity[];
}

export function classroomAlarmCancellationExpectation(
  descriptors: readonly ClassroomTimeAlarmDescriptor[],
  requestedIdentities: readonly ClassroomAlarmIdentity[],
  completedGenerations: readonly ClassroomAlarmCompletedGenerationExpectation[] = [],
  now = Date.now(),
): ClassroomAlarmCancellationExpectation {
  const identities = [...new Map(requestedIdentities.map((identity) => [
    classroomAlarmIdentityKey(identity),
    identity,
  ])).values()];
  const requestedKeys = new Set(identities.map(classroomAlarmIdentityKey));
  const completedByIdentity = new Map<string, ClassroomAlarmCompletedGenerationExpectation>();
  const rememberCompleted = (generation: ClassroomAlarmCompletedGenerationExpectation) => {
    const key = classroomAlarmIdentityKey(generation);
    if (!requestedKeys.has(key)) return;
    const existing = completedByIdentity.get(key);
    if (existing && (
      existing.createdAtMs !== generation.createdAtMs
      || existing.deadlineMs !== generation.deadlineMs
    )) {
      throw new Error("A project contains conflicting completed classroom alarm generations.");
    }
    completedByIdentity.set(key, generation);
  };
  for (const generation of completedGenerations) rememberCompleted(generation);
  for (const descriptor of descriptors) {
    if (descriptor.deadlineMs <= now) rememberCompleted({
      sourceProjectId: descriptor.sourceProjectId,
      ownerId: descriptor.ownerId,
      target: descriptor.target,
      createdAtMs: descriptor.createdAtMs,
      deadlineMs: descriptor.deadlineMs,
    });
  }
  const jobs = exactAlarmJobsForDescriptors(descriptors.filter((descriptor) => {
    const key = classroomAlarmIdentityKey(descriptor);
    return requestedKeys.has(key) && !completedByIdentity.has(key);
  }));
  const jobKeys = new Set(jobs.map(classroomAlarmIdentityKey));
  const exactCompletedGenerations = [...completedByIdentity.values()];
  const completedKeys = new Set(exactCompletedGenerations.map(classroomAlarmIdentityKey));
  return {
    jobs,
    completedGenerations: exactCompletedGenerations,
    absentIdentities: identities.filter((identity) => (
      !jobKeys.has(classroomAlarmIdentityKey(identity))
      && !completedKeys.has(classroomAlarmIdentityKey(identity))
    )),
  };
}

export function customizedClassroomAlarmCancellationExpectation(
  projectId: string,
  anchor: ExcalidrawElement,
  next: ClassroomTimeWidgetMetadataV1,
  now = Date.now(),
): ClassroomAlarmCancellationExpectation {
  const previous = classroomTimeWidgetMetadata(anchor);
  const oldDescriptors = activeClassroomTimeAlarmDescriptors(projectId, [anchor]);
  const retained = activeClassroomTimeAlarmDescriptors(projectId, [replaceClassroomTimeMetadata(anchor, next)]);
  const cancelled = oldDescriptors.filter((descriptor) => !retained.some((candidate) => (
    candidate.id === descriptor.id
    && classroomAlarmJobMatchesDescriptor(classroomAlarmJobFromDescriptor(descriptor), candidate)
  )));
  const identities: ClassroomAlarmIdentity[] = cancelled.map(({ sourceProjectId, ownerId, target }) => ({
    sourceProjectId, ownerId, target,
  }));
  // Completed repeats no longer have running descriptors. Include the old
  // generation only when this edit retires its alarm or its runtime.
  const runtimeFor = (metadata: ClassroomTimeWidgetMetadataV1, target: "timer" | "pomodoro") => {
    if (metadata.kind === target) return metadata.runtime;
    if (metadata.kind !== "dashboard" || !metadata.panels[target]) return null;
    return target === "timer" ? metadata.timerRuntime : metadata.pomodoroRuntime;
  };
  if (previous && "alarm" in previous && previous.alarm.enabled) {
    for (const target of ["timer", "pomodoro"] as const) {
      const before = runtimeFor(previous, target);
      if (before?.status !== "completed") continue;
      const after = runtimeFor(next, target);
      if ("alarm" in next && next.alarm.enabled
        && next.alarm.tone === previous.alarm.tone && next.alarm.repeat === previous.alarm.repeat
        && after?.status === "completed" && after.completedAtMs === before.completedAtMs
        && after.generationCreatedAtMs === before.generationCreatedAtMs) continue;
      identities.push({ sourceProjectId: projectId, ownerId: previous.ownerId, target });
    }
  }
  return classroomAlarmCancellationExpectation(
    cancelled, identities, completedClassroomTimeAlarmGenerationsForElements(projectId, [anchor], now), now,
  );
}

export function removedClassroomTimeAlarmCancellationExpectation(
  previous: ClassroomProject,
  next: ClassroomProject,
): ClassroomAlarmCancellationExpectation {
  return classroomAlarmCancellationExpectation(
    projectClassroomTimeAlarmDescriptors(previous),
    removedClassroomTimeAlarmIdentities(previous, next),
    projectCompletedClassroomTimeAlarmGenerations(previous),
  );
}

export function replacedClassroomTimeAlarmJobs(
  outgoing: ClassroomProject | null,
  incoming: ClassroomProject,
): readonly ClassroomAlarmJobV1[] {
  if (!outgoing || outgoing.id !== incoming.id) return [];
  const incomingByIdentity = new Map(
    projectClassroomTimeAlarmDescriptors(incoming).map((descriptor) => [
      classroomAlarmIdentityKey(descriptor),
      descriptor,
    ]),
  );
  return exactAlarmJobsForDescriptors(
    projectClassroomTimeAlarmDescriptors(outgoing).filter((descriptor) => {
      const retained = incomingByIdentity.get(classroomAlarmIdentityKey(descriptor));
      return !retained || !classroomAlarmJobMatchesDescriptor(
        classroomAlarmJobFromDescriptor(descriptor),
        retained,
      );
    }),
  );
}

export function replacedClassroomTimeAlarmIdentities(
  outgoing: ClassroomProject | null,
  incoming: ClassroomProject,
): readonly ClassroomAlarmIdentity[] {
  if (!outgoing || outgoing.id !== incoming.id) return [];
  return [...new Map(replacedClassroomTimeAlarmJobs(outgoing, incoming).map((job) => {
    const identity = {
      sourceProjectId: job.sourceProjectId,
      ownerId: job.ownerId,
      target: job.target,
    } as const;
    return [classroomAlarmIdentityKey(identity), identity] as const;
  })).values()];
}

export function replacedClassroomTimeAlarmCancellationExpectation(
  outgoing: ClassroomProject | null,
  incoming: ClassroomProject,
): ClassroomAlarmCancellationExpectation {
  if (!outgoing || outgoing.id !== incoming.id) {
    return { jobs: [], completedGenerations: [], absentIdentities: [] };
  }
  const identities = [
    ...replacedClassroomTimeAlarmIdentities(outgoing, incoming),
    ...removedClassroomTimeAlarmIdentities(outgoing, incoming),
  ];
  return classroomAlarmCancellationExpectation(
    projectClassroomTimeAlarmDescriptors(outgoing),
    identities,
    projectCompletedClassroomTimeAlarmGenerations(outgoing),
  );
}

export function pauseClassroomAlarmIdentitiesInProject(
  project: ClassroomProject,
  identities: readonly ClassroomAlarmIdentity[],
  now = Date.now(),
): ClassroomProject {
  const targetsByOwner = new Map<string, Set<"timer" | "pomodoro">>();
  for (const identity of identities) {
    if (identity.sourceProjectId !== project.id) continue;
    const targets = targetsByOwner.get(identity.ownerId) ?? new Set();
    targets.add(identity.target);
    targetsByOwner.set(identity.ownerId, targets);
  }
  if (!targetsByOwner.size) return project;
  let changed = false;
  const scenes = Object.fromEntries(Object.entries(project.scenes).map(([sceneId, scene]) => {
    let sceneChanged = false;
    const elements = (scene.elements as unknown as readonly ExcalidrawElement[]).map((element) => {
      if (element.isDeleted) return element;
      const metadata = classroomTimeWidgetMetadata(element);
      const targets = metadata ? targetsByOwner.get(metadata.ownerId) : undefined;
      if (!metadata || !targets) return element;
      let paused = metadata;
      for (const target of targets) {
        paused = applyClassroomTimeControl(paused, target, "pause", now);
      }
      if (paused === metadata || serializedValuesEqual(paused, metadata)) return element;
      sceneChanged = true;
      return replaceClassroomTimeMetadata(element, paused);
    });
    if (!sceneChanged) return [sceneId, scene];
    const canonical = canonicalizeClassroomTimeWidgetsForPersistence(
      elements,
      scene.files as unknown as BinaryFiles,
      project.projectCalendar,
      now,
      createLocalId,
    );
    changed = true;
    return [sceneId, {
      ...scene,
      elements: canonical.elements as unknown as SerializedScene["elements"],
      files: canonical.files as unknown as SerializedScene["files"],
    }];
  }));
  return changed ? { ...project, scenes, updatedAt: nowIso() } : project;
}

function projectClassroomTimeAlarmDescriptors(
  project: ClassroomProject,
): readonly ClassroomTimeAlarmDescriptor[] {
  return Object.values(project.scenes).flatMap((scene) => (
    activeClassroomTimeAlarmDescriptors(
      project.id,
      scene.elements as unknown as readonly ExcalidrawElement[],
    )
  ));
}

function classroomAlarmIdentityKey(identity: ClassroomAlarmIdentity): string {
  return `${identity.sourceProjectId}:${identity.ownerId}:${identity.target}`;
}

export function prepareSameProjectClassroomAlarmReplacement(
  outgoing: ClassroomProject | null,
  incoming: ClassroomProject,
  registry: ClassroomAlarmRegistryV1,
  now = Date.now(),
): {
  project: ClassroomProject;
  state: ClassroomAlarmRegistryStateV1;
  cancelledIdentities: readonly ClassroomAlarmIdentity[];
  cancelledJobs: readonly ClassroomAlarmJobV1[];
  recoveredJobs: readonly ClassroomAlarmJobV1[];
  pausedIdentities: readonly ClassroomAlarmIdentity[];
} {
  const replacesSameProject = outgoing?.id === incoming.id;
  const outgoingDescriptors = replacesSameProject && outgoing
    ? projectClassroomTimeAlarmDescriptors(outgoing)
    : [];
  const incomingDescriptors = projectClassroomTimeAlarmDescriptors(incoming);
  const incomingById = new Map(incomingDescriptors.map((descriptor) => [descriptor.id, descriptor]));
  const cancellationAdditions = new Map<string, {
    identity: ClassroomAlarmIdentity;
    tombstone: ClassroomAlarmRegistryV1["cancellationTombstones"][number];
    cancelledJob: ClassroomAlarmJobV1 | null;
  }>();
  for (const descriptor of outgoingDescriptors) {
    const incomingDescriptor = incomingById.get(descriptor.id);
    if (incomingDescriptor && classroomAlarmJobMatchesDescriptor(
      classroomAlarmJobFromDescriptor(descriptor),
      incomingDescriptor,
    )) continue;
    const currentJob = registry.jobs.find((job) => (
      classroomAlarmJobMatchesDescriptor(job, descriptor)
    ));
    // A different/newer job can belong to another tab using the same project.
    // Only cancel the exact outgoing generation this tab is replacing.
    if (!currentJob) continue;
    const identity = {
      sourceProjectId: descriptor.sourceProjectId,
      ownerId: descriptor.ownerId,
      target: descriptor.target,
    } as const;
    cancellationAdditions.set(classroomAlarmIdentityKey(identity), {
      identity,
      tombstone: {
        version: 1,
        ...identity,
        cancelledAtMs: Math.max(now, currentJob.createdAtMs),
        cancelledGeneration: currentJob.deliveryState === "pending" ? {
          jobId: currentJob.id,
          createdAtMs: currentJob.createdAtMs,
          deadlineMs: currentJob.deadlineMs,
        } : null,
        restoredAtMs: null,
      },
      cancelledJob: currentJob.deliveryState === "pending" ? currentJob : null,
    });
  }
  const cancellationTombstones = pruneClassroomAlarmCancellationTombstones([
    ...registry.cancellationTombstones,
    ...[...cancellationAdditions.values()].map((addition) => addition.tombstone),
  ], now);
  const deliveredTombstones = pruneClassroomAlarmDeliveryTombstones(
    registry.deliveredTombstones,
    now,
  );
  let jobs = applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    cancellationTombstones,
    now,
  );
  for (const descriptor of incomingDescriptors) {
    const requested = classroomAlarmJobFromDescriptor(descriptor);
    const crossIdentityIdCollision = jobs.some((job) => (
      job.id === requested.id
      && classroomAlarmIdentityKey(job) !== classroomAlarmIdentityKey(requested)
    ));
    // Alarm IDs are intentionally compact (`owner:target`). A project copied
    // on another device can therefore collide with an unrelated project's
    // owner ID; recovery must never replace that unrelated durable job.
    if (crossIdentityIdCollision) continue;
    jobs = recoverClassroomAlarmJob({
      version: 1,
      revision: registry.revision,
      jobs,
      deliveredTombstones,
      cancellationTombstones,
    }, requested, now);
  }
  const pausedByKey = new Map<string, ClassroomAlarmIdentity>();
  for (const descriptor of incomingDescriptors) {
    const authorized = jobs.some((job) => (
      job.deliveryState === "pending"
      && classroomAlarmJobMatchesDescriptor(job, descriptor)
    ));
    if (authorized) continue;
    const identity = {
      sourceProjectId: descriptor.sourceProjectId,
      ownerId: descriptor.ownerId,
      target: descriptor.target,
    } as const;
    pausedByKey.set(classroomAlarmIdentityKey(identity), identity);
  }
  const pausedIdentities = [...pausedByKey.values()];
  const recoveredJobs = incomingDescriptors.flatMap((descriptor) => {
    const recovered = jobs.find((job) => (
      job.deliveryState === "pending"
      && classroomAlarmJobMatchesDescriptor(job, descriptor)
    ));
    if (!recovered || registry.jobs.some((job) => serializedValuesEqual(job, recovered))) return [];
    return [recovered];
  });
  return {
    project: pauseClassroomAlarmIdentitiesInProject(incoming, pausedIdentities, now),
    state: { jobs, deliveredTombstones, cancellationTombstones },
    cancelledIdentities: [...cancellationAdditions.values()].map((addition) => addition.identity),
    cancelledJobs: [...cancellationAdditions.values()].flatMap((addition) => (
      addition.cancelledJob ? [addition.cancelledJob] : []
    )),
    recoveredJobs,
    pausedIdentities,
  };
}

/**
 * Adapts Excalidraw's already-duplicated scene to Classroom Time ownership
 * without invalidating Excalidraw's selected IDs, binding repair, or frames.
 */
export function forkNativeClassroomTimeWidgetDuplicates(
  nextElements: readonly ExcalidrawElement[],
  previousElements: readonly ExcalidrawElement[],
  now = Date.now(),
  createId: () => string = createLocalId,
): ReturnType<typeof forkDuplicatedClassroomTimeWidgets> {
  const previousIds = new Set(previousElements.map((element) => element.id));
  const duplicatedElements = nextElements.filter((element) => !previousIds.has(element.id));
  if (!duplicatedElements.length) {
    return { elements: nextElements, ownerIdMap: {}, elementIdMap: {} };
  }
  const sourceAnchors = new Map<string, ExcalidrawElement>();
  for (const element of previousElements) {
    if (element.isDeleted) continue;
    const metadata = classroomTimeWidgetMetadata(element);
    if (metadata) sourceAnchors.set(metadata.ownerId, element);
  }
  const sourceToDuplicateGroupIds = new Map<string, string>();
  for (const element of duplicatedElements) {
    if (element.isDeleted) continue;
    const metadata = classroomTimeWidgetMetadata(element);
    if (!metadata) continue;
    const source = sourceAnchors.get(metadata.ownerId);
    const ownerGroupIndex = source?.groupIds.indexOf(metadata.ownerId) ?? -1;
    const duplicateGroupId = ownerGroupIndex >= 0
      ? element.groupIds[ownerGroupIndex]
      : element.groupIds[0];
    if (!duplicateGroupId) {
      throw new Error(`Duplicated classroom widget ${metadata.ownerId} has no owner group.`);
    }
    const existing = sourceToDuplicateGroupIds.get(metadata.ownerId);
    if (existing && existing !== duplicateGroupId) {
      throw new Error(`Duplicated classroom widget ${metadata.ownerId} has inconsistent owner groups.`);
    }
    sourceToDuplicateGroupIds.set(metadata.ownerId, duplicateGroupId);
  }
  if (!sourceToDuplicateGroupIds.size) {
    return { elements: nextElements, ownerIdMap: {}, elementIdMap: {} };
  }
  const forked = forkDuplicatedClassroomTimeWidgets(duplicatedElements, {
    sourceToDuplicateGroupIds,
    now,
    createId,
  });
  const byId = new Map(forked.elements.map((element) => [element.id, element]));
  return {
    ...forked,
    elements: nextElements.map((element) => byId.get(element.id) ?? element),
  };
}

function mergeSceneFiles(
  files: BinaryFiles,
  addedFiles: readonly BinaryFileData[],
  orphanedFileIds: readonly FileId[],
): BinaryFiles {
  const merged = { ...files } as BinaryFiles;
  for (const file of addedFiles) merged[file.id] = file;
  for (const fileId of orphanedFileIds) delete merged[fileId];
  return merged;
}

const EMPTY_DEVICE_CLASSROOM_CALENDAR = createClassroomCalendarStoreV1("device");

/** Device-calendar labels exist only in the live editor or an explicit export. */
export function materializeClassroomTimeSceneForDisplay(
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  projectCalendar: ClassroomProjectCalendarStoreV1 | null | undefined,
  deviceCalendar: ClassroomDeviceCalendarStoreV1,
  now = Date.now(),
  createId: () => string = createLocalId,
  boardTheme: "light" | "dark" = "light",
): {
  elements: readonly ExcalidrawElement[];
  files: BinaryFiles;
  addedFiles: readonly BinaryFileData[];
  orphanedFileIds: readonly FileId[];
} {
  const renderContext = classroomTimeRenderContext(
    elements,
    projectCalendar,
    deviceCalendar,
    now,
    boardTheme,
  );
  const reconciled = reconcileClassroomTimeWidgets(elements, {
    now,
    files,
    createId,
    renderContext,
  });
  return {
    elements: reconciled.elements,
    files: mergeSceneFiles(files, reconciled.addedFiles, reconciled.orphanedFileIds),
    addedFiles: reconciled.addedFiles,
    orphanedFileIds: reconciled.orphanedFileIds,
  };
}

export function materializeProjectClassroomTimeWidgets(
  project: ClassroomProject,
  capturedAt: number,
  deviceCalendar: ClassroomDeviceCalendarStoreV1,
  boardTheme: "light" | "dark",
  createId: () => string = createLocalId,
): ClassroomProject {
  let changed = false;
  const scenes = Object.fromEntries(Object.entries(project.scenes).map(([sceneId, scene]) => {
    const source = scene.elements as unknown as readonly ExcalidrawElement[];
    if (!source.some((element) => classroomTimeWidgetMetadata(element))) {
      return [sceneId, scene];
    }
    const materialized = materializeClassroomTimeSceneForDisplay(
      source,
      scene.files as unknown as BinaryFiles,
      project.projectCalendar,
      deviceCalendar,
      capturedAt,
      createId,
      boardTheme,
    );
    changed = true;
    return [sceneId, {
      ...scene,
      elements: materialized.elements as unknown as SerializedScene["elements"],
      files: materialized.files as unknown as SerializedScene["files"],
    }];
  }));
  return changed ? { ...project, scenes } : project;
}

function classroomAlarmNoticeMessage(jobs: readonly ClassroomAlarmJobV1[]): string {
  const labels = [...new Set(jobs.map((job) => job.label.trim()).filter(Boolean))];
  if (!labels.length) return "A classroom timer has finished.";
  if (labels.length === 1) return `${labels[0]} has finished.`;
  if (labels.length === 2) return `${labels[0]} and ${labels[1]} have finished.`;
  return `${labels[0]}, ${labels[1]}, and ${labels.length - 2} more timers have finished.`;
}

export function classroomTimeAlarmNoticeAfterSupersedingJob(
  notice: ClassroomTimeAlarmNotice | null,
  jobId: string,
): ClassroomTimeAlarmNotice | null {
  if (!notice?.jobIds.includes(jobId)) return notice;
  const jobs = notice.jobs.filter((job) => job.id !== jobId);
  if (!jobs.length) return null;
  return {
    jobs,
    jobIds: jobs.map((job) => job.id),
    message: classroomAlarmNoticeMessage(jobs),
    blocked: notice.blocked || jobs.some((job) => job.deliveryState === "blocked"),
    deliveryPending: notice.deliveryPending,
  };
}

export function classroomTimeAlarmNoticeCanDismiss(
  notice: ClassroomTimeAlarmNotice | null,
): notice is ClassroomTimeAlarmNotice {
  return !!notice && !notice.deliveryPending;
}

function classroomAlarmJobMatchesDescriptor(
  job: ClassroomAlarmJobV1,
  descriptor: ClassroomTimeAlarmDescriptor,
): boolean {
  return job.id === descriptor.id
    && job.sourceProjectId === descriptor.sourceProjectId
    && job.ownerId === descriptor.ownerId
    && job.widgetKind === descriptor.widgetKind
    && job.target === descriptor.target
    && job.label === descriptor.label
    && job.deadlineMs === descriptor.deadlineMs
    && job.tone === descriptor.tone
    && job.repeat === descriptor.repeat
    && job.createdAtMs === descriptor.createdAtMs;
}

export function classroomAlarmJobFromDescriptor(
  descriptor: ClassroomTimeAlarmDescriptor,
): ClassroomAlarmJobV1 {
  return createClassroomAlarmJob({
    id: descriptor.id,
    sourceProjectId: descriptor.sourceProjectId,
    ownerId: descriptor.ownerId,
    widgetKind: descriptor.widgetKind,
    target: descriptor.target,
    label: descriptor.label,
    deadlineMs: descriptor.deadlineMs,
    tone: descriptor.tone,
    repeat: descriptor.repeat,
    createdAtMs: descriptor.createdAtMs,
  });
}

function pendingClassroomAlarmJob(
  job: ClassroomAlarmJobV1,
): ClassroomAlarmJobV1 {
  return {
    ...job,
    deliveryState: "pending",
    deliveryStateAtMs: null,
  };
}

export function classroomAlarmTransactionReceiptMatchesProject(
  receipt: ClassroomAlarmTransactionReceiptV1,
  project: ClassroomProject,
): boolean {
  const descriptors = projectClassroomTimeAlarmDescriptors(project);
  return receipt.stagedJobs.length > 0 && receipt.stagedJobs.every((job) => (
    descriptors.some((descriptor) => classroomAlarmJobMatchesDescriptor(job, descriptor))
  ));
}

function classroomAlarmTransactionReceiptHasExactOrNewerPendingAuthority(
  registry: ClassroomAlarmRegistryV1,
  receipt: ClassroomAlarmTransactionReceiptV1,
  nowMs: number,
): boolean {
  const authoritativePending = applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    registry.cancellationTombstones,
    nowMs,
  ).filter((job) => (
    job.deliveryState === "pending"
    && !hasClassroomAlarmDeliveredGeneration(registry, job, nowMs)
  ));
  return receipt.stagedJobs.length > 0 && receipt.stagedJobs.every((staged) => (
    authoritativePending.some((pending) => {
      if (classroomAlarmIdentityKey(pending) !== classroomAlarmIdentityKey(staged)) return false;
      if (classroomAlarmJobMatchesDescriptor(pending, staged)) return true;
      return pending.createdAtMs > staged.createdAtMs
        || (pending.createdAtMs === staged.createdAtMs
          && pending.deadlineMs > staged.deadlineMs);
    })
  ));
}

function classroomAlarmRegistryHasExactOrNewerPendingGeneration(
  registry: ClassroomAlarmRegistryV1,
  descriptor: ClassroomTimeAlarmDescriptor,
  nowMs: number,
): boolean {
  const requested = classroomAlarmJobFromDescriptor(descriptor);
  return applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    registry.cancellationTombstones,
    nowMs,
  ).some((pending) => (
    pending.deliveryState === "pending"
    && !hasClassroomAlarmDeliveredGeneration(registry, pending, nowMs)
    && classroomAlarmIdentityKey(pending) === classroomAlarmIdentityKey(descriptor)
    && (
      classroomAlarmJobMatchesDescriptor(pending, descriptor)
      || pending.createdAtMs > requested.createdAtMs
      || (pending.createdAtMs === requested.createdAtMs
        && pending.deadlineMs > requested.deadlineMs)
    )
  ));
}

export function classroomAlarmIdentitiesForTransactionReceipts(
  receipts: readonly ClassroomAlarmTransactionReceiptV1[],
): readonly ClassroomAlarmIdentity[] {
  return [...new Map(receipts.flatMap((receipt) => receipt.stagedJobs).map((job) => {
    const identity = {
      sourceProjectId: job.sourceProjectId,
      ownerId: job.ownerId,
      target: job.target,
    } as const;
    return [classroomAlarmIdentityKey(identity), identity];
  })).values()];
}

const SUPERSEDED_CLASSROOM_ALARM_WARNING = "A newer classroom timer change was saved in another tab. This tab left its older timer view unchanged; use the newer tab or reload before editing that timer.";

export interface PreparedClassroomAlarmPublication {
  supersededIdentities: readonly ClassroomAlarmIdentity[];
  availability: "ready" | "unavailable";
  project: ClassroomProject;
  receipts: readonly ClassroomAlarmTransactionReceiptV1[];
  deferredReceipts: readonly ClassroomAlarmTransactionReceiptV1[];
  pausedIdentities: readonly ClassroomAlarmIdentity[];
}

export function classroomAlarmRegistryHasNewerPendingGeneration(
  registry: ClassroomAlarmRegistryV1,
  descriptor: ClassroomTimeAlarmDescriptor,
  now = Date.now(),
): boolean {
  return applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    registry.cancellationTombstones,
    now,
  ).some((job) => (
    job.deliveryState === "pending"
    && classroomAlarmIdentityKey(job) === classroomAlarmIdentityKey(descriptor)
    && (
      job.createdAtMs > descriptor.createdAtMs
      || (job.createdAtMs === descriptor.createdAtMs && job.deadlineMs > descriptor.deadlineMs)
    )
  ));
}

/**
 * Project reconciliation is an authority repair, not a generic project-change
 * notification. Avoid advancing the shared async-operation generation when an
 * idle project (for example, the result of native Undo) has no alarm work, or
 * when every running descriptor already has its exact pending authority.
 */
export function classroomTimeAlarmReconciliationNeeded(
  project: ClassroomProject,
  registry: ClassroomAlarmRegistryV1,
  now = Date.now(),
): boolean {
  const descriptors = projectClassroomTimeAlarmDescriptors(project);
  if (!descriptors.length) return false;
  const byIdentity = new Map<string, ClassroomTimeAlarmDescriptor>();
  for (const descriptor of descriptors) {
    const key = classroomAlarmIdentityKey(descriptor);
    const prior = byIdentity.get(key);
    if (
      prior
      && !classroomAlarmJobMatchesDescriptor(classroomAlarmJobFromDescriptor(prior), descriptor)
    ) return true;
    byIdentity.set(key, descriptor);
  }
  return [...byIdentity.values()].some((descriptor) => (
    !registry.jobs.some((job) => (
      job.deliveryState === "pending"
      && classroomAlarmJobMatchesDescriptor(job, descriptor)
    ))
    && !classroomAlarmRegistryHasNewerPendingGeneration(registry, descriptor, now)
  ));
}

/**
 * Prepares alarm authority without making any newly requested job deliverable.
 * Callers must recheck their UI/file fence, synchronously publish `project`,
 * and only then activate every returned receipt. A stale caller must roll the
 * receipts back exactly.
 */
export async function prepareClassroomAlarmPublication(
  incomingProject: ClassroomProject,
  nowMs: number,
  options: {
    resolvePersistedTransactions?: boolean;
    storage?: ClassroomAlarmStorage | null;
  } = {},
): Promise<PreparedClassroomAlarmPublication> {
  const storage = options.storage;
  const receipts: ClassroomAlarmTransactionReceiptV1[] = [];
  const newlyStagedReceipts: ClassroomAlarmTransactionReceiptV1[] = [];
  const pausedByIdentity = new Map<string, ClassroomAlarmIdentity>();
  const pauseJobs = (jobs: readonly ClassroomAlarmJobV1[]) => {
    for (const job of jobs) {
      const identity = {
        sourceProjectId: job.sourceProjectId,
        ownerId: job.ownerId,
        target: job.target,
      } as const;
      pausedByIdentity.set(classroomAlarmIdentityKey(identity), identity);
    }
  };
  const unavailable = async (): Promise<PreparedClassroomAlarmPublication> => {
    let deferredReceipts: readonly ClassroomAlarmTransactionReceiptV1[] = [];
    if (newlyStagedReceipts.length) {
      try {
        const rollback = await rollbackClassroomAlarmPublicationReceiptsDetailed(
          newlyStagedReceipts,
          nowMs,
          storage,
        );
        const unresolved = new Set(rollback.unresolvedTransactionIds);
        deferredReceipts = newlyStagedReceipts.filter((receipt) => (
          unresolved.has(receipt.transactionId)
        ));
      } catch {
        // A surviving stage remains non-deliverable and will be resolved by a
        // later verified registry pass. Never publish a guessed paused state.
        deferredReceipts = [...newlyStagedReceipts];
      }
    }
    return {
      availability: "unavailable",
      project: incomingProject,
      receipts: [],
      deferredReceipts,
      pausedIdentities: [],
      supersededIdentities: [],
    };
  };

  if (options.resolvePersistedTransactions) {
    const initialRegistry = tryReadClassroomAlarmRegistry(storage);
    if (!initialRegistry) return unavailable();
    const persistedReceipts = listStagedClassroomAlarmTransactions(initialRegistry);
    for (const persistedReceipt of persistedReceipts) {
      const currentRegistry = tryReadClassroomAlarmRegistry(storage);
      if (!currentRegistry) return unavailable();
      const exactMatch = matchStagedClassroomAlarmTransaction(
        currentRegistry,
        persistedReceipt.stagedJobs.map(pendingClassroomAlarmJob),
        nowMs,
      );
      if (
        exactMatch?.transactionId === persistedReceipt.transactionId
        && classroomAlarmTransactionReceiptMatchesProject(persistedReceipt, incomingProject)
      ) {
        receipts.push(persistedReceipt);
        continue;
      }
      try {
        const rolledBack = await rollbackClassroomAlarmTransaction(
          persistedReceipt,
          nowMs,
          storage,
        );
        if (rolledBack.readUnavailable) return unavailable();
        if (rolledBack.status !== "persisted") {
          const latest = tryReadClassroomAlarmRegistry(storage);
          if (!latest) return unavailable();
          if (!classroomAlarmTransactionReceiptHasExactOrNewerPendingAuthority(
            latest,
            persistedReceipt,
            nowMs,
          )) pauseJobs(persistedReceipt.stagedJobs);
        }
      } catch {
        const latest = tryReadClassroomAlarmRegistry(storage);
        if (!latest) return unavailable();
        if (!classroomAlarmTransactionReceiptHasExactOrNewerPendingAuthority(
          latest,
          persistedReceipt,
          nowMs,
        )) pauseJobs(persistedReceipt.stagedJobs);
      }
    }
  }

  const descriptorsByIdentity = new Map<string, ClassroomTimeAlarmDescriptor>();
  for (const descriptor of projectClassroomTimeAlarmDescriptors(incomingProject)) {
    const key = classroomAlarmIdentityKey(descriptor);
    const existing = descriptorsByIdentity.get(key);
    if (
      existing
      && !classroomAlarmJobMatchesDescriptor(classroomAlarmJobFromDescriptor(existing), descriptor)
    ) {
      pausedByIdentity.set(key, {
        sourceProjectId: descriptor.sourceProjectId,
        ownerId: descriptor.ownerId,
        target: descriptor.target,
      });
      descriptorsByIdentity.delete(key);
      continue;
    }
    if (!pausedByIdentity.has(key)) descriptorsByIdentity.set(key, descriptor);
  }

  for (const descriptor of descriptorsByIdentity.values()) {
    const requestedJob = classroomAlarmJobFromDescriptor(descriptor);
    const registry = tryReadClassroomAlarmRegistry(storage);
    if (!registry) return unavailable();
    if (classroomAlarmRegistryHasNewerPendingGeneration(registry, descriptor, nowMs)) {
      continue;
    }
    const alreadyPending = registry.jobs.some((job) => (
      job.deliveryState === "pending"
      && classroomAlarmJobMatchesDescriptor(job, descriptor)
    ));
    const alreadyStaged = receipts.some((receipt) => receipt.stagedJobs.some((job) => (
      classroomAlarmJobMatchesDescriptor(job, descriptor)
    )));
    if (alreadyPending || alreadyStaged) continue;

    const identity = {
      sourceProjectId: descriptor.sourceProjectId,
      ownerId: descriptor.ownerId,
      target: descriptor.target,
    } as const;
    const key = classroomAlarmIdentityKey(identity);
    const compactIdCollision = registry.jobs.some((job) => (
      job.id === requestedJob.id
      && classroomAlarmIdentityKey(job) !== key
    ));
    if (
      compactIdCollision
      || isClassroomAlarmJobCancelled(registry, requestedJob, nowMs)
      || hasClassroomAlarmDeliveredGeneration(registry, requestedJob, nowMs)
    ) {
      pausedByIdentity.set(key, identity);
      continue;
    }
    try {
      const staged = await stageRecoveredClassroomAlarmJobs(
        [requestedJob],
        nowMs,
        storage,
      );
      if (staged.readUnavailable) return unavailable();
      if (staged.status !== "persisted" || !staged.receipt) {
        const latest = tryReadClassroomAlarmRegistry(storage);
        if (!latest) return unavailable();
        const exactOrNewerPending = latest.jobs.some((job) => (
          job.deliveryState === "pending"
          && classroomAlarmIdentityKey(job) === key
          && (
            classroomAlarmJobMatchesDescriptor(job, descriptor)
            || classroomAlarmRegistryHasNewerPendingGeneration(latest, descriptor, nowMs)
          )
        ));
        if (exactOrNewerPending) continue;
        const overlappingStage = listStagedClassroomAlarmTransactions(latest).some((receipt) => (
          receipt.stagedJobs.some((job) => classroomAlarmIdentityKey(job) === key)
        ));
        if (overlappingStage) return unavailable();
        pausedByIdentity.set(key, identity);
        continue;
      }
      receipts.push(staged.receipt);
      newlyStagedReceipts.push(staged.receipt);
    } catch {
      const latest = tryReadClassroomAlarmRegistry(storage);
      if (!latest) return unavailable();
      const exactOrNewerPending = latest.jobs.some((job) => (
        job.deliveryState === "pending"
        && classroomAlarmIdentityKey(job) === key
        && (
          classroomAlarmJobMatchesDescriptor(job, descriptor)
          || classroomAlarmRegistryHasNewerPendingGeneration(latest, descriptor, nowMs)
        )
      ));
      if (exactOrNewerPending) continue;
      if (listStagedClassroomAlarmTransactions(latest).some((receipt) => (
        receipt.stagedJobs.some((job) => classroomAlarmIdentityKey(job) === key)
      ))) return unavailable();
      pausedByIdentity.set(key, identity);
    }
  }

  const stagedAsPending = receipts.flatMap((receipt) => (
    receipt.stagedJobs.map(pendingClassroomAlarmJob)
  ));
  const registry = tryReadClassroomAlarmRegistry(storage);
  if (!registry) return unavailable();
  for (const [key, descriptor] of descriptorsByIdentity) {
    if (
      pausedByIdentity.has(key)
      && classroomAlarmRegistryHasExactOrNewerPendingGeneration(registry, descriptor, nowMs)
    ) pausedByIdentity.delete(key);
  }
  let project = pauseUnauthorizedClassroomTimeWidgetsInProject(
    incomingProject,
    { ...registry, jobs: [...registry.jobs, ...stagedAsPending] },
    nowMs,
  );
  if (pausedByIdentity.size) {
    project = pauseClassroomAlarmIdentitiesInProject(
      project,
      [...pausedByIdentity.values()],
      nowMs,
    );
  }
  return {
    availability: "ready",
    project,
    receipts,
    deferredReceipts: [],
    pausedIdentities: [...pausedByIdentity.values()],
    supersededIdentities: newerClassroomAlarmIdentitiesInProject(project, registry, nowMs),
  };
}

export interface ClassroomAlarmPublicationRollbackResult {
  status: "durable" | "failed" | "unavailable";
  unresolvedTransactionIds: readonly string[];
}

export async function rollbackClassroomAlarmPublicationReceiptsDetailed(
  receipts: readonly ClassroomAlarmTransactionReceiptV1[],
  nowMs: number,
  storage?: ClassroomAlarmStorage | null,
  onRefreshedCancellationReceipt?: (
    transactionReceipt: ClassroomAlarmTransactionReceiptV1,
    cancellationReceipt: ClassroomAlarmCancellationReceiptV1,
  ) => void,
): Promise<ClassroomAlarmPublicationRollbackResult> {
  let failed = false;
  let readUnavailable = false;
  const unresolvedTransactionIds = new Set<string>();
  for (const receipt of [...receipts].reverse()) {
    try {
      const result = await rollbackClassroomAlarmTransaction(receipt, nowMs, storage);
      if (result.readUnavailable) {
        readUnavailable = true;
        unresolvedTransactionIds.add(receipt.transactionId);
      } else if (result.status !== "persisted") {
        failed = true;
        unresolvedTransactionIds.add(receipt.transactionId);
      }
      if (result.cancellationReceipt) {
        onRefreshedCancellationReceipt?.(receipt, result.cancellationReceipt);
      }
    } catch {
      failed = true;
      unresolvedTransactionIds.add(receipt.transactionId);
    }
  }
  return {
    status: readUnavailable ? "unavailable" : failed ? "failed" : "durable",
    unresolvedTransactionIds: [...unresolvedTransactionIds],
  };
}

export async function rollbackClassroomAlarmPublicationReceipts(
  receipts: readonly ClassroomAlarmTransactionReceiptV1[],
  nowMs: number,
  storage?: ClassroomAlarmStorage | null,
  onRefreshedCancellationReceipt?: (
    transactionReceipt: ClassroomAlarmTransactionReceiptV1,
    cancellationReceipt: ClassroomAlarmCancellationReceiptV1,
  ) => void,
): Promise<boolean> {
  return (await rollbackClassroomAlarmPublicationReceiptsDetailed(
    receipts,
    nowMs,
    storage,
    onRefreshedCancellationReceipt,
  )).status === "durable";
}

export function pruneResolvedClassroomAlarmTransactionIds(
  trackedTransactionIds: Set<string>,
  registry: ClassroomAlarmRegistryV1,
): void {
  const stagedTransactionIds = new Set(
    listStagedClassroomAlarmTransactions(registry).map(({ transactionId }) => transactionId),
  );
  for (const transactionId of trackedTransactionIds) {
    if (!stagedTransactionIds.has(transactionId)) trackedTransactionIds.delete(transactionId);
  }
}

export function classroomTimeAlarmDescriptorsNeedingTrustedStart(
  previous: readonly ClassroomTimeAlarmDescriptor[],
  next: readonly ClassroomTimeAlarmDescriptor[],
): readonly ClassroomTimeAlarmDescriptor[] {
  const previousByIdentity = new Map(previous.map((descriptor) => [
    classroomAlarmIdentityKey(descriptor),
    descriptor,
  ]));
  return next.filter((descriptor) => {
    const prior = previousByIdentity.get(classroomAlarmIdentityKey(descriptor));
    return !prior || !classroomAlarmJobMatchesDescriptor(
      classroomAlarmJobFromDescriptor(prior),
      descriptor,
    );
  });
}

export function finalizeClassroomTimeSchedulerAlarmReservation(
  project: ClassroomProject,
  descriptors: readonly ClassroomTimeAlarmDescriptor[],
  registry: ClassroomAlarmRegistryV1 | null,
  now = Date.now(),
): { project: ClassroomProject; authorized: boolean } {
  if (!descriptors.length) return { project, authorized: true };
  const authorized = registry !== null && descriptors.every((descriptor) => (
    registry.jobs.some((job) => (
      job.deliveryState === "pending"
      && classroomAlarmJobMatchesDescriptor(job, descriptor)
    ))
  ));
  if (authorized) return { project, authorized: true };
  const identities = [...new Map(descriptors.map((descriptor) => {
    const identity = {
      sourceProjectId: descriptor.sourceProjectId,
      ownerId: descriptor.ownerId,
      target: descriptor.target,
    } as const;
    return [classroomAlarmIdentityKey(identity), identity];
  })).values()];
  return {
    project: pauseClassroomAlarmIdentitiesInProject(project, identities, now),
    authorized: false,
  };
}

export interface ClassroomTimeSchedulerPublicationFence {
  project: ClassroomProject | null;
  activeSceneId: string | null;
  hydrationGeneration: number;
  operationGeneration: number;
  elementContentFingerprint?: string | null;
  elementFingerprint: string | null;
  fileFingerprint: string | null;
}

export function classroomTimeSchedulerPublicationFenceMatches(
  expected: ClassroomTimeSchedulerPublicationFence,
  current: ClassroomTimeSchedulerPublicationFence,
  interactionBlocked = false,
): boolean {
  return !interactionBlocked
    && expected.project === current.project
    && expected.activeSceneId === current.activeSceneId
    && expected.hydrationGeneration === current.hydrationGeneration
    && expected.operationGeneration === current.operationGeneration
    && expected.elementFingerprint === current.elementFingerprint
    && expected.fileFingerprint === current.fileFingerprint;
}

/**
 * Direct widget controls merge into the latest live anchor/project rather
 * than publishing a captured whole-project snapshot. They may therefore
 * tolerate React/autosave replacing the immutable project object, but only
 * while the stable project ID and every scene/content fence still match.
 */
export function classroomTimeControlPublicationFenceMatches(
  expected: ClassroomTimeSchedulerPublicationFence,
  current: ClassroomTimeSchedulerPublicationFence,
  interactionBlocked = false,
): boolean {
  const contentMatches = expected.elementContentFingerprint !== undefined
    && current.elementContentFingerprint !== undefined
    ? expected.elementContentFingerprint === current.elementContentFingerprint
    : expected.elementFingerprint === current.elementFingerprint;
  return !interactionBlocked
    && expected.project?.id === current.project?.id
    && expected.activeSceneId === current.activeSceneId
    && expected.hydrationGeneration === current.hydrationGeneration
    && expected.operationGeneration === current.operationGeneration
    // Excalidraw and the wrapper-owned widget renderer may bump only revision
    // bookkeeping while an alarm storage lock is pending. Direct controls read
    // and merge into the latest live scene, so accept that display-only churn
    // while still rejecting every persisted content change.
    && contentMatches
    && expected.fileFingerprint === current.fileFingerprint;
}

export function pauseClassroomTimeElementsWithoutMatchingAlarmJob(
  elements: readonly ExcalidrawElement[],
  projectId: string,
  registry: ClassroomAlarmRegistryV1 | null,
  now = Date.now(),
  trackedStagedTransactionIds: ReadonlySet<string> = new Set(),
  published: readonly ClassroomTimeAlarmDescriptor[] = [],
): readonly ExcalidrawElement[] {
  const authorityRegistry = registry && projectTrackedStagedClassroomAlarmTransactionsAsPending(
    registry,
    trackedStagedTransactionIds,
    now,
  );
  let changed = false;
  const paused = elements.map((element) => {
    if (element.isDeleted) return element;
    const metadata = classroomTimeWidgetMetadata(element);
    if (!metadata) return element;
    let safeMetadata = metadata;
    for (const descriptor of activeClassroomTimeAlarmDescriptors(projectId, [element])) {
      // A native redraw can arrive in the middle of a storage outage. Keep
      // the exact generation already running in this scene, or an older local
      // view that a verified newer generation has superseded. A new or
      // restored deadline still needs verified alarm authority.
      const scheduled = authorityRegistry ? authorityRegistry.jobs.some((job) => (
        job.deliveryState === "pending"
        && job.id === descriptor.id
        && classroomAlarmJobMatchesDescriptor(job, descriptor)
      )) : published.some((prior) => (
        prior.id === descriptor.id
        && classroomAlarmJobMatchesDescriptor(classroomAlarmJobFromDescriptor(prior), descriptor)
      ));
      const supersededByNewerGeneration = authorityRegistry
        ? classroomAlarmRegistryHasNewerPendingGeneration(authorityRegistry, descriptor, now)
        : false;
      if (!scheduled && !supersededByNewerGeneration) {
        safeMetadata = applyClassroomTimeControl(
          safeMetadata,
          descriptor.target,
          "pause",
          now,
        );
      }
    }
    if (safeMetadata === metadata || serializedValuesEqual(safeMetadata, metadata)) return element;
    changed = true;
    return replaceClassroomTimeMetadata(element, safeMetadata);
  });
  return changed ? paused : elements;
}

export function newerClassroomAlarmIdentitiesInProject(
  project: ClassroomProject,
  registry: ClassroomAlarmRegistryV1,
  now = Date.now(),
): readonly ClassroomAlarmIdentity[] {
  const ownerIds = classroomTimeOwnerIds(project);
  const descriptorsByIdentity = new Map(
    projectClassroomTimeAlarmDescriptors(project).map((descriptor) => (
      [classroomAlarmIdentityKey(descriptor), descriptor] as const
    )),
  );
  const completedByIdentity = new Map(
    projectCompletedClassroomTimeAlarmGenerations(project, now).map((generation) => (
      [classroomAlarmIdentityKey(generation), generation] as const
    )),
  );
  const newerByIdentity = new Map<string, ClassroomAlarmIdentity>();
  const effectiveJobs = applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    registry.cancellationTombstones,
    now,
  );
  for (const job of effectiveJobs) {
    if (job.deliveryState !== "pending"
      || job.sourceProjectId !== project.id
      || !ownerIds.has(job.ownerId)) continue;
    const key = classroomAlarmIdentityKey(job);
    const descriptor = descriptorsByIdentity.get(key);
    // Delivery updates sound history without changing the generation. A
    // completed timer no longer has a running descriptor to prove ownership.
    const completed = completedByIdentity.get(key);
    if (!descriptor && completed
      && completed.createdAtMs === job.createdAtMs
      && completed.deadlineMs === job.deadlineMs) continue;
    // A locally idle owner is an older view of a remote Start just as surely
    // as an earlier running deadline is an older view of an extension. Fence
    // autosave before ordinary PDF/board navigation can publish that idle
    // metadata over the tab that owns the pending alarm.
    if (descriptor && !classroomAlarmRegistryHasNewerPendingGeneration(
      registry,
      descriptor,
      now,
    )) continue;
    newerByIdentity.set(key, {
      sourceProjectId: job.sourceProjectId,
      ownerId: job.ownerId,
      target: job.target,
    });
  }
  return [...newerByIdentity.values()];
}

// Re-read at the write boundary. Storage events can lag behind a registry
// update, and the queued snapshot can predate the currently displayed project.
export function classroomAlarmWriteBlock(
  project: ClassroomProject,
  verificationPending: boolean,
  readRegistry = tryReadClassroomAlarmRegistry,
  readStorageAvailability = classroomAlarmBrowserStorageAvailability,
): "unverified" | "superseded" | null {
  if (!projectHasClassroomAlarmIdentity(project)) return null;
  if (verificationPending) {
    return readStorageAvailability() === "unavailable" ? null : "unverified";
  }
  const registry = readRegistry();
  // Recheck access after the failed registry read. A one-shot property failure
  // that has already recovered remains fenced; only a browser that still
  // cannot expose localStorage at all may save the board without durable alarm
  // authority. A present storage object whose getItem failed stays fenced.
  if (!registry) {
    return readStorageAvailability() === "unavailable" ? null : "unverified";
  }
  return newerClassroomAlarmIdentitiesInProject(project, registry).length ? "superseded" : null;
}

export function exactPublishedClassroomAlarmIdentities(
  project: ClassroomProject,
  jobs: readonly ClassroomAlarmJobV1[],
  registry: ClassroomAlarmRegistryV1,
  now = Date.now(),
): readonly ClassroomAlarmIdentity[] {
  const descriptors = projectClassroomTimeAlarmDescriptors(project);
  const effectiveJobs = applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    registry.cancellationTombstones,
    now,
  );
  const identities = new Map<string, ClassroomAlarmIdentity>();
  for (const job of jobs) {
    const key = classroomAlarmIdentityKey(job);
    if (!descriptors.some((descriptor) => (
      classroomAlarmJobMatchesDescriptor(job, descriptor)
    ))) continue;
    const stillAuthorizedOrSuperseded = effectiveJobs.some((candidate) => (
      candidate.deliveryState === "pending"
      && classroomAlarmIdentityKey(candidate) === key
      && (
        candidate.createdAtMs > job.createdAtMs
        || (candidate.createdAtMs === job.createdAtMs && candidate.deadlineMs >= job.deadlineMs)
      )
    ));
    if (stillAuthorizedOrSuperseded) continue;
    identities.set(key, {
      sourceProjectId: job.sourceProjectId,
      ownerId: job.ownerId,
      target: job.target,
    });
  }
  return [...identities.values()];
}

export function pauseUnauthorizedClassroomTimeWidgetsInProject(
  project: ClassroomProject,
  registry: ClassroomAlarmRegistryV1,
  now = Date.now(),
  trackedStagedTransactionIds: ReadonlySet<string> = new Set(),
): ClassroomProject {
  let changed = false;
  const scenes = Object.fromEntries(Object.entries(project.scenes).map(([sceneId, scene]) => {
    const sourceElements = scene.elements as unknown as readonly ExcalidrawElement[];
    const pausedElements = pauseClassroomTimeElementsWithoutMatchingAlarmJob(
      sourceElements,
      project.id,
      registry,
      now,
      trackedStagedTransactionIds,
    );
    if (pausedElements === sourceElements) return [sceneId, scene];
    const canonical = canonicalizeClassroomTimeWidgetsForPersistence(
      pausedElements,
      scene.files as unknown as BinaryFiles,
      project.projectCalendar,
      now,
      createLocalId,
    );
    changed = true;
    return [sceneId, {
      ...scene,
      elements: canonical.elements as unknown as SerializedScene["elements"],
      files: canonical.files as unknown as SerializedScene["files"],
    }];
  }));
  return changed ? { ...project, scenes, updatedAt: nowIso() } : project;
}

/**
 * Re-serializing a scene during a class switch can regenerate its time labels
 * even without an editor change. Compare only canonical scenes, after private
 * calendar data has been removed. Keep deadlines, widget metadata, geometry,
 * lesson content and files in the comparison.
 */
function onlyTimeDisplayChanged(previous: SerializedScene, next: SerializedScene): boolean {
  if (previous.elements.length !== next.elements.length) return false;
  const elements = next.elements as unknown as readonly ExcalidrawElement[];
  const widgets = new Map<string, ClassroomTimeWidgetMetadataV1["kind"]>();
  const files = { ...next.files };
  for (const [index, element] of elements.entries()) {
    if (element.isDeleted || element.type !== "image" || !element.fileId) continue;
    const widget = classroomTimeWidgetMetadata(element);
    if (!widget) continue;
    const before = previous.elements[index];
    const oldId = before.fileId;
    if (typeof oldId !== "string" || before.id !== element.id || before.isDeleted) return false;
    if (oldId !== element.fileId) {
      // An Auto widget displayed in dark mode can regenerate an identical
      // light shell with a fresh file ID when saved.
      if (widget.appearance.theme !== "auto") return false;
      const oldFile = previous.files[oldId];
      const newFile = next.files[element.fileId];
      if (!oldFile || !newFile || Object.hasOwn(next.files, oldId) || Object.hasOwn(previous.files, element.fileId)
        || oldFile.mimeType !== "image/svg+xml" || newFile.mimeType !== oldFile.mimeType
        || !oldFile.dataURL || oldFile.dataURL !== newFile.dataURL) return false;
      delete files[element.fileId];
      files[oldId] = oldFile;
    }
    widgets.set(widget.ownerId, widget.kind);
  }
  if (!widgets.size) return false;
  const comparable = elements.map((element, index) => {
    if (element.isDeleted || !element.customData?.classroomTimeWidget) return element;
    const ownerId = classroomTimeWidgetOwnerId(element);
    const kind = ownerId && widgets.get(ownerId);
    if (!kind) return element;
    const before = previous.elements[index];
    const role = classroomTimeWidgetRole(element);
    // A calendar can regenerate its shell too, but every calendar label
    // (including event titles) is still part of the stored lesson.
    const timeLabel = kind === "dashboard"
      ? role === "dashboard-clock-primary" || role === "dashboard-clock-secondary"
        || role === "dashboard-timer-primary" || role === "dashboard-pomodoro-primary"
      : (kind !== "calendar" && role === "primary-value")
        || (kind === "clock" && (role === "date" || role === "weekday" || role === "secondary-value"));
    return {
      ...element,
      version: before.version, versionNonce: before.versionNonce, updated: before.updated,
      ...(role === "anchor" ? { fileId: before.fileId } : {}),
      ...(timeLabel ? { text: before.text, originalText: before.originalText } : {}),
    };
  });
  return serializedValuesEqual(previous, { ...next, elements: comparable, files });
}

// Fresh boards omit the grid and background. The first editor snapshot fills
// them in, which must not invalidate another tab's revision of the same board.
// Compare the entire scene and let any explicitly saved settings win, including
// when the teacher resets a custom value to its default.
function onlyBlankBoardDefaultsChanged(previous: SerializedScene, next: SerializedScene): boolean {
  if (previous.pdfPage || previous.elements.length || next.elements.length) return false;
  return serializedValuesEqual(next, {
    ...previous,
    appState: { ...DEFAULT_BOARD_APPEARANCE, openMenu: null, openSidebar: null, ...previous.appState },
  });
}

export function projectWithPendingScene(
  current: ClassroomProject | null,
  pending: PendingScenePersistence,
  clearedSlideOrder: readonly ClassroomSlide[] = [],
): ClassroomProject | null {
  const previousScene = current?.scenes[pending.sceneId];
  if (!current || !previousScene) return null;
  const backgroundSafeElements = canonicalizePdfBackgroundForPersistence(
    previousScene,
    pending.elements as unknown as readonly Record<string, unknown>[],
  ) as unknown as readonly ExcalidrawElement[];
  const detachedElements = detachElementsFromSlideFrames(backgroundSafeElements);
  const classroomSafeScene = canonicalizeClassroomTimeWidgetsForPersistence(
    detachedElements,
    pending.files,
    current.projectCalendar,
  );
  const slideOrder = reconcileSlides(
    pending.sceneId,
    classroomSafeScene.elements,
    slideOrderForBoardClearUndo(current.slideOrder, clearedSlideOrder, pending.sceneId, classroomSafeScene.elements),
  );
  const namedElements = syncSlideFrameNames(classroomSafeScene.elements, slideOrder);
  const scene = serializedSceneFromChange(
    previousScene,
    namedElements,
    pending.appState,
    classroomSafeScene.files,
    pending,
  );
  if (
    serializedValuesEqual(slideOrder, current.slideOrder)
    && (
      serializedValuesEqual(scene, previousScene)
      || onlyBlankBoardDefaultsChanged(previousScene, scene)
      || onlyTimeDisplayChanged(previousScene, scene)
    )
  ) return current;
  return {
    ...current,
    updatedAt: nowIso(),
    scenes: { ...current.scenes, [pending.sceneId]: scene },
    slideOrder,
  };
}

export function createPendingSceneProjectUpdate(
  pending: PendingScenePersistence,
  clearedSlideOrder: readonly ClassroomSlide[] = [],
): (current: ClassroomProject | null) => ClassroomProject | null {
  const capturedSlideOrder = [...clearedSlideOrder];
  const mergedProjects = new WeakMap<ClassroomProject, ClassroomProject | null>();
  return (current) => {
    if (!current) return null;
    // React can replay one queued updater against the same earlier state while
    // rebasing lower-priority edits. Reuse that exact result so autosave's
    // layout effect cannot keep publishing a new project on every replay.
    // Cache by input identity, not just the latest input: A/B/A is a valid rebase.
    if (mergedProjects.has(current)) return mergedProjects.get(current)!;
    const merged = projectWithPendingScene(current, pending, capturedSlideOrder);
    mergedProjects.set(current, merged);
    return merged;
  };
}

export function nativeExcalidrawProject(text: string, maxBytes = MAX_PROJECT_BYTES): ClassroomProject {
  const data = parseBoundedImportJson<Record<string, unknown>>(text, "scene", maxBytes);
  const project = createBlankProject();
  const sceneId = project.activeSceneId;
  project.scenes[sceneId] = sanitizeScene({
    id: sceneId,
    name: "Imported drawing",
    elements: data.elements as readonly Record<string, unknown>[],
    appState: data.appState && typeof data.appState === "object"
      ? data.appState as Record<string, unknown>
      : {},
    files: data.files && typeof data.files === "object"
      ? data.files as Record<string, Record<string, unknown>>
      : {},
  });
  project.title = typeof data.name === "string" ? data.name : "Imported drawing";
  project.titleMode = "custom";
  project.slideOrder = reconcileSlides(
    sceneId,
    project.scenes[sceneId].elements as unknown as ExcalidrawElement[],
    [],
  );
  const sanitized = sanitizeProject(project);
  assertProjectFitsContentBudget(sanitized, {}, maxBytes);
  return sanitized;
}

export default function App() {
  const [project, setProject] = useState<ClassroomProject | null>(null);
  const [activeClass, setActiveClass] = useState<{ block: ClassBlock; projectId: string }>();
  const [projectHydrationRevision, setProjectHydrationRevision] = useState(0);
  const [pdfBytes, setPdfBytes] = useState<Record<PdfDocumentId, Uint8Array>>({});
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [editorRevision, setEditorRevision] = useState(0);
  const [isSceneInputBlocked, setIsSceneInputBlocked] = useState(true);
  const [strokeWidth, setStrokeWidth] = useState(2);
  const [saveStatus, setSaveStatus] = useAutosaveStatus();
  const [activeSlideId, setActiveSlideId] = useState<string | null>(null);
  const [slideRotationTargetId, setSlideRotationTargetId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(100);
  const [busyMessage, setBusyMessage] = useState<string | null>(null);
  const [busyCanCancel, setBusyCanCancel] = useState(false);
  const busyCancelRef = useRef<(() => void) | null>(null);
  const [pendingPdfInsert, setPendingPdfInsert] = useState<PendingPdfInsert | null>(null);
  const [pdfInsertProcessing, setPdfInsertProcessing] = useState(false);
  const [pdfInsertCancelling, setPdfInsertCancelling] = useState(false);
  const [pdfInsertCommitStarted, setPdfInsertCommitStarted] = useState(false);
  const [pdfInsertProgress, setPdfInsertProgress] = useState<PdfInsertOperationProgress | null>(null);
  const pdfInsertOperationGenerationRef = useRef<number | null>(null);
  const submitPdfInsertionRef = useRef<((
    submission: PdfInsertSubmission,
    pendingOverride?: PendingPdfInsert,
  ) => Promise<void>) | null>(null);
  const [pendingPdfAnnotationClear, setPendingPdfAnnotationClear] = useState<PendingPdfAnnotationClear | null>(null);
  const [pdfUndoToast, setPdfUndoToast] = useState<PdfUndoToast | null>(null);
  const [classroomTimeConfirmationToast, setClassroomTimeConfirmationToast] = useState<ClassroomTimeConfirmationToast | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [classroomAlarmStorageWarning, setClassroomAlarmStorageWarning] = useState<"visible" | "dismissed" | null>(null);
  const [alarmReadWarning, setAlarmReadWarning] = useState(false);
  const [autosaveWarning, setAutosaveWarning] = useState<{ message: string; dismissed: boolean } | null>(null);
  const [projectSizeAdvisory, setProjectSizeAdvisory] = useState<{ projectId: string; dismissed: boolean } | null>(null);
  const recordActiveProjectContentSize = useCallback((projectId: string, totalBytes: number, resetDismissal = false) => {
    setProjectSizeAdvisory((current) => {
      if (totalBytes < MAX_PROJECT_BYTES * 0.8) return null;
      if (!resetDismissal && current?.projectId === projectId) return current;
      return { projectId, dismissed: false };
    });
  }, []);
  const reportAutosaveFailure = useCallback((error: unknown, { reannounce = false } = {}) => {
    const message = autosaveFailureMessage(error);
    // Background retries, including the pointer-up on Dismiss, keep the
    // acknowledgement. A failed explicit save attempt needs fresh feedback.
    setAutosaveWarning((current) => !reannounce && current?.message === message
      ? current
      : { message, dismissed: false });
  }, []);
  const [autosaveRecoveryDetail, setAutosaveRecoveryDetail] = useState<string | null>(null);
  const [autosaveRecoveryKind, setAutosaveRecoveryKind] = useState<AutosaveRecoveryKind | null>(null);
  const unreadableTargetRef = useRef<UnreadableAutosaveTarget | null>();
  const libraryItemIdsRef = useRef(new Set<string>());
  const pendingClassroomTimeLibraryTransferRef = useRef<ClassroomTimeLibraryTransferIntent | null>(null);
  const libraryPersistencePromiseRef = useRef<Promise<void>>(Promise.resolve());
  const nativePersonalLibraryDragRef = useRef(false);
  const [initialExcalidrawData, setInitialExcalidrawData] = useState<Promise<{ libraryItems: LibraryItems } | null>>(() => (
    loadLibraryItems()
      .then((libraryItems) => {
        libraryItemIdsRef.current = new Set(libraryItems.map((item) => item.id));
        return { libraryItems };
      })
      .catch((error) => {
        setErrorMessage(`Personal library could not be opened: ${error instanceof Error ? error.message : String(error)}`);
        return null;
      })
  ));
  const [exportOpen, setExportOpen] = useState(false);
  const [pendingVisualPdfFallback, setPendingVisualPdfFallback] = useState<PendingVisualPdfFallback | null>(null);
  const [isRecentProjectsOpen, setIsRecentProjectsOpen] = useState(false);
  const [recentProjectEntries, setRecentProjectEntries] = useState<RecentProjectSummary[] | null>(null);
  const [recentProjectsError, setRecentProjectsError] = useState<string | null>(null);
  const [recentProjectsBusy, setRecentProjectsBusy] = useState(false);
  const recentProjectsBusyRef = useRef(false);
  const recentProjectsReturnFocusRef = useRef<HTMLElement | null>(null);
  const [pendingProjectSwitch, setPendingProjectSwitch] = useState<PendingProjectSwitch | null>(null);
  const [pendingBoardClear, setPendingBoardClear] = useState<{
    projectId: string;
    sceneId: string;
    objectCount: number;
    slideCount: number;
    fingerprint: string;
  } | null>(null);
  const [boardClearProcessing, setBoardClearProcessing] = useState(false);
  const boardClearProcessingRef = useRef(false);
  const boardClearDialogOpenRef = useRef(false);
  boardClearDialogOpenRef.current = pendingBoardClear !== null;
  const clearBoardButtonRef = useRef<HTMLButtonElement>(null);
  const clearedBoardSlidesRef = useRef<readonly ClassroomSlide[]>([]);
  const [pendingPdfCompatibilityImport, setPendingPdfCompatibilityImport] = useState<PendingPdfCompatibilityImport | null>(null);
  const [archiveWorkerReadiness, setArchiveWorkerReadiness] = useState<ProjectArchiveWorkerReadiness | null>(null);
  const [storageReadiness, setStorageReadiness] = useState<StorageReadiness | null>(null);
  const [recoverySnapshots, setRecoverySnapshots] = useState<readonly AutosaveHistorySummary[]>([]);
  const [isRecoveryHistoryOpen, setIsRecoveryHistoryOpen] = useState(false);
  const [recoveryHistoryStatus, setRecoveryHistoryStatus] = useState<RecoveryHistoryStatus | null>(null);
  const [recoveryHistoryUnreadable, setRecoveryHistoryUnreadable] = useState(false);
  const [damagedRecoverySnapshotIds, setDamagedRecoverySnapshotIds] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const recoveryHistoryReturnFocusRef = useRef<HTMLElement | null>(null);
  const [dismissedRecoverySnapshotId, setDismissedRecoverySnapshotId] = useState<string | null>(null);
  const [localReadinessDismissed, setLocalReadinessDismissed] = useState(false);
  const [localReadinessBusy, setLocalReadinessBusy] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isProjectFindOpen, setIsProjectFindOpen] = useState(false);
  const [isSizePositionOpen, setIsSizePositionOpen] = useState(false);
  const [screenshots, setScreenshots] = useState<StoredScreenshot[]>([]);
  const [isScreenshotLibraryLoading, setIsScreenshotLibraryLoading] = useState(true);
  const [isScreenshotCaptureActive, setIsScreenshotCaptureActive] = useState(false);
  const [isScreenshotBusy, setIsScreenshotBusy] = useState(false);
  const [presentation, setPresentation] = useState<PresentationState | null>(null);
  const presentationRef = useRef<PresentationState | null>(presentation);
  presentationRef.current = presentation;
  const stopPresentationRef = useRef<(() => void) | null>(null);
  const presentationReturnFocusRef = useRef<HTMLElement | null>(null);
  const presentationReturnFocusWasTriggerRef = useRef(false);
  const presentationFocusRestoreFrameRef = useRef<number | null>(null);
  const [isShortcutHelpOpen, setIsShortcutHelpOpen] = useState(false);
  const shortcutHelpReturnFocusRef = useRef<HTMLElement | null>(null);
  const openShortcutHelp = useCallback((returnFocusTarget?: HTMLElement | null) => {
    shortcutHelpReturnFocusRef.current = returnFocusTarget
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setIsShortcutHelpOpen(true);
  }, []);
  const [isCleanFullscreen, setIsCleanFullscreen] = useState(false);
  const isCleanFullscreenRef = useRef(isCleanFullscreen);
  isCleanFullscreenRef.current = isCleanFullscreen;
  const [isNativeZenMode, setIsNativeZenMode] = useState(false);
  const nativeZenModeRef = useRef(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [workspaceMode, setWorkspaceMode] = useState<WorkspaceMode>("board");
  const workspaceModeRef = useRef<WorkspaceMode>(workspaceMode);
  workspaceModeRef.current = workspaceMode;
  const [isSlideRailVisible, setIsSlideRailVisible] = useState(true);
  const [pdfRailWidth, setPdfRailWidth] = useState(PDF_RAIL_DEFAULT_WIDTH);
  const [isPdfRailVisible, setIsPdfRailVisible] = useState(true);
  const [isPdfToolbarVisible, setIsPdfToolbarVisible] = useState(true);
  const [areSlideFramesVisible, setAreSlideFramesVisible] = useState(true);
  const [isSlideFrameDrawingActive, setIsSlideFrameDrawingActive] = useState(false);
  const [isNavigationVisible, setIsNavigationVisible] = useState(true);
  const [featurePreferences, setFeaturePreferences] = useState(readFeaturePreferences);
  const [pdfPreferences, setPdfPreferences] = useState(readPdfPreferences);
  const [classroomTimePreferences, setClassroomTimePreferences] = useState(readClassroomTimePreferences);
  const [deviceClassroomCalendar, setDeviceClassroomCalendar] = useState(readDeviceClassroomCalendar);
  const [themePreference, setThemePreferenceState] = useState(readThemePreference);
  const [prefersDarkTheme, setPrefersDarkTheme] = useState(systemPrefersDark);
  const [darkPdfPreviewUrls, setDarkPdfPreviewUrls] = useState<Record<string, string>>({});
  const [darkPdfDisplayRevision, setDarkPdfDisplayRevision] = useState(0);
  const editorTheme = useMemo(
    () => resolvedTheme(themePreference, prefersDarkTheme),
    [prefersDarkTheme, themePreference],
  );
  const featurePreferencesRef = useRef(featurePreferences);
  featurePreferencesRef.current = featurePreferences;
  const pdfPreferencesRef = useRef(pdfPreferences);
  pdfPreferencesRef.current = pdfPreferences;
  const classroomTimePreferencesRef = useRef(classroomTimePreferences);
  classroomTimePreferencesRef.current = classroomTimePreferences;
  const deviceClassroomCalendarRef = useRef(deviceClassroomCalendar);
  deviceClassroomCalendarRef.current = deviceClassroomCalendar;
  const applyingEditorPreferencesRef = useRef<Pick<
    FeaturePreferences,
    "penOnly" | "showGrid" | "snapToObjects"
  > | null>(null);
  const editorThemeRef = useRef(editorTheme);
  editorThemeRef.current = editorTheme;
  const isFooterVisible = featurePreferences.footer;
  const [equationEditor, setEquationEditor] = useState<EquationEditorState | null>(null);
  const [mermaidEditor, setMermaidEditor] = useState<MermaidEditorState | null>(null);
  const [isMathToolsOpen, setIsMathToolsOpen] = useState(false);
  const [calculatorLoaded, setCalculatorLoaded] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [classroomTimeDialog, setClassroomTimeDialog] = useState<ClassroomTimeDialogState | null>(null);
  const [selectedClassroomTime, setSelectedClassroomTime] = useState<SelectedClassroomTimeWidget | null>(null);
  const [presentationClassroomTimeSelection, setPresentationClassroomTimeSelection] = useState<
    PresentationClassroomTimeSelection | null
  >(null);
  const [classroomTimeActiveTarget, setClassroomTimeActiveTarget] = useState<ClassroomTimeOverlayTarget>("timer");
  const [classroomTimeNowMs, setClassroomTimeNowMs] = useState(Date.now);
  const [classroomTimeAlarmNotice, setClassroomTimeAlarmNotice] = useState<ClassroomTimeAlarmNotice | null>(null);
  const classroomTimeAlarmNoticeRef = useRef(classroomTimeAlarmNotice);
  classroomTimeAlarmNoticeRef.current = classroomTimeAlarmNotice;
  const [isGeoGonOpen, setIsGeoGonOpen] = useState(false);
  const [mathToolEdit, setMathToolEdit] = useState<MathToolEdit | null>(null);
  const mathToolsLauncherRef = useRef<HTMLButtonElement | null>(null);
  const [mathInteraction, setMathInteraction] = useState<MathInteractionState | null>(null);
  const [isLassoActive, setIsLassoActive] = useState(false);
  const [isBucketFillActive, setIsBucketFillActive] = useState(false);
  const [lassoGeometryFactory, setLassoGeometryFactory] = useState<
    ((elements: readonly ExcalidrawElement[]) => LassoGeometrySnapshot) | null
  >(null);
  const [lassoInitialSelection, setLassoInitialSelection] = useState<LassoInitialSelection | null>(null);
  const [probabilitySelection, setProbabilitySelection] = useState<ProbabilitySelectionSummary | null>(null);
  const [isProbabilitySpinning, setIsProbabilitySpinning] = useState(false);
  const [spinnerPointerAnimations, setSpinnerPointerAnimations] = useState<SpinnerPointerAnimation[]>([]);
  const pendingSlideFrameActionRef = useRef<PendingSlideFrameAction | null>(null);
  const pendingSlideRotationActionRef = useRef<PendingSlideRotationAction | null>(null);
  const slideRotationReturnFocusRef = useRef<HTMLElement | null>(null);
  const setFeaturePreference = useCallback((key: FeaturePreferenceKey, enabled: boolean) => {
    if (key === "slides" && !enabled) {
      pendingSlideFrameActionRef.current = null;
      pendingSlideRotationActionRef.current = null;
      setSlideRotationTargetId(null);
    }
    if (featurePreferencesRef.current[key] === enabled) return;
    const next = persistFeaturePreference(featurePreferencesRef.current, key, enabled);
    featurePreferencesRef.current = next;
    setFeaturePreferences(next);
  }, []);
  const setThemePreference = useCallback((preference: ThemePreference) => {
    setThemePreferenceState(persistThemePreference(preference));
  }, []);
  const setPdfPreference = useCallback((key: PdfPreferenceKey, enabled: boolean) => {
    const result = persistPdfPreference(pdfPreferencesRef.current, key, enabled);
    pdfPreferencesRef.current = result.preferences;
    setPdfPreferences(result.preferences);
    if (result.status === "rolled-back") {
      setErrorMessage("PDF settings could not be saved on this device. The previous setting was kept.");
    }
  }, []);
  const restorePdfPreferences = useCallback(() => {
    const result = restoreDefaultPdfPreferences(pdfPreferencesRef.current);
    pdfPreferencesRef.current = result.preferences;
    setPdfPreferences(result.preferences);
    if (result.status === "rolled-back") {
      setErrorMessage("PDF settings could not be restored on this device. The previous settings were kept.");
    }
  }, []);
  const toggleFooterPreference = useCallback(() => {
    const next = persistFeaturePreference(
      featurePreferencesRef.current,
      "footer",
      !featurePreferencesRef.current.footer,
    );
    featurePreferencesRef.current = next;
    setFeaturePreferences(next);
  }, []);
  const restoreFeaturePreferences = useCallback(() => {
    const defaults = { ...DEFAULT_FEATURE_PREFERENCES };
    // Claim the editor-state transition synchronously. A rapid second setting
    // change can otherwise make Excalidraw emit its previous pen/grid/snapping
    // snapshot before the React effect below applies the restored defaults.
    applyingEditorPreferencesRef.current = {
      penOnly: defaults.penOnly,
      showGrid: defaults.showGrid,
      snapToObjects: defaults.snapToObjects,
    };
    persistFeaturePreferences(defaults);
    persistThemePreference(DEFAULT_THEME_PREFERENCE);
    featurePreferencesRef.current = defaults;
    setFeaturePreferences(defaults);
    setThemePreferenceState(DEFAULT_THEME_PREFERENCE);
  }, []);
  useEffect(() => subscribeToFeaturePreferences((nextPreferences) => {
    if (!nextPreferences.slides) {
      pendingSlideFrameActionRef.current = null;
      pendingSlideRotationActionRef.current = null;
      setSlideRotationTargetId(null);
    }
    applyingEditorPreferencesRef.current = {
      penOnly: nextPreferences.penOnly,
      showGrid: nextPreferences.showGrid,
      snapToObjects: nextPreferences.snapToObjects,
    };
    featurePreferencesRef.current = nextPreferences;
    setFeaturePreferences(nextPreferences);
  }), []);
  useEffect(() => subscribeToPdfPreferences((nextPreferences) => {
    pdfPreferencesRef.current = nextPreferences;
    setPdfPreferences(nextPreferences);
  }), []);
  useEffect(() => subscribeToClassroomTimePreferences((nextPreferences) => {
    classroomTimePreferencesRef.current = nextPreferences;
    setClassroomTimePreferences(nextPreferences);
  }), []);
  useEffect(() => subscribeToDeviceClassroomCalendar((nextCalendar) => {
    deviceClassroomCalendarRef.current = nextCalendar;
    setDeviceClassroomCalendar(nextCalendar);
  }), []);
  useEffect(() => subscribeToThemePreference(setThemePreferenceState), []);
  useEffect(() => subscribeToSystemTheme(setPrefersDarkTheme), []);
  useEffect(() => {
    if (presentation || featurePreferences.obsCaptureArea) setClassroomTimeDialog(null);
  }, [featurePreferences.obsCaptureArea, presentation]);
  useEffect(() => {
    if (!api) return;
    const appState = api.getAppState();
    const preferences = featurePreferencesRef.current;
    if (
      appState.penMode === preferences.penOnly
      && appState.gridModeEnabled === preferences.showGrid
      && appState.objectsSnapModeEnabled === preferences.snapToObjects
    ) {
      applyingEditorPreferencesRef.current = null;
      return;
    }
    applyingEditorPreferencesRef.current = {
      penOnly: preferences.penOnly,
      showGrid: preferences.showGrid,
      snapToObjects: preferences.snapToObjects,
    };
    api.updateScene({
      appState: {
        penMode: preferences.penOnly,
        penDetected: true,
        gridModeEnabled: preferences.showGrid,
        objectsSnapModeEnabled: preferences.snapToObjects,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }, [
    api,
    featurePreferences.penOnly,
    featurePreferences.showGrid,
    featurePreferences.snapToObjects,
  ]);
  const inputRef = useRef<HTMLInputElement>(null);
  const recentProjectFileInputRef = useRef<HTMLInputElement>(null);
  const pdfOpenInputRef = useRef<HTMLInputElement>(null);
  const pdfInsertInputRef = useRef<HTMLInputElement>(null);
  const pdfInsertTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pdfPageActionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const pendingPdfUndoRef = useRef<PendingPdfUndo | null>(null);
  const pdfUndoTimerRef = useRef<number | null>(null);
  const pdfUndoTokenRef = useRef(0);
  const libraryInputRef = useRef<HTMLInputElement>(null);
  const insertTriggerRef = useRef<HTMLButtonElement>(null);
  const exportOptionsTriggerRef = useRef<HTMLButtonElement>(null);
  const projectFindTriggerRef = useRef<HTMLButtonElement>(null);
  const presentationTriggerRef = useRef<HTMLButtonElement>(null);
  const slideRailShowButtonRef = useRef<HTMLButtonElement>(null);
  const pdfRailShowButtonRef = useRef<HTMLButtonElement>(null);
  const pdfSharedZoomRef = useRef<number | null>(null);
  const pdfActiveToolRef = useRef<{
    projectId: string;
    tool: PdfActiveTool;
  } | null>(null);
  const supersededClassroomAlarmIdentityKeysRef = useRef(new Set<string>());
  useEffect(() => {
    pdfSharedZoomRef.current = null;
    pdfActiveToolRef.current = null;
  }, [project?.id]);
  const shellRef = useRef<HTMLDivElement>(null);
  const editorHostRef = useRef<HTMLDivElement>(null);
  const safeClipboardReadGuardRef = useRef(false);
  const classroomTimeTickFenceRef = useRef<ClassroomTimeTickFence[]>([]);
  const classroomTimeAlarmAuthorityFenceRef = useRef<ClassroomTimeTickFence[]>([]);
  const classroomTimePointerActiveRef = useRef(false);
  const classroomTimeSchedulerRunningRef = useRef(false);
  const classroomTimeAsyncOperationGenerationRef = useRef(0);
  const pendingAlarmReadRef = useRef(false);
  const deferredStartupAlarmsRef = useRef<{
    fileOpenGeneration: number;
    descriptors: readonly ClassroomTimeAlarmDescriptor[];
  } | null>(null);
  const deferAlarmRead = useCallback(() => {
    if (pendingAlarmReadRef.current) return;
    pendingAlarmReadRef.current = true;
    setAlarmReadWarning(true);
  }, []);
  const pendingClassroomTimeControlRef = useRef<ClassroomTimeSchedulerPublicationFence | null>(null);
  const pendingMinuteAdjustmentsRef = useRef<PendingMinuteAdjustments | null>(null);
  const classroomTimeStagedTransactionIdsRef = useRef(new Set<string>());
  const classroomTimeSchedulerIndexRef = useRef<ClassroomTimeSchedulerIndex>(
    createClassroomTimeSchedulerIndex(null),
  );
  const classroomTimeOverlayNeedsTicksRef = useRef(false);
  const classroomTimeClaimantIdRef = useRef(`classroom-time-${createLocalId()}`);
  const classroomTimeClipboardRestoreTimerRef = useRef<number | null>(null);
  const classroomTimeConfirmationToastTokenRef = useRef(0);
  const classroomTimeConfirmationToastRef = useRef<ClassroomTimeConfirmationToast | null>(null);
  const classroomTimeConfirmationToastCleanupRef = useRef<(() => void) | null>(null);
  const showClassroomTimeConfirmationToast = useCallback((message: string) => {
    classroomTimeConfirmationToastCleanupRef.current?.();
    const toast = {
      token: ++classroomTimeConfirmationToastTokenRef.current,
      message,
    };
    classroomTimeConfirmationToastCleanupRef.current = scheduleClassroomTimeConfirmationToast(
      toast,
      classroomTimeConfirmationToastRef,
      setClassroomTimeConfirmationToast,
    );
  }, []);
  useEffect(() => () => {
    classroomTimeConfirmationToastCleanupRef.current?.();
    classroomTimeConfirmationToastCleanupRef.current = null;
    classroomTimeConfirmationToastRef.current = null;
  }, []);
  const finalizePendingPdfUndo = useCallback(() => {
    const pending = pendingPdfUndoRef.current;
    pendingPdfUndoRef.current = null;
    if (pdfUndoTimerRef.current !== null) {
      window.clearTimeout(pdfUndoTimerRef.current);
      pdfUndoTimerRef.current = null;
    }
    if (pending) {
      setPdfUndoToast((current) => current?.token === pending.token ? null : current);
    }
  }, []);
  useEffect(() => {
    const expirePendingUndo = () => {
      const pending = pendingPdfUndoRef.current;
      if (pending && Date.now() >= pending.transaction.expiresAt) {
        finalizePendingPdfUndo();
      }
    };
    document.addEventListener("visibilitychange", expirePendingUndo);
    window.addEventListener("focus", expirePendingUndo);
    return () => {
      document.removeEventListener("visibilitychange", expirePendingUndo);
      window.removeEventListener("focus", expirePendingUndo);
      const timer = pdfUndoTimerRef.current;
      if (timer !== null) window.clearTimeout(timer);
      pdfUndoTimerRef.current = null;
      pendingPdfUndoRef.current = null;
    };
  }, [finalizePendingPdfUndo]);
  const projectRef = useRef<ClassroomProject | null>(project);
  const pdfBytesRef = useRef<Record<PdfDocumentId, Uint8Array>>(pdfBytes);
  const retryArchiveWorkerReadiness = useCallback(async () => {
    setLocalReadinessDismissed(false);
    setLocalReadinessBusy(true);
    try {
      const { preflightProjectArchiveWorker } = await import("./lib/project-archive-client");
      setArchiveWorkerReadiness(await preflightProjectArchiveWorker());
    } catch (error) {
      setArchiveWorkerReadiness({
        available: false,
        message: error instanceof Error && error.message
          ? error.message
          : "The project archive worker could not be checked.",
      });
    } finally {
      setLocalReadinessBusy(false);
    }
  }, []);
  const requestLocalStorageProtection = useCallback(async () => {
    setLocalReadinessDismissed(false);
    setLocalReadinessBusy(true);
    try {
      const { requestDurableStorage } = await import("./lib/storage-readiness");
      setStorageReadiness(await requestDurableStorage());
    } catch (error) {
      setStorageReadiness({
        durableStorage: "unavailable",
        quotaBytes: null,
        usageBytes: null,
        availableBytes: null,
        requiredBytes: 0,
        hasRequiredCapacity: null,
        advisory: error instanceof Error && error.message
          ? error.message
          : "Durable local storage could not be requested.",
      });
    } finally {
      setLocalReadinessBusy(false);
    }
  }, []);
  const assessAdditionalStorage = useCallback(async (
    requiredBytes: number,
    signal?: AbortSignal,
  ) => {
    const { assessStorageReadiness } = await import("./lib/storage-readiness");
    const readiness = await assessStorageReadiness({ requiredBytes, signal });
    setStorageReadiness(readiness);
    if (readiness.hasRequiredCapacity === false) {
      const availableMiB = readiness.availableBytes === null
        ? "unknown"
        : `${Math.max(0, Math.floor(readiness.availableBytes / (1024 * 1024)))} MiB`;
      const requiredMiB = Math.ceil(requiredBytes / (1024 * 1024));
      throw new Error(
        `This operation needs about ${requiredMiB} MiB of additional local storage, but the browser reports ${availableMiB} available. Download a backup and free browser storage before trying again.`,
      );
    }
    return readiness;
  }, []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    void import("./lib/project-archive-client")
      .then(({ preflightProjectArchiveWorker }) => preflightProjectArchiveWorker(controller.signal))
      .then((readiness) => {
        if (active) setArchiveWorkerReadiness(readiness);
      })
      .catch((error) => {
        if (!active || isAbortLikeError(error)) return;
        setArchiveWorkerReadiness({
          available: false,
          message: error instanceof Error && error.message
            ? error.message
            : "The project archive worker could not be checked.",
        });
      });
    void import("./lib/storage-readiness")
      .then(({ assessStorageReadiness }) => assessStorageReadiness())
      .then((readiness) => {
        if (active) setStorageReadiness(readiness);
      })
      .catch((error) => {
        if (!active) return;
        // Storage readiness is advisory. If its optional startup chunk cannot
        // be loaded (for example, a first offline visit with an incomplete
        // browser cache), keep the editor usable and surface the conservative
        // backup warning instead of leaving an unhandled rejection behind.
        setStorageReadiness({
          durableStorage: "unavailable",
          quotaBytes: null,
          usageBytes: null,
          availableBytes: null,
          requiredBytes: 0,
          hasRequiredCapacity: null,
          advisory: error instanceof Error && error.message
            ? error.message
            : "Durable local storage could not be checked.",
        });
      });
    void import("./lib/autosave-history")
      .then(({ listAutosaveHistorySnapshots }) => listAutosaveHistorySnapshots())
      .then((entries) => {
        if (active) {
          setRecoverySnapshots(entries);
          setRecoveryHistoryUnreadable(false);
        }
      })
      .catch(() => {
        // A damaged history store must never stop the current autosave from
        // opening. A later explicit project switch surfaces the actionable
        // integrity error before replacing the current board.
        if (active) setRecoveryHistoryUnreadable(true);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);
  const currentSceneRef = useRef<SerializedScene | null>(null);
  const activeSceneIdRef = useRef<string | null>(null);
  // The React project/active-scene refs can advance before Excalidraw has
  // synchronously hydrated the replacement scene. Keep the scene represented
  // by the live imperative API separate so a rapid follow-up transition never
  // captures the outgoing PDF into the incoming Board (or vice versa).
  const hydratedSceneIdRef = useRef<string | null>(null);
  // A per-mount ID prevents imported user files from colliding with the one
  // transient active-page raster that is removed from saves and exports.
  const darkPdfActiveFileIdRef = useRef(
    `patterdraw-dark-pdf-${createLocalId()}` as FileId,
  );
  const darkPdfPreviewCacheRef = useRef(new Map<string, BinaryFileData>());
  const darkPdfThumbnailCacheRef = useRef(
    new Map<string, DarkPdfThumbnailCacheEntry<DataURL>>(),
  );
  const darkPdfDisplayFileIdsRef = useRef(new Map<string, FileId>());
  const darkPdfPreviewErrorsRef = useRef(new Set<string>());
  const transientDarkPdfFileIdsRef = useRef(new Set<string>([darkPdfActiveFileIdRef.current]));
  const darkPdfPreviewGenerationRef = useRef(0);
  const suspendDarkPdfDisplayRef = useRef(false);
  const darkPdfRenderControllersRef = useRef(new Set<AbortController>());
  const retireActiveDarkPdfDisplayFile = useCallback(() => {
    if (!api) return false;
    return retireDarkPdfDisplayFile(api, darkPdfActiveFileIdRef.current);
  }, [api]);
  const getActivePdfDisplayFile = useCallback(async (
    scene: SerializedScene,
    preview: {
      darkTreatment: boolean;
      sharpen: boolean;
      theme: PdfPagePreviewTheme;
    },
    signal?: AbortSignal,
  ): Promise<BinaryFileData | null> => {
    const workspace = scene.pdfPage;
    const background = workspace
      ? scene.elements.find((element) => element.id === workspace.backgroundElementId)
      : undefined;
    const lightFileId = typeof background?.fileId === "string" ? background.fileId : null;
    const lightFile = lightFileId
      ? scene.files[lightFileId] as Record<string, unknown> | undefined
      : undefined;
    const lightDataUrl = typeof lightFile?.dataURL === "string" ? lightFile.dataURL : null;
    const sourceBytes = workspace ? pdfBytesRef.current[workspace.documentId] : undefined;
    const immutableSha256 = workspace
      ? projectRef.current?.pdfDocuments[workspace.documentId]?.sha256
      : undefined;
    if (!workspace || !lightFileId || !lightDataUrl || !sourceBytes || !immutableSha256) {
      return Promise.reject(new Error("The original PDF page is unavailable."));
    }
    const canonicalDimensions = await getPdfRasterDimensions(lightDataUrl);
    const viewRotation = getPdfPageViewRotation(workspace);
    const display = getPdfPageDisplayGeometry(workspace);
    const effectiveRotation = getPdfPageEffectiveRotation(workspace);
    const canonicalDisplayDimensions = viewRotation === 90 || viewRotation === 270
      ? { width: canonicalDimensions.height, height: canonicalDimensions.width }
      : canonicalDimensions;
    const sharpTarget = getActivePdfPagePreviewTarget({
      displayWidth: display.width,
      displayHeight: display.height,
      effectiveRotation,
    });
    const dimensions = preview.sharpen
      ? { width: sharpTarget.width, height: sharpTarget.height }
      : fitPdfRasterDimensions(canonicalDisplayDimensions);
    if (
      !preview.darkTreatment
      && (!preview.sharpen
        || !shouldRenderLightPdfPageRefinement(canonicalDisplayDimensions, dimensions))
    ) return null;

    const cacheKey = pdfPagePreviewCacheKey(projectRef.current, scene, {
      ...dimensions,
      deviceTier: sharpTarget.deviceTier,
      quality: preview.sharpen ? sharpTarget.quality : "canonical",
      theme: preview.theme,
    });
    if (!cacheKey) throw new Error("The original PDF page is unavailable.");
    const cached = darkPdfPreviewCacheRef.current.get(cacheKey);
    if (cached) return cached;

    // Retain at most the active full-resolution raster. Rail previews have a
    // separate bounded cache, while scene navigation replaces this entry.
    darkPdfPreviewCacheRef.current.clear();
    const dataURL = preview.darkTreatment
      ? await renderDarkPdfPreview({
          bytes: sourceBytes,
          immutableSha256,
          pageIndex: workspace.pageIndex,
          viewRotation,
          ...dimensions,
          signal,
        })
      : (await renderLightPdfPagePreview({
          bytes: sourceBytes,
          immutableSha256,
          pageIndex: workspace.pageIndex,
          effectiveRotation,
          sourceRotation: workspace.rotation,
          viewRotation,
          ...dimensions,
          signal,
        })).dataURL;
    const file: BinaryFileData = {
      id: darkPdfActiveFileIdRef.current,
      // Excalidraw applies an additional image-preservation filter to PNGs
      // before its dark canvas filter. A custom dark raster already
      // compensates its picture regions, so opt out via the SVG MIME path.
      // Light refinements keep the normal PNG path and native theme behavior.
      mimeType: preview.darkTreatment ? "image/svg+xml" : "image/png",
      dataURL,
      created: Date.now(),
    };
    if (!signal?.aborted) darkPdfPreviewCacheRef.current.set(cacheKey, file);
    return file;
  }, []);
  const getDarkPdfThumbnailUrl = useCallback(async (
    scene: SerializedScene,
    signal?: AbortSignal,
  ): Promise<DataURL> => {
    const workspace = scene.pdfPage;
    const background = workspace
      ? scene.elements.find((element) => element.id === workspace.backgroundElementId)
      : undefined;
    const lightFileId = typeof background?.fileId === "string" ? background.fileId : null;
    const sourceBytes = workspace ? pdfBytesRef.current[workspace.documentId] : undefined;
    const immutableSha256 = workspace
      ? projectRef.current?.pdfDocuments[workspace.documentId]?.sha256
      : undefined;
    if (!workspace || !lightFileId || !sourceBytes || !immutableSha256) {
      throw new Error("The original PDF page is unavailable.");
    }
    const cacheKey = darkPdfThumbnailCacheKey(projectRef.current, scene);
    if (!cacheKey) throw new Error("The original PDF page is unavailable.");
    const cached = darkPdfThumbnailCacheRef.current.get(cacheKey);
    if (cached) {
      // Refresh insertion order so recently revisited pages survive the cap.
      darkPdfThumbnailCacheRef.current.delete(cacheKey);
      darkPdfThumbnailCacheRef.current.set(cacheKey, cached);
      return cached.dataURL;
    }

    const display = getPdfPageDisplayGeometry(workspace);
    const { width, height } = fitPdfRasterDimensions({
      width: Math.max(1, Math.ceil(display.width)),
      height: Math.max(1, Math.ceil(display.height)),
    }, undefined, 256);
    const dataURL = await renderDarkPdfPreview({
      bytes: sourceBytes,
      immutableSha256,
      pageIndex: workspace.pageIndex,
      viewRotation: getPdfPageViewRotation(workspace),
      width,
      height,
      signal,
    });
    if (!signal?.aborted) {
      storeDarkPdfThumbnail(
        darkPdfThumbnailCacheRef.current,
        cacheKey,
        { dataURL, sceneId: scene.id },
        MAX_DARK_PDF_THUMBNAILS,
      );
    }
    return dataURL;
  }, []);
  // Excalidraw can emit its initial blank scene after the API is ready but
  // before the asynchronously loaded classroom project reaches the editor.
  // Treat that window as a scene switch so the blank scene cannot overwrite
  // the stored project during startup.
  const switchingSceneRef = useRef(true);
  // React project metadata can publish before the imperative Excalidraw scene
  // replacement settles. Block editor input for that short transition so a
  // fast first mark cannot land on the outgoing scene and then be silently
  // overwritten, and wrapper tools cannot reject a gesture halfway through.
  const sceneInputBlockedRef = useRef(true);
  const sceneHydrationGenerationRef = useRef(0);
  const sceneHydrationOuterFrameRef = useRef<number | null>(null);
  const sceneHydrationInnerFrameRef = useRef<number | null>(null);
  // Excalidraw echoes wrapper-owned hydration through onChange. Keep the
  // normalized incoming scene as a baseline so a real edit made between the
  // two hydration paints can be replayed instead of being dropped.
  const sceneHydrationBaselineRef = useRef<SceneHydrationBaseline | null>(null);
  const bufferedHydrationChangeRef = useRef<PendingScenePersistence | null>(null);
  // File/PDF opens are latest-intent operations. Abort the previous parser
  // when possible and always suppress its result when it eventually resolves
  // (older importPdf versions may not consume the signal yet).
  const fileOpenGenerationRef = useRef(0);
  const fileOpenAbortControllerRef = useRef<AbortController | null>(null);
  const pdfExportAbortControllerRef = useRef<AbortController | null>(null);
  const startupAutosaveAbortControllerRef = useRef<AbortController | null>(null);
  const autosaveSuspensionGenerationRef = useRef<number | null>(null);
  const pendingFrameIdRef = useRef<string | null>(null);
  const pendingProjectSearchTargetRef = useRef<PendingProjectSearchTarget | null>(null);
  const pendingPresentationTransitionRef = useRef<PendingPresentationTransition | null>(null);
  const fullscreenIntentRef = useRef<{
    kind: "manual" | "presentation" | "clean";
    entered: boolean;
  } | null>(null);
  const pendingCreatedFrameIdRef = useRef<string | null>(null);
  const slideFramesVisibleRef = useRef(true);
  const slideFrameDrawingActiveRef = useRef(false);
  const slideQuickDrawEnabledRef = useRef(false);
  const slideFrameAspectRatioRef = useRef<SlideFrameAspectRatio>("freeform");
  const slideFrameGestureRef = useRef<SlideFrameGesture | null>(null);
  const slideDetachmentFrameRef = useRef(0);
  const frameDragPreviewRef = useRef<HTMLDivElement>(null);
  const presentationInkStartElementIdsRef = useRef<{
    elementIds: ReadonlySet<string>;
    sceneId: string;
    generation: number;
  } | null>(null);
  const presentationInkFrameRef = useRef<number | null>(null);
  const presentationInkGenerationRef = useRef(0);
  const activeToolTypeRef = useRef<string | null>(null);
  const roughnessBeforeLineRef = useRef<number | null>(null);
  const focusAfterMathToolsRef = useRef<"editor" | "trigger" | null>(null);
  const nativeImageExportOpenRef = useRef(false);
  const preparingNativeImageExportRef = useRef(false);
  const nativeImageExportRequestGenerationRef = useRef(0);
  const libraryOpenRef = useRef(false);
  const nativeCanvasSearchOpenRef = useRef(false);
  const lastLibraryTabRef = useRef<LibrarySidebarTab>(PERSONAL_LIBRARY_SIDEBAR_TAB);
  const screenshotsRef = useRef<StoredScreenshot[]>([]);
  const screenshotPersistenceQueueRef = useRef<Promise<void>>(Promise.resolve());
  const screenshotBusyOwnerRef = useRef(0);
  const sceneOperationMountedRef = useRef(true);
  const sceneOperationControllersRef = useRef(new Set<AbortController>());
  const sceneOperationBusyRef = useRef(new Set<SceneOperation>());
  const pendingMathRenderRef = useRef<SceneOperation | null>(null);
  const restoreExportOptionsFocusRef = useRef(false);
  const probabilityRandomizingRef = useRef(false);
  const probabilityOperationRef = useRef<SceneOperation | null>(null);
  const lassoActiveRef = useRef(false);
  const bucketFillActiveRef = useRef(false);
  const preparedLassoSelectionRef = useRef<LassoInitialSelection | null>(null);
  useLayoutEffect(() => {
    const guard = installSafeClipboardReadGuard(() => {
      // Menu Paste starts reading before either native image insertion or
      // onPaste sees the payload. A round trip to this page is a new load.
      const projectId = projectRef.current?.id;
      const sceneId = hydratedSceneIdRef.current;
      const generation = sceneHydrationGenerationRef.current;
      return () => !!projectId && !!sceneId && sceneOperationMountedRef.current
        && !switchingSceneRef.current && generation === sceneHydrationGenerationRef.current
        && projectId === projectRef.current?.id && sceneId === hydratedSceneIdRef.current
        && sceneId === projectRef.current?.activeSceneId;
    }, () => setErrorMessage("The clipboard could not be read. Use Ctrl/⌘+V to paste directly."));
    safeClipboardReadGuardRef.current = guard.installed;
    return () => {
      safeClipboardReadGuardRef.current = false;
      guard.restore();
    };
  }, []);
  const resetTransientPointerTools = useCallback(() => {
    preparedLassoSelectionRef.current = null;
    lassoActiveRef.current = false;
    bucketFillActiveRef.current = false;
    setIsLassoActive(false);
    setIsBucketFillActive(false);
  }, []);
  const autosaveSnapshotRef = useRef<LoadedClassroomProject | null>(null);
  const autosaveDirtyRef = useRef(false);
  // A failed write is stronger than the ordinary dirty flag: a later React
  // commit or an exit-flush dedupe must not accidentally make the browser
  // believe it is safe to leave. This is deliberately a ref-only guard. It
  // does not claim that an async IndexedDB write can finish during unload;
  // it only keeps the native unload warning until a later save succeeds.
  const autosaveNeedsUnloadWarningRef = useRef(false);
  const autosaveSavingRef = useRef(false);
  const autosaveSuspendedRef = useRef(false);
  const autosaveUrgentRef = useRef(false);
  const autosaveContentBytesRef = useRef(0);
  const autosaveLastDurationMsRef = useRef(0);
  // A page that is being torn down may emit a final transient empty scene
  // from Excalidraw. Do not let that teardown notification become a new
  // autosave after the next page has already started loading this project.
  const autosavePageExitRef = useRef(false);
  const autosaveExitFlushQueuedRef = useRef(false);
  // Identify the latest snapshot already queued by an exit flush. React can
  // commit the same project state after pagehide (for example when a pending
  // scene persistence update lands); that render must not turn the queued
  // snapshot dirty again. A different project/pdf tuple is genuine new work.
  const autosaveExitFlushSnapshotRef = useRef<LoadedClassroomProject | null>(null);
  // The latest snapshot covered by saveAutosave, including a write queued
  // behind an older transaction. Keep it through completion so a delayed
  // React commit of that same tuple cannot mark it dirty again; a genuinely
  // newer project/pdf tuple clears the token.
  const autosaveCoveredSnapshotRef = useRef<LoadedClassroomProject | null>(null);
  // Keep the startup save barrier closed until the first scene hydration has
  // settled. A valid loaded project has no write to perform, but Excalidraw
  // can still emit a late scene update while it mounts; reporting "Saved
  // locally" before that update is committed lets page-exit handling race the
  // just-loaded state.
  const autosaveStartupReadyRef = useRef(false);
  const skipNextAutosaveEffectRef = useRef(false);
  const autosaveTimerRef = useRef<number | null>(null);
  const autosaveLastQueuedAtRef = useRef(0);
  const autosaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingScenePersistenceRef = useRef<PendingScenePersistence | null>(null);
  // Native cancellation leaves newElement set. Exempt only that stroke from
  // deferred saves; every subsequent native ID still waits for its release.
  const interruptedFreehandElementIdRef = useRef<string | null>(null);
  const scenePersistenceTimerRef = useRef<number | null>(null);
  projectRef.current = project;
  pdfBytesRef.current = pdfBytes;
  const renderedClassroomTimeSchedulerIndex = useMemo(
    () => createClassroomTimeSchedulerIndex(project),
    [project],
  );
  useLayoutEffect(() => {
    classroomTimeSchedulerIndexRef.current = renderedClassroomTimeSchedulerIndex;
  }, [renderedClassroomTimeSchedulerIndex]);
  const abortSceneOperations = useCallback((clearBusy = false) => {
    for (const controller of sceneOperationControllersRef.current) controller.abort();
    sceneOperationControllersRef.current.clear();
    pendingMathRenderRef.current = null;
    if (clearBusy && sceneOperationBusyRef.current.size > 0) {
      sceneOperationBusyRef.current.clear();
      setBusyMessage(null);
      setIsScreenshotBusy(false);
      screenshotBusyOwnerRef.current += 1;
    }
    if (clearBusy && probabilityOperationRef.current) {
      probabilityOperationRef.current = null;
      probabilityRandomizingRef.current = false;
      setIsProbabilitySpinning(false);
      setSpinnerPointerAnimations([]);
    }
  }, []);
  const beginSceneOperation = useCallback((): SceneOperation | null => {
    const projectId = projectRef.current?.id;
    const sceneId = hydratedSceneIdRef.current;
    if (
      !projectId
      || !sceneId
      || switchingSceneRef.current
      || projectRef.current?.activeSceneId !== sceneId
    ) return null;
    const controller = new AbortController();
    sceneOperationControllersRef.current.add(controller);
    return {
      controller,
      hydrationGeneration: sceneHydrationGenerationRef.current,
      projectId,
      sceneId,
      signal: controller.signal,
    };
  }, []);
  const isCurrentSceneOperation = useCallback((operation: SceneOperation | null): operation is SceneOperation => {
    if (
      !operation
      || operation.signal.aborted
      || !sceneOperationMountedRef.current
      || switchingSceneRef.current
      || projectRef.current?.activeSceneId !== hydratedSceneIdRef.current
    ) return false;
    return sceneOperationIsCurrent(operation, {
      cancelled: false,
      hydrationGeneration: sceneHydrationGenerationRef.current,
      projectId: projectRef.current?.id || "",
      sceneId: hydratedSceneIdRef.current || "",
    });
  }, []);
  const beginClassroomTimeAsyncOperation = useCallback((): ClassroomTimeSchedulerPublicationFence | null => {
    const operationGeneration = ++classroomTimeAsyncOperationGenerationRef.current;
    const currentProject = projectRef.current;
    const activeSceneId = hydratedSceneIdRef.current;
    if (
      !api
      || !currentProject
      || !activeSceneId
      || switchingSceneRef.current
      || currentProject.activeSceneId !== activeSceneId
    ) return null;
    const signature = classroomTimeOperationSceneSignature(
      currentProject.scenes[activeSceneId],
      api.getSceneElementsIncludingDeleted(),
      api.getFiles(),
      transientDarkPdfFileIdsRef.current,
    );
    return {
      project: currentProject,
      activeSceneId,
      hydrationGeneration: sceneHydrationGenerationRef.current,
      operationGeneration,
      ...signature,
    };
  }, [api]);
  const isCurrentClassroomTimeAsyncOperation = useCallback((
    expected: ClassroomTimeSchedulerPublicationFence | null,
    allowEquivalentProjectForDirectControl = false,
  ): expected is ClassroomTimeSchedulerPublicationFence => {
    if (!api || !expected || !sceneOperationMountedRef.current) return false;
    const activeSceneId = hydratedSceneIdRef.current;
    const currentProject = projectRef.current;
    const signature = activeSceneId
      ? classroomTimeOperationSceneSignature(
        currentProject?.scenes[activeSceneId],
        api.getSceneElementsIncludingDeleted(),
        api.getFiles(),
        transientDarkPdfFileIdsRef.current,
      )
      : { elementFingerprint: null, fileFingerprint: null };
    const currentFence: ClassroomTimeSchedulerPublicationFence = {
      project: currentProject,
      activeSceneId,
      hydrationGeneration: sceneHydrationGenerationRef.current,
      operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
      ...signature,
    };
    return (allowEquivalentProjectForDirectControl
      ? classroomTimeControlPublicationFenceMatches
      : classroomTimeSchedulerPublicationFenceMatches)(
      expected,
      currentFence,
      switchingSceneRef.current,
    );
  }, [api]);
  const finishSceneOperation = useCallback((operation: SceneOperation | null) => {
    if (!operation) return;
    sceneOperationControllersRef.current.delete(operation.controller);
  }, []);
  const cancelSceneHydrationFrames = useCallback(() => {
    if (sceneHydrationOuterFrameRef.current !== null) {
      window.cancelAnimationFrame(sceneHydrationOuterFrameRef.current);
      sceneHydrationOuterFrameRef.current = null;
    }
    if (sceneHydrationInnerFrameRef.current !== null) {
      window.cancelAnimationFrame(sceneHydrationInnerFrameRef.current);
      sceneHydrationInnerFrameRef.current = null;
    }
  }, []);
  const cancelFileOpenOperations = useCallback((clearUi = false) => {
    classroomTimeAsyncOperationGenerationRef.current += 1;
    fileOpenGenerationRef.current += 1;
    fileOpenAbortControllerRef.current?.abort();
    fileOpenAbortControllerRef.current = null;
    startupAutosaveAbortControllerRef.current?.abort();
    startupAutosaveAbortControllerRef.current = null;
    pdfInsertOperationGenerationRef.current = null;
    if (!clearUi) return;
    busyCancelRef.current = null;
    setBusyCanCancel(false);
    setBusyMessage(null);
    setPendingPdfInsert(null);
    setPdfInsertProcessing(false);
    setPdfInsertCancelling(false);
    setPdfInsertProgress(null);
  }, []);
  const beginFileOpenOperation = useCallback((): FileOpenOperation => {
    classroomTimeAsyncOperationGenerationRef.current += 1;
    abortSceneOperations(true);
    startupAutosaveAbortControllerRef.current?.abort();
    startupAutosaveAbortControllerRef.current = null;
    fileOpenAbortControllerRef.current?.abort();
    // A superseded archive restore may have paused autosave while awaiting
    // its replacement write. Reopen that guard for the next intent; protected
    // recovery mode has no owner generation and remains paused.
    if (autosaveSuspensionGenerationRef.current !== null) {
      autosaveSuspendedRef.current = false;
      autosaveSuspensionGenerationRef.current = null;
    }
    const controller = new AbortController();
    fileOpenAbortControllerRef.current = controller;
    const operation = {
      generation: fileOpenGenerationRef.current + 1,
      signal: controller.signal,
    };
    fileOpenGenerationRef.current = operation.generation;
    return operation;
  }, [abortSceneOperations]);
  const isCurrentFileOpenOperation = useCallback((operation: FileOpenOperation) => (
    fileOpenGenerationRef.current === operation.generation
    && fileOpenAbortControllerRef.current?.signal === operation.signal
    && !operation.signal.aborted
  ), []);
  const beginSceneHydration = useCallback(() => {
    // Excalidraw history is scene-local. Retain this sidecar only for the
    // matching live history; recovery snapshots cover navigation/reload.
    clearedBoardSlidesRef.current = [];
    classroomTimeAsyncOperationGenerationRef.current += 1;
    // Wrapper pointer overlays belong to the currently hydrated editor scene.
    // Unmount them before replacing Excalidraw state so their visible controls
    // and any armed pointer gesture cannot leak into the incoming scene/page.
    resetTransientPointerTools();
    setSelectedClassroomTime(null);
    setClassroomTimeDialog(null);
    classroomTimePointerActiveRef.current = false;
    classroomTimeTickFenceRef.current = [];
    abortSceneOperations(true);
    // A new scene supersedes any buffered edit from the outgoing hydration
    // window. Preserve it as ordinary pending scene work so navigation cannot
    // discard a real pointer/keyboard edit that arrived just before the
    // switch boundary.
    const adopted = preservePendingScenePersistence(
      pendingScenePersistenceRef.current,
      bufferedHydrationChangeRef.current,
    );
    pendingScenePersistenceRef.current = adopted.pending;
    bufferedHydrationChangeRef.current = adopted.buffered;
    sceneHydrationBaselineRef.current = null;
    sceneInputBlockedRef.current = true;
    setIsSceneInputBlocked(true);
    // Do this while the outgoing dark background still references the
    // transient file, allowing Excalidraw to evict its decoded full-page image.
    retireActiveDarkPdfDisplayFile();
    // The outgoing scene's display ID is no longer valid once hydration clears
    // the live file map. Never let a later editor change reapply that missing
    // transient ID before the incoming dark render has completed.
    darkPdfDisplayFileIdsRef.current.clear();
    cancelSceneHydrationFrames();
    switchingSceneRef.current = true;
    sceneHydrationGenerationRef.current += 1;
    if (presentationInkFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationInkFrameRef.current);
      presentationInkFrameRef.current = null;
    }
    presentationInkStartElementIdsRef.current = null;
    presentationInkGenerationRef.current += 1;
    darkPdfPreviewGenerationRef.current += 1;
    for (const controller of darkPdfRenderControllersRef.current) controller.abort();
    darkPdfRenderControllersRef.current.clear();
    return sceneHydrationGenerationRef.current;
  }, [
    abortSceneOperations,
    cancelSceneHydrationFrames,
    resetTransientPointerTools,
    retireActiveDarkPdfDisplayFile,
  ]);
  useEffect(() => {
    sceneOperationMountedRef.current = true;
    return () => {
      sceneOperationMountedRef.current = false;
      abortSceneOperations();
      sceneHydrationGenerationRef.current += 1;
      darkPdfPreviewGenerationRef.current += 1;
      fileOpenGenerationRef.current += 1;
      fileOpenAbortControllerRef.current?.abort();
      fileOpenAbortControllerRef.current = null;
      pdfExportAbortControllerRef.current?.abort();
      pdfExportAbortControllerRef.current = null;
      busyCancelRef.current = null;
      startupAutosaveAbortControllerRef.current?.abort();
      startupAutosaveAbortControllerRef.current = null;
      presentationInkGenerationRef.current += 1;
      presentationInkStartElementIdsRef.current = null;
      if (presentationInkFrameRef.current !== null) {
        window.cancelAnimationFrame(presentationInkFrameRef.current);
        presentationInkFrameRef.current = null;
      }
      sceneHydrationBaselineRef.current = null;
      bufferedHydrationChangeRef.current = null;
      for (const controller of darkPdfRenderControllersRef.current) controller.abort();
      darkPdfRenderControllersRef.current.clear();
      cancelSceneHydrationFrames();
    };
  }, [abortSceneOperations, cancelSceneHydrationFrames]);
  useEffect(() => () => {
    window.cancelAnimationFrame(slideDetachmentFrameRef.current);
  }, []);
  const closeExportDialog = useCallback(() => setExportOpen(false), []);
  const shouldRestoreExportDialogFocus = useCallback(
    () => !nativeImageExportOpenRef.current,
    [],
  );
  const exportDialogRef = useModalDialog<HTMLElement>({
    onClose: closeExportDialog,
    open: exportOpen,
    restoreFocus: shouldRestoreExportDialogFocus,
    returnFocusRef: exportOptionsTriggerRef,
  });
  const commitPendingScenePersistence = useCallback((deferActiveFreehand = false) => {
    const adopted = preservePendingScenePersistence(
      pendingScenePersistenceRef.current,
      bufferedHydrationChangeRef.current,
    );
    pendingScenePersistenceRef.current = preserveDeletedForPendingPdfUndo(
      adopted.pending,
      pendingPdfAnnotationClearTransaction(pendingPdfUndoRef.current)?.pages,
    );
    bufferedHydrationChangeRef.current = adopted.buffered;
    if (scenePersistenceTimerRef.current !== null) {
      window.clearTimeout(scenePersistenceTimerRef.current);
      scenePersistenceTimerRef.current = null;
    }
    const pending = pendingScenePersistenceRef.current;
    if (!pending) return projectRef.current;
    // Full-scene validation/serialization is expensive on ink-heavy boards.
    // Keep the latest native points in the pending slot while the pen is down;
    // pointer release and explicit save/navigation/exit paths still commit it.
    if (deferActiveFreehand && shouldDeferFreehandPersistence(
      pending.appState,
      interruptedFreehandElementIdRef.current,
    )) {
      return projectRef.current;
    }
    pendingScenePersistenceRef.current = null;
    const baseProject = projectRef.current;
    const mergePendingScene = createPendingSceneProjectUpdate(pending, clearedBoardSlidesRef.current);
    const nextProject = mergePendingScene(baseProject);
    if (!nextProject) return baseProject;
    if (nextProject === baseProject) {
      if (
        !autosaveSuspendedRef.current
        && !autosaveDirtyRef.current
        && !autosaveSavingRef.current
        && autosaveStartupReadyRef.current
      ) setSaveStatus("saved");
      return baseProject;
    }
    projectRef.current = nextProject;
    const nextSnapshot = {
      project: nextProject,
      pdfBytes: pdfBytesRef.current,
    };
    autosaveSnapshotRef.current = nextSnapshot;
    const sameQueuedExitSnapshot = autosaveSnapshotsMatch(
      autosaveExitFlushSnapshotRef.current,
      nextSnapshot.project,
      nextSnapshot.pdfBytes,
    );
    if (!sameQueuedExitSnapshot) {
      autosaveCoveredSnapshotRef.current = null;
      autosaveExitFlushSnapshotRef.current = null;
      autosaveExitFlushQueuedRef.current = false;
      autosaveDirtyRef.current = true;
      if (autosaveSavingRef.current) autosaveUrgentRef.current = true;
    }
    setProject((current) => {
      if (current === baseProject) return nextProject;
      const mergedProject = mergePendingScene(current);
      if (!mergedProject) return current;
      projectRef.current = mergedProject;
      const mergedSnapshot = {
        project: mergedProject,
        pdfBytes: pdfBytesRef.current,
      };
      autosaveSnapshotRef.current = mergedSnapshot;
      const sameQueuedMergedSnapshot = autosaveSnapshotsMatch(
        autosaveExitFlushSnapshotRef.current,
        mergedSnapshot.project,
        mergedSnapshot.pdfBytes,
      );
      if (!sameQueuedMergedSnapshot) {
        autosaveCoveredSnapshotRef.current = null;
        autosaveExitFlushSnapshotRef.current = null;
        autosaveExitFlushQueuedRef.current = false;
        autosaveDirtyRef.current = true;
        if (autosaveSavingRef.current) autosaveUrgentRef.current = true;
      }
      return mergedProject;
    });
    return nextProject;
  }, []);
  const stageProjectMutationForAutosave = useCallback((nextProject: ClassroomProject) => {
    projectRef.current = nextProject;
    const nextSchedulerIndex = createClassroomTimeSchedulerIndex(nextProject);
    classroomTimeSchedulerIndexRef.current = nextSchedulerIndex;
    const nextSnapshot = {
      project: nextProject,
      pdfBytes: pdfBytesRef.current,
    };
    autosaveSnapshotRef.current = nextSnapshot;
    const sameQueuedExitSnapshot = autosaveSnapshotsMatch(
      autosaveExitFlushSnapshotRef.current,
      nextSnapshot.project,
      nextSnapshot.pdfBytes,
    );
    if (!sameQueuedExitSnapshot) {
      autosaveCoveredSnapshotRef.current = null;
      autosaveExitFlushSnapshotRef.current = null;
      autosaveExitFlushQueuedRef.current = false;
      autosaveDirtyRef.current = true;
      if (autosaveSavingRef.current) autosaveUrgentRef.current = true;
    }
    if (!autosaveSuspendedRef.current) setSaveStatus("saving");
    setProject(nextProject);
    return nextProject;
  }, []);
  const commitLiveScenePersistence = useCallback((sceneId: string, preserveDeleted = false) => {
    const committed = commitPendingScenePersistence();
    const liveSceneId = hydratedSceneIdRef.current;
    if (
      !api
      || switchingSceneRef.current
      || !committed
      || liveSceneId !== sceneId
    ) return committed;
    const scene = committed.scenes[sceneId];
    if (!scene) return committed;
    // Destructive controls can run before Excalidraw's debounced onChange
    // reaches pendingScenePersistenceRef. Capture the editor synchronously,
    // but send it through the same canonicalization, slide detachment,
    // serialization, and file filtering pipeline as an ordinary scene edit.
    pendingScenePersistenceRef.current = {
      sceneId,
      // Destructive wrapper transactions must retain Excalidraw tombstones:
      // they can still own local files and are part of safe annotation undo.
      elements: api.getSceneElementsIncludingDeleted(),
      appState: api.getAppState(),
      files: persistentFilesForScene(
        scene,
        api.getFiles(),
        transientDarkPdfFileIdsRef.current,
      ),
      preserveDeleted,
    };
    return commitPendingScenePersistence();
  }, [api, commitPendingScenePersistence]);
  const commitCurrentLiveScenePersistence = useCallback(() => (
    commitLiveScenePersistence(
      hydratedSceneIdRef.current
        || activeSceneIdRef.current
        || projectRef.current?.activeSceneId
        || "",
    )
  ), [commitLiveScenePersistence]);
  const queueScenePersistence = useCallback((pending: PendingScenePersistence) => {
    pendingScenePersistenceRef.current = pending;
    // A resize can produce an editor notification with no document changes.
    // Keep the last write error visible until an actual edit or retry starts.
    if (!autosaveSuspendedRef.current) setSaveStatus((current) => current === "error" ? current : "saving");
    if (scenePersistenceTimerRef.current !== null) {
      window.clearTimeout(scenePersistenceTimerRef.current);
    }
    scenePersistenceTimerRef.current = window.setTimeout(
      () => commitPendingScenePersistence(true),
      SCENE_PERSISTENCE_DELAY_MS,
    );
  }, [commitPendingScenePersistence]);
  const recordMeasuredAutosave = useCallback((snapshot: LoadedClassroomProject, bytes: number) => {
    if (projectRef.current?.id === snapshot.project.id
      && autosaveSnapshotsMatch(autosaveSnapshotRef.current, snapshot.project, snapshot.pdfBytes)) {
      recordActiveProjectContentSize(snapshot.project.id, bytes);
    }
  }, [recordActiveProjectContentSize]);

  const pauseAutosaveForConflict = useCallback((error: AutosaveConflictError) => {
    // Both ordinary saves and atomic PDF commits can be the first write to
    // discover that another tab has saved. Keep the live board available for
    // download and require explicit recovery before any automatic retry.
    autosaveSuspendedRef.current = true;
    autosaveSuspensionGenerationRef.current = null;
    autosaveNeedsUnloadWarningRef.current = true;
    setSaveStatus("error");
    setAutosaveRecoveryKind("conflict");
    setAutosaveRecoveryDetail(error.message);
    setAutosaveWarning(null);
    setErrorMessage(null);
  }, []);

  const alarmWriteFenced = useCallback((candidate: ClassroomProject) => (
    projectRef.current?.id === candidate.id && (
      supersededClassroomAlarmIdentityKeysRef.current.size > 0
      || (pendingAlarmReadRef.current && projectClassroomTimeAlarmDescriptors(candidate).length > 0)
    )
  ), []);

  const assertAlarmWriteAuthority = useCallback((candidate: ClassroomProject) => {
    const current = candidate.id === projectRef.current?.id;
    const block = current && supersededClassroomAlarmIdentityKeysRef.current.size
      ? "superseded"
      : classroomAlarmWriteBlock(candidate, current && pendingAlarmReadRef.current);
    if (block === "unverified") {
      if (current) deferAlarmRead();
      throw new Error("Cannot verify classroom alarms while device storage is unavailable. Try again when storage is available.");
    }
    if (block === "superseded") {
      if (current) setErrorMessage(SUPERSEDED_CLASSROOM_ALARM_WARNING);
      throw new Error(SUPERSEDED_CLASSROOM_ALARM_WARNING);
    }
  }, [deferAlarmRead]);

  const flushAutosave = useCallback((urgent = false, queueBehindActive = false) => {
    if (autosaveSuspendedRef.current) return;
    // A different tab owns a newer timer generation than this project view.
    // Do not let any later drawing or reconciliation update publish the stale
    // timer snapshot over that tab's autosave; reload or a verified local
    // timer control must resolve every marked identity first.
    if (autosaveSnapshotRef.current && alarmWriteFenced(autosaveSnapshotRef.current.project)) return;
    if (urgent) autosaveUrgentRef.current = true;
    const snapshot = autosaveSnapshotRef.current;
    if (!snapshot || !autosaveDirtyRef.current) return;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    // Keep at most one write in flight. Edits made while it runs remain in
    // autosaveSnapshotRef and replace one another, so a slow device never
    // accumulates an ordinary queue of complete project snapshots. A page-exit
    // flush is the one exception: enqueue the newest snapshot immediately
    // behind the active IndexedDB transaction instead of relying on a timer
    // that may never run after the document is torn down.
    const sameCoveredSnapshot = autosaveSnapshotsMatch(
      autosaveCoveredSnapshotRef.current,
      snapshot.project,
      snapshot.pdfBytes,
    );
    if (sameCoveredSnapshot) {
      // A late React commit or urgent interaction timer can re-mark the tuple
      // that is already queued or was just committed. It is covered by that
      // write; only a different snapshot may be queued behind it.
      autosaveDirtyRef.current = false;
      autosaveUrgentRef.current = false;
      return;
    }
    if (autosaveSavingRef.current) {
      // Ordinary text-entry flushes only mark the current save for an
      // immediate follow-up. Page-exit/visibility flushes opt into queuing a
      // second snapshot behind the active transaction because their timers
      // may never run after the document is torn down.
      if (!queueBehindActive) return;
    }
    const elapsed = Date.now() - autosaveLastQueuedAtRef.current;
    const cooldown = getAutosaveCooldownMs(
      autosaveContentBytesRef.current,
      autosaveLastDurationMsRef.current,
    );
    if (
      !autosaveSavingRef.current
      && !urgent
      && autosaveLastQueuedAtRef.current > 0
      && elapsed < cooldown
    ) {
      autosaveTimerRef.current = window.setTimeout(
        () => flushAutosave(),
        cooldown - elapsed,
      );
      return;
    }

    autosaveDirtyRef.current = false;
    autosaveSavingRef.current = true;
    autosaveUrgentRef.current = false;
    autosaveLastQueuedAtRef.current = Date.now();
    autosaveCoveredSnapshotRef.current = snapshot;
    setSaveStatus("saving");
    const saveStartedAt = performance.now();
    const queuedSave = saveAutosave(
      snapshot.project,
      snapshot.pdfBytes,
      {
        prepared: true,
        precommitGuard: () => {
          // A local timer control can publish another generation while this
          // older ordinary save is waiting for IndexedDB. Reject the captured
          // tuple, but do not misclassify the tab itself as stale when the
          // current dirty tuple owns the exact verified registry generation.
          // The replacement still goes through its own fresh precommit guard.
          const current = snapshot.project.id === projectRef.current?.id;
          const registry = tryReadClassroomAlarmRegistry();
          const block = current && supersededClassroomAlarmIdentityKeysRef.current.size
            ? "superseded"
            : classroomAlarmWriteBlock(
              snapshot.project,
              current && pendingAlarmReadRef.current,
              () => registry,
            );
          if (block === "superseded") {
            const latest = autosaveSnapshotRef.current;
            const latestReplacesCaptured = !!latest
              && latest.project.id === snapshot.project.id
              && projectRef.current === latest.project
              && pdfBytesRef.current === latest.pdfBytes
              && !autosaveSnapshotsMatch(latest, snapshot.project, snapshot.pdfBytes);
            const latestHasVerifiedAuthority = latestReplacesCaptured
              && (
                autosaveDirtyRef.current
                || autosaveSnapshotsMatch(
                  autosaveCoveredSnapshotRef.current,
                  latest.project,
                  latest.pdfBytes,
                )
              )
              && !pendingAlarmReadRef.current
              && supersededClassroomAlarmIdentityKeysRef.current.size === 0
              && classroomAlarmWriteBlock(latest.project, false, () => registry) === null;
            if (latestHasVerifiedAuthority) {
              throw new ObsoleteQueuedClassroomAlarmAutosaveError();
            }
          }
          assertAlarmWriteAuthority(snapshot.project);
        },
        onContentMeasured: (bytes) => recordMeasuredAutosave(snapshot, bytes),
      },
    ).then((contentSize) => {
      autosaveContentBytesRef.current = contentSize.totalBytes;
    }).finally(() => {
      autosaveLastDurationMsRef.current = Math.max(
        0,
        performance.now() - saveStartedAt,
      );
    });
    autosaveQueueRef.current = queuedSave;
    queuedSave.then(
      () => {
        if (autosaveQueueRef.current !== queuedSave) return;
        autosaveSavingRef.current = false;
        setAutosaveWarning(null);
        // Excalidraw can emit the initial scene update while this save is in
        // flight. queueScenePersistence marks the status as saving but waits
        // briefly before committing the scene, so checking only
        // autosaveDirtyRef here could briefly report "Saved locally" with a
        // stale snapshot still queued. Commit it now and keep the follow-up
        // write on the same autosave path.
        if (pendingScenePersistenceRef.current) {
          commitPendingScenePersistence(true);
          if (pendingScenePersistenceRef.current) {
            // The ongoing stroke is deliberately still pending. Do not label
            // that newer ink saved merely because an older write completed.
            setSaveStatus("saving");
            return;
          }
        }
        if (!autosaveDirtyRef.current) {
          autosaveNeedsUnloadWarningRef.current = false;
          setSaveStatus(autosaveStartupReadyRef.current ? "saved" : "saving");
          return;
        }
        const elapsed = Date.now() - autosaveLastQueuedAtRef.current;
        const followupUrgent = autosaveUrgentRef.current;
        const delay = followupUrgent ? 0 : getAutosaveFollowupDelayMs(
          autosaveContentBytesRef.current,
          elapsed,
          autosaveLastDurationMsRef.current,
        );
        autosaveTimerRef.current = window.setTimeout(
          () => flushAutosave(followupUrgent),
          delay,
        );
      },
      (error) => {
        if (autosaveQueueRef.current !== queuedSave) return;
        autosaveSavingRef.current = false;
        autosaveCoveredSnapshotRef.current = null;
        autosaveUrgentRef.current = false;
        // Keep the newest snapshot eligible for a later interaction/page-exit
        // flush. Retrying here would create a tight loop while storage remains
        // unavailable; flushAutosave always reads autosaveSnapshotRef so a
        // newer edit is retried instead of this captured snapshot.
        autosaveExitFlushSnapshotRef.current = null;
        autosaveExitFlushQueuedRef.current = false;
        autosaveDirtyRef.current = true;
        if (error instanceof ObsoleteQueuedClassroomAlarmAutosaveError) {
          autosaveNeedsUnloadWarningRef.current = true;
          autosaveUrgentRef.current = true;
          setSaveStatus("saving");
          // Let awaiters of the rejected snapshot run before starting its
          // replacement. Atomic PDF paths clear this timer while suspending
          // ordinary autosave; project switches explicitly drain it before
          // they begin alarm preparation. The retry therefore cannot escape
          // either serialization barrier or strand autosaveSavingRef.
          if (autosaveTimerRef.current !== null) {
            window.clearTimeout(autosaveTimerRef.current);
          }
          autosaveTimerRef.current = window.setTimeout(
            () => {
              const latest = autosaveSnapshotRef.current;
              if (latest && alarmWriteFenced(latest.project)) {
                setSaveStatus("error");
                return;
              }
              flushAutosave(true);
            },
            0,
          );
          return;
        }
        if (error instanceof AutosaveConflictError) {
          pauseAutosaveForConflict(error);
        } else {
          autosaveNeedsUnloadWarningRef.current = true;
          setSaveStatus("error");
          reportAutosaveFailure(error);
        }
      },
    );
  }, [alarmWriteFenced, assertAlarmWriteAuthority, pauseAutosaveForConflict, recordMeasuredAutosave, reportAutosaveFailure]);

  const persistPdfCandidateBeforePublication = useCallback(async (
    candidateProject: ClassroomProject,
    candidatePdfBytes: Record<PdfDocumentId, Uint8Array>,
    options: {
      forceOverwrite?: boolean;
      isBaseCurrent?: () => boolean;
      publish: () => void;
      signal?: AbortSignal;
    },
  ) => {
    const assertBaseCurrent = () => {
      assertAlarmWriteAuthority(candidateProject);
      if (options.isBaseCurrent && !options.isBaseCurrent()) {
        throw new Error(
          "The board changed while the PDF pages were being prepared. Nothing was imported; try again so the new content is included.",
        );
      }
    };
    // Let an already-linearized save finish before freezing the ordinary
    // scheduler. saveAutosave's CAS then orders this candidate after that
    // exact revision instead of allowing an older queued snapshot to land
    // after the PDF import.
    try {
      await autosaveQueueRef.current;
    } catch (error) {
      if (error instanceof AutosaveConflictError && !options.forceOverwrite) {
        if (!options.signal?.aborted) pauseAutosaveForConflict(error);
        throw error;
      }
      // A prior storage failure does not make this candidate unsafe to try;
      // its own atomic transaction below is the authoritative capacity test.
    }
    if (options.signal?.aborted) {
      throw options.signal.reason instanceof Error
        ? options.signal.reason
        : new DOMException("The operation was aborted.", "AbortError");
    }
    assertBaseCurrent();

    const previous = {
      coveredSnapshot: autosaveCoveredSnapshotRef.current,
      dirty: autosaveDirtyRef.current,
      exitFlushQueued: autosaveExitFlushQueuedRef.current,
      exitFlushSnapshot: autosaveExitFlushSnapshotRef.current,
      saving: autosaveSavingRef.current,
      suspended: autosaveSuspendedRef.current,
      urgent: autosaveUrgentRef.current,
    };
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    autosaveSuspendedRef.current = true;
    autosaveDirtyRef.current = false;
    autosaveUrgentRef.current = false;
    autosaveSavingRef.current = true;
    const snapshot = {
      project: candidateProject,
      pdfBytes: candidatePdfBytes,
    };
    const saveStartedAt = performance.now();
    const candidateSave = saveAutosave(candidateProject, candidatePdfBytes, {
      prepared: true,
      forceOverwrite: options.forceOverwrite,
      unreadableTarget: unreadableTargetRef.current,
      replacePdfBlobs: options.forceOverwrite,
      // Recheck after PDF/raster verification and Web Lock waiting, inside
      // the IndexedDB transaction in the same turn as its first write.
      precommitGuard: assertBaseCurrent,
      signal: options.signal,
    });
    // Keep page-exit and later PDF publications ordered behind this exact
    // transaction without exposing a rejected promise as an unhandled task.
    const trackedSave = candidateSave.then(() => undefined, () => undefined);
    autosaveQueueRef.current = trackedSave;

    let contentSize;
    try {
      contentSize = await candidateSave;
    } catch (error) {
      const liveBaseChanged = Boolean(
        options.isBaseCurrent && !options.isBaseCurrent(),
      );
      autosaveCoveredSnapshotRef.current = liveBaseChanged
        ? null
        : previous.coveredSnapshot;
      autosaveDirtyRef.current = previous.dirty || liveBaseChanged;
      autosaveExitFlushQueuedRef.current = previous.exitFlushQueued;
      autosaveExitFlushSnapshotRef.current = previous.exitFlushSnapshot;
      autosaveUrgentRef.current = previous.urgent || liveBaseChanged;
      if (autosaveQueueRef.current === trackedSave) {
        autosaveSavingRef.current = previous.saving;
      }
      autosaveSuspendedRef.current = previous.suspended;
      if (error instanceof AutosaveConflictError && !options.signal?.aborted) {
        pauseAutosaveForConflict(error);
        // The caller still needs to restore any alarms it cancelled before
        // the transaction. The recovery banner already explains the conflict.
        throw error;
      }
      if (!previous.suspended && (previous.dirty || liveBaseChanged)) {
        autosaveTimerRef.current = window.setTimeout(
          () => flushAutosave(previous.urgent || liveBaseChanged),
          liveBaseChanged ? 0 : AUTOSAVE_BASE_INTERVAL_MS,
        );
      }
      if (isQuotaExceededLikeError(error)) {
        throw new Error(
          "The rendered PDF could not be saved because browser storage became full. Nothing was imported. Download a backup and free browser storage before trying again.",
          { cause: error },
        );
      }
      throw error;
    }

    if (autosaveQueueRef.current === trackedSave) {
      autosaveSavingRef.current = previous.saving;
    }
    autosaveSuspendedRef.current = previous.suspended;
    autosaveLastDurationMsRef.current = Math.max(
      0,
      performance.now() - saveStartedAt,
    );
    autosaveContentBytesRef.current = contentSize.totalBytes;
    autosaveSnapshotRef.current = snapshot;
    autosaveCoveredSnapshotRef.current = snapshot;
    autosaveExitFlushSnapshotRef.current = null;
    autosaveExitFlushQueuedRef.current = false;
    autosaveDirtyRef.current = false;
    autosaveUrgentRef.current = false;
    autosaveNeedsUnloadWarningRef.current = false;
    autosaveLastQueuedAtRef.current = Date.now();
    // The immediately following React publication is already durable and
    // must not enqueue an identical full-project write.
    skipNextAutosaveEffectRef.current = true;
    setAutosaveWarning(null);
    setSaveStatus("saved");
    // IndexedDB commit is the irreversible boundary. Cancellation before it
    // aborts saveAutosave and never reaches this callback. Once commit
    // succeeds, publish synchronously in the same microtask even if a newer
    // intent has just advanced the generation; returning without publishing
    // would leave durable storage ahead of the live editor. A newer intent
    // remains ordered after this revision and may replace it normally.
    if (options.forceOverwrite) {
      unreadableTargetRef.current = undefined;
      if (contentSize.recoveredBlock) setActiveClass({ block: contentSize.recoveredBlock, projectId: candidateProject.id });
    }
    options.publish();
    recordActiveProjectContentSize(candidateProject.id, contentSize.totalBytes);
    return contentSize;
  }, [assertAlarmWriteAuthority, flushAutosave, pauseAutosaveForConflict, recordActiveProjectContentSize]);

  const pausePublishedClassroomAlarmIdentities = useCallback((
    identities: readonly ClassroomAlarmIdentity[],
    now = Date.now(),
  ) => {
    if (!identities.length) return;
    const baseProject = commitCurrentLiveScenePersistence() ?? projectRef.current;
    if (!baseProject) return;
    const pausedProject = pauseClassroomAlarmIdentitiesInProject(baseProject, identities, now);
    if (pausedProject === baseProject) return;
    stageProjectMutationForAutosave(pausedProject);
    const sceneId = hydratedSceneIdRef.current;
    const scene = sceneId && pausedProject.activeSceneId === sceneId
      ? pausedProject.scenes[sceneId]
      : null;
    if (api && switchingSceneRef.current) {
      // A publication such as project-open or PDF Undo may already have
      // scheduled hydration of the running snapshot. Force one more hydration
      // from the fail-safe paused project after that in-flight paint settles.
      setProjectHydrationRevision((revision) => revision + 1);
    } else if (api && scene) {
      const display = materializeClassroomTimeSceneForDisplay(
        scene.elements as unknown as readonly ExcalidrawElement[],
        scene.files as unknown as BinaryFiles,
        pausedProject.projectCalendar,
        deviceClassroomCalendarRef.current,
        now,
        createLocalId,
        editorThemeRef.current,
      );
      if (display.addedFiles.length) api.addFiles([...display.addedFiles]);
      for (const fileId of display.orphanedFileIds) delete api.getFiles()[fileId];
      classroomTimeAlarmAuthorityFenceRef.current.push({
        sceneId: scene.id,
        elementFingerprint: classroomTimeElementFingerprint(display.elements),
        fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
      });
      if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
        classroomTimeAlarmAuthorityFenceRef.current.shift();
      }
      api.updateScene({
        elements: display.elements,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
    window.requestAnimationFrame(() => flushAutosave(true));
  }, [api, commitCurrentLiveScenePersistence, flushAutosave, stageProjectMutationForAutosave]);
  const pausePublishedClassroomAlarmJobs = useCallback((
    jobs: readonly ClassroomAlarmJobV1[],
  ) => {
    if (!jobs.length) return;
    const registry = tryReadClassroomAlarmRegistry();
    if (!registry) {
      deferAlarmRead();
      return;
    }
    const currentProject = commitCurrentLiveScenePersistence() ?? projectRef.current;
    if (!currentProject) return;
    const identities = exactPublishedClassroomAlarmIdentities(
      currentProject,
      jobs,
      registry,
      Date.now(),
    );
    if (identities.length) pausePublishedClassroomAlarmIdentities(identities);
  }, [commitCurrentLiveScenePersistence, deferAlarmRead, pausePublishedClassroomAlarmIdentities]);
  // Alarm activation is also used by the one-shot startup loader. Keep its
  // callback stable when Excalidraw publishes a new imperative API, while
  // still routing activation failures through the newest live-editor owner.
  // Otherwise mounting the editor can restart startup autosave loading and a
  // late second result can replace an edit made immediately after launch.
  const pausePublishedClassroomAlarmJobsRef = useRef(pausePublishedClassroomAlarmJobs);
  pausePublishedClassroomAlarmJobsRef.current = pausePublishedClassroomAlarmJobs;

  const rollbackPreparedClassroomAlarmReceipts = useCallback(async (
    receipts: readonly ClassroomAlarmTransactionReceiptV1[],
    onRefreshedCancellationReceipt?: (
      transactionReceipt: ClassroomAlarmTransactionReceiptV1,
      cancellationReceipt: ClassroomAlarmCancellationReceiptV1,
    ) => void,
  ): Promise<boolean> => {
    if (!receipts.length) return true;
    const deferReceiptResolution = (
      deferredReceipts: readonly ClassroomAlarmTransactionReceiptV1[],
    ) => {
      for (const receipt of deferredReceipts) {
        classroomTimeStagedTransactionIdsRef.current.add(receipt.transactionId);
      }
      const currentProject = projectRef.current;
      const matching = currentProject && deferredReceipts.some((receipt) => (
        classroomAlarmTransactionReceiptMatchesProject(receipt, currentProject)
      ));
      if (currentProject && matching) {
        deferredStartupAlarmsRef.current = {
          fileOpenGeneration: fileOpenGenerationRef.current,
          descriptors: projectClassroomTimeAlarmDescriptors(currentProject),
        };
      }
      deferAlarmRead();
    };
    let detailed: ClassroomAlarmPublicationRollbackResult;
    try {
      detailed = await rollbackClassroomAlarmPublicationReceiptsDetailed(
        receipts,
        Date.now(),
        undefined,
        onRefreshedCancellationReceipt,
      );
    } catch {
      deferReceiptResolution(receipts);
      return true;
    }
    if (detailed.status === "durable") {
      for (const receipt of receipts) {
        classroomTimeStagedTransactionIdsRef.current.delete(receipt.transactionId);
      }
      return true;
    }
    if (detailed.status === "unavailable") {
      const unresolved = new Set(detailed.unresolvedTransactionIds);
      deferReceiptResolution(receipts.filter((receipt) => (
        unresolved.has(receipt.transactionId)
      )));
      for (const receipt of receipts) {
        if (!unresolved.has(receipt.transactionId)) {
          classroomTimeStagedTransactionIdsRef.current.delete(receipt.transactionId);
        }
      }
      return true;
    }
    // A conflict can mean that another tab already activated this exact stage.
    // Resolve from a fresh registry snapshot; never turn uncertainty into a
    // broad identity cancellation that could remove the winning generation.
    const registry = tryReadClassroomAlarmRegistry();
    if (!registry) {
      deferReceiptResolution(receipts);
      return true;
    }
    const remainingTransactionIds = new Set(
      listStagedClassroomAlarmTransactions(registry).map(({ transactionId }) => transactionId),
    );
    const stillStaged = receipts.filter((receipt) => (
      remainingTransactionIds.has(receipt.transactionId)
    ));
    if (stillStaged.length) deferReceiptResolution(stillStaged);
    for (const receipt of receipts) {
      if (!remainingTransactionIds.has(receipt.transactionId)) {
        classroomTimeStagedTransactionIdsRef.current.delete(receipt.transactionId);
      }
    }
    return true;
  }, [deferAlarmRead]);

  // Same-tab recovery for the registry-first / IndexedDB-later window. Each
  // current-project publication records its exact generation in this tab's
  // sessionStorage before the job becomes pending; a later save that contains
  // it clears the marker. Without a held tab lock nothing is recorded.
  const unsavedAlarmGenerationTabTokenRef = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    void ensureUnsavedAlarmGenerationTabLock().then((token) => {
      if (active) unsavedAlarmGenerationTabTokenRef.current = token;
    });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => subscribeToAutosaveCommits((notice) => {
    const storage = browserUnsavedAlarmGenerationStorage();
    const markers = readUnsavedAlarmGenerationMarkers(storage);
    if (!markers.length) return;
    const nowMs = Date.now();
    writeUnsavedAlarmGenerationMarkers(storage, unsavedAlarmGenerationMarkersAfterCommit(markers, {
      savedProject: notice.project,
      previousBase: notice.previous,
      committedBase: notice.committed,
      liveProject: projectRef.current,
      tabToken: unsavedAlarmGenerationTabTokenRef.current,
      nowMs,
    }), nowMs);
  }), []);
  const recordUnsavedClassroomAlarmGeneration = useCallback((
    projectId: string,
    metadata: ClassroomTimeWidgetMetadataV1,
    job: UnsavedAlarmGenerationJob,
  ) => {
    const tabToken = unsavedAlarmGenerationTabTokenRef.current;
    if (!tabToken) return;
    const nowMs = Date.now();
    const marker = createUnsavedAlarmGenerationMarker({
      tabToken,
      base: observedAutosaveBase(),
      projectId,
      metadata,
      job,
      nowMs,
    });
    if (marker) recordUnsavedAlarmGenerationMarker(browserUnsavedAlarmGenerationStorage(), marker, nowMs);
  }, []);
  const recordUnsavedClassroomAlarmJobs = useCallback((
    jobs: readonly ClassroomAlarmJobV1[],
  ) => {
    const project = projectRef.current;
    if (!project) return;
    for (const job of jobs) {
      const metadata = projectUnsavedAlarmGenerationMetadata(project, job);
      if (metadata) recordUnsavedClassroomAlarmGeneration(project.id, metadata, job);
    }
  }, [recordUnsavedClassroomAlarmGeneration]);

  const activatePublishedClassroomAlarmReceipts = useCallback(async (
    receipts: readonly ClassroomAlarmTransactionReceiptV1[],
    options: { recordUnsavedGenerations?: boolean } = {},
  ): Promise<boolean> => {
    if (!receipts.length) return true;
    let durable = true;
    const jobsNeedingPause: ClassroomAlarmJobV1[] = [];
    const deferredTransactionIds = new Set<string>();
    const deferReceiptVerification = (receipt: ClassroomAlarmTransactionReceiptV1) => {
      deferredTransactionIds.add(receipt.transactionId);
      classroomTimeStagedTransactionIdsRef.current.add(receipt.transactionId);
      const currentProject = projectRef.current;
      if (currentProject && classroomAlarmTransactionReceiptMatchesProject(receipt, currentProject)) {
        deferredStartupAlarmsRef.current = {
          fileOpenGeneration: fileOpenGenerationRef.current,
          descriptors: projectClassroomTimeAlarmDescriptors(currentProject),
        };
      }
      deferAlarmRead();
    };
    try {
      for (const receipt of receipts) {
        let activated = false;
        // The receipt's project is already published; record it before the
        // job becomes pending so a crash before its save can be recovered.
        if (options.recordUnsavedGenerations !== false) {
          recordUnsavedClassroomAlarmJobs(receipt.stagedJobs);
        }
        try {
          const result = await activateClassroomAlarmTransaction(
            receipt,
            Date.now(),
          );
          if (result.readUnavailable) {
            deferReceiptVerification(receipt);
            continue;
          }
          activated = result.status === "persisted";
        } catch {
          activated = false;
        }
        if (!activated) {
          const registry = tryReadClassroomAlarmRegistry();
          if (!registry) {
            deferReceiptVerification(receipt);
            continue;
          }
          if (registry && classroomAlarmTransactionReceiptHasPendingAuthority(
            registry,
            receipt,
            Date.now(),
          )) continue;
          try {
            const rollback = await rollbackClassroomAlarmTransaction(receipt, Date.now());
            if (rollback.readUnavailable) {
              deferReceiptVerification(receipt);
              continue;
            }
          } catch {
            // A failed exact rollback remains staged and non-deliverable. Do
            // not escalate to identity cancellation because that can delete a
            // winner published by another tab.
          }
          const afterRollback = tryReadClassroomAlarmRegistry();
          if (!afterRollback) {
            deferReceiptVerification(receipt);
            continue;
          }
          if (afterRollback && classroomAlarmTransactionReceiptHasPendingAuthority(
            afterRollback,
            receipt,
            Date.now(),
          )) continue;
          if (listStagedClassroomAlarmTransactions(afterRollback).some((candidate) => (
            candidate.transactionId === receipt.transactionId
          ))) {
            deferReceiptVerification(receipt);
            continue;
          }
          durable = false;
          jobsNeedingPause.push(...receipt.stagedJobs.map(pendingClassroomAlarmJob));
        }
      }
      if (jobsNeedingPause.length) pausePublishedClassroomAlarmJobsRef.current(jobsNeedingPause);
      return durable;
    } finally {
      for (const receipt of receipts) {
        if (!deferredTransactionIds.has(receipt.transactionId)) {
          classroomTimeStagedTransactionIdsRef.current.delete(receipt.transactionId);
        }
      }
    }
  }, [deferAlarmRead, recordUnsavedClassroomAlarmJobs]);

  const trackPreparedClassroomAlarmReceipts = useCallback((
    receipts: readonly ClassroomAlarmTransactionReceiptV1[],
  ) => {
    for (const receipt of receipts) {
      classroomTimeStagedTransactionIdsRef.current.add(receipt.transactionId);
    }
  }, []);

  const restoreAbandonedOpenClassroomAlarms = useCallback(async (
    cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null,
    outgoingProject: ClassroomProject | null,
  ): Promise<boolean> => {
    if (!cancellationReceipt || !outgoingProject) return true;
    const visibleProject = projectRef.current;
    const visibleSceneId = hydratedSceneIdRef.current;
    if (!visibleProject) {
      pausePublishedClassroomAlarmJobs(cancellationReceipt.cancelledJobs);
      return false;
    }
    const sourceProjectIsVisible = visibleProject.id === outgoingProject.id;
    const sourceProject = sourceProjectIsVisible ? visibleProject : outgoingProject;
    if (!cancellationReceipt.cancelledJobs.length) return true;
    if (
      !cancellationReceipt.cancelledJobs.every((job) => (
        projectClassroomTimeAlarmDescriptors(sourceProject).some((descriptor) => (
          classroomAlarmJobMatchesDescriptor(job, descriptor)
        ))
      ))
    ) {
      // The exact pre-open generation is no longer represented by the board,
      // or there was no durable job to restore. Keep the visible metadata from
      // advertising alarm authority that the registry does not have.
      pausePublishedClassroomAlarmJobs(cancellationReceipt.cancelledJobs);
      return false;
    }
    const fence: ClassroomTimeSchedulerPublicationFence = {
      project: visibleProject,
      activeSceneId: visibleSceneId,
      hydrationGeneration: sceneHydrationGenerationRef.current,
      operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
      elementFingerprint: api && visibleSceneId
        ? classroomTimeElementFingerprint(api.getSceneElementsIncludingDeleted())
        : null,
      fileFingerprint: api && visibleSceneId
        ? classroomTimeFileFingerprint(api.getFiles())
        : null,
    };
    let stagedReceipt: ClassroomAlarmTransactionReceiptV1 | null = null;
    try {
      const staged = await stageCancelledClassroomAlarmReceipt(
        cancellationReceipt,
        Date.now(),
      );
      if (staged.status !== "persisted" || !staged.receipt) {
        pausePublishedClassroomAlarmJobs(cancellationReceipt.cancelledJobs);
        return false;
      }
      stagedReceipt = staged.receipt;
      trackPreparedClassroomAlarmReceipts([stagedReceipt]);
      const currentSceneId = hydratedSceneIdRef.current;
      const currentFence: ClassroomTimeSchedulerPublicationFence = {
        project: projectRef.current,
        activeSceneId: currentSceneId,
        hydrationGeneration: sceneHydrationGenerationRef.current,
        operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
        elementFingerprint: api && currentSceneId
          ? classroomTimeElementFingerprint(api.getSceneElementsIncludingDeleted())
          : null,
        fileFingerprint: api && currentSceneId
          ? classroomTimeFileFingerprint(api.getFiles())
          : null,
      };
      if (
        !classroomTimeSchedulerPublicationFenceMatches(
          fence,
          currentFence,
          switchingSceneRef.current,
        )
        || !projectRef.current
        || !classroomAlarmTransactionReceiptMatchesProject(
          stagedReceipt,
          sourceProject,
        )
      ) {
        if (!await rollbackPreparedClassroomAlarmReceipts([stagedReceipt])) {
          pausePublishedClassroomAlarmJobs(cancellationReceipt.cancelledJobs);
          return false;
        }
        // Rolling back the restore keeps the original cancellation active.
        // A draw/navigation change invalidates publication even if the timer
        // descriptor itself looks unchanged, so fail safe in the live board.
        pausePublishedClassroomAlarmJobs(cancellationReceipt.cancelledJobs);
        return false;
      }
      if (!sourceProjectIsVisible) {
        // A later different-project open deliberately preserves background
        // alarms from the prior project. `outgoingProject` was committed and
        // its autosave queue settled before cancellation; the one-use receipt
        // binds the exact generation to that durable source snapshot. Fence
        // the currently published project as well so another open/navigation
        // cannot cross this background restoration.
      }
      // Reaffirm the exact currently published ref immediately before making
      // either its foreground alarm or the preserved background alarm live.
      projectRef.current = visibleProject;
      return activatePublishedClassroomAlarmReceipts([stagedReceipt]);
    } catch {
      if (
        stagedReceipt
        && classroomTimeStagedTransactionIdsRef.current.has(stagedReceipt.transactionId)
      ) {
        await rollbackPreparedClassroomAlarmReceipts([stagedReceipt]);
      }
      pausePublishedClassroomAlarmJobs(cancellationReceipt.cancelledJobs);
      return false;
    }
  }, [
    activatePublishedClassroomAlarmReceipts,
    api,
    pausePublishedClassroomAlarmJobs,
    rollbackPreparedClassroomAlarmReceipts,
    trackPreparedClassroomAlarmReceipts,
  ]);

  const hideConstrainedFramePreview = useCallback(() => {
    if (frameDragPreviewRef.current) frameDragPreviewRef.current.hidden = true;
  }, []);

  const stopSlideFrameDrawing = useCallback(() => {
    slideFrameGestureRef.current = null;
    slideFrameDrawingActiveRef.current = false;
    pendingSlideFrameActionRef.current = null;
    hideConstrainedFramePreview();
    setIsSlideFrameDrawingActive(false);
    api?.setActiveTool({ type: "selection" });
    api?.updateFrameRendering({ enabled: true, outline: true, name: true, clip: false });
  }, [api, hideConstrainedFramePreview]);

  useEffect(() => {
    if (isMathToolsOpen || isGeoGonOpen || !focusAfterMathToolsRef.current) return;
    let animationFrameId: number | null = null;
    let cancelled = false;
    let focusedTarget: HTMLElement | null = null;
    let focusedTargetKind: "editor" | "trigger" | null = null;
    const retryDeadline = window.performance.now() + 2_000;

    const finishExpiredFocusRequest = (focusTarget: "editor" | "trigger") => {
      // A hidden/disabled toolbar can make its trigger legitimately absent.
      // Leave keyboard users on the current editor instead of running a
      // permanent animation loop. If even that target is unavailable, consume
      // only the still-pending request so a later dialog close can start fresh.
      if (focusTarget === "trigger") {
        const host = editorHostRef.current;
        const editor = host?.querySelector<HTMLElement>(".excalidraw") || null;
        if (editor?.isConnected && host?.contains(editor)) {
          editor.focus();
        }
      }
      if (focusAfterMathToolsRef.current === focusTarget) {
        focusAfterMathToolsRef.current = null;
      }
    };

    const restoreFocus = () => {
      if (cancelled) return;
      const focusTarget = focusAfterMathToolsRef.current;
      if (!focusTarget) return;
      if (window.performance.now() >= retryDeadline) {
        finishExpiredFocusRequest(focusTarget);
        return;
      }
      const launcher = mathToolsLauncherRef.current;
      if (focusTarget === "trigger" && launcher?.isConnected && launcher.getClientRects().length) {
        launcher.focus();
        if (document.activeElement === launcher) {
          focusAfterMathToolsRef.current = null;
          return;
        }
      }
      const selector = focusTarget === "editor"
        ? ".excalidraw"
        : ".App-toolbar__extra-tools-trigger";
      const host = editorHostRef.current;
      const target = host?.querySelector<HTMLElement>(selector) || null;

      if (!target || !target.isConnected || !host?.contains(target)) {
        focusedTarget = null;
        focusedTargetKind = null;
        animationFrameId = window.requestAnimationFrame(restoreFocus);
        return;
      }

      if (document.activeElement !== target) target.focus();
      const currentHost = editorHostRef.current;
      const currentTarget = currentHost?.querySelector<HTMLElement>(selector) || null;
      const ownsFocus = (
        currentTarget === target
        && target.isConnected
        && currentHost?.contains(target)
        && document.activeElement === target
      );
      if (!ownsFocus) {
        focusedTarget = null;
        focusedTargetKind = null;
        animationFrameId = window.requestAnimationFrame(restoreFocus);
        return;
      }

      // Responsive Excalidraw layouts can replace the toolbar or editor root
      // during the paint following a dialog close. Confirm that the exact
      // currently mounted target still owns focus on a second frame before
      // consuming the pending restoration request.
      if (focusedTarget !== target || focusedTargetKind !== focusTarget) {
        focusedTarget = target;
        focusedTargetKind = focusTarget;
        animationFrameId = window.requestAnimationFrame(restoreFocus);
        return;
      }

      focusAfterMathToolsRef.current = null;
    };

    animationFrameId = window.requestAnimationFrame(restoreFocus);
    return () => {
      cancelled = true;
      if (animationFrameId !== null) window.cancelAnimationFrame(animationFrameId);
    };
  }, [isGeoGonOpen, isMathToolsOpen]);

  useEffect(() => {
    // A project already published by an earlier startup pass is authoritative.
    // This is a second, identity-independent fence against effect dependency
    // drift ever launching another autosave load over a teacher's first edit.
    if (projectRef.current) return;
    let cancelled = false;
    const controller = new AbortController();
    startupAutosaveAbortControllerRef.current = controller;
    // Startup autosave loading can spend time validating PDF/raster content.
    // A user may open a file before that work resolves; once a file-open
    // intent advances this generation, the stale startup result must not
    // replace the project the user explicitly selected (including recovery
    // state installed by a late rejection).
    const startupFileOpenGeneration = fileOpenGenerationRef.current;
    const isCurrentStartupLoad = () => (
      startupLoadGenerationIsCurrent(
        startupFileOpenGeneration,
        fileOpenGenerationRef.current,
        cancelled,
      )
    );
    loadAutosave({
      signal: controller.signal,
      onUnreadable: (target) => {
        if (isCurrentStartupLoad()) unreadableTargetRef.current = target;
      },
    })
      .then(async (loaded) => {
        if (!isCurrentStartupLoad()) return;
        let resumePdf = false;
        let consumedRecentProject = false;
        const switchIntent = readRecentProjectSwitch();
        if (
          switchIntent
          && loaded?.project.id === switchIntent.blankId
          && loaded.autosaveManifestHash === switchIntent.blankManifestHash
        ) {
          try {
            const recent = await loadRecentProject(switchIntent.recentId);
            if (!isCurrentStartupLoad()) return;
            if (featurePreferencesRef.current.pdf && recent.project.scenes[recent.project.activeSceneId]?.pdfPage) {
              resumePdf = true;
            }
            const savedRecent = await saveAutosave(recent.project, recent.pdfBytes, {
              prepared: true,
              replacePdfBlobs: true,
              consumeRecent: recent.summary,
              precommitGuard: () => assertAlarmWriteAuthority(recent.project),
              expectedRevision: loaded.autosaveRevision,
              expectedManifestHash: loaded.autosaveManifestHash,
              signal: controller.signal,
            });
            if (!isCurrentStartupLoad()) return;
            consumedRecentProject = true;
            loaded = {
              ...loaded,
              totalContentBytes: savedRecent.totalBytes,
              project: recent.project,
              pdfBytes: recent.pdfBytes,
            };
          } catch (error) {
            if (!isCurrentStartupLoad() || isAbortLikeError(error)) return;
            resumePdf = false;
            setErrorMessage(`Recent project could not be opened. The saved copy remains in Recent Projects. ${error instanceof Error ? error.message : String(error)}`);
            if (error instanceof AutosaveConflictError) {
              // Preserve the normal startup conflict protection on the blank
              // workspace if another tab won the replacement.
              autosaveSuspendedRef.current = true;
              setAutosaveRecoveryKind("conflict");
              setAutosaveRecoveryDetail(error.message);
              setSaveStatus("error");
            }
          }
        }
        if (switchIntent && isCurrentStartupLoad()) {
          if (loaded?.project.id === switchIntent.blankId && loaded.autosaveManifestHash !== switchIntent.blankManifestHash) {
            setErrorMessage("The workspace changed during the switch. Choose the lesson again in Recent Projects.");
          }
          clearRecentProjectSwitch();
        }
        let adoptedUnsavedAlarmGeneration = false;
        if (loaded && !consumedRecentProject) {
          // This tab may have crashed or reloaded after making a timer
          // generation pending but before saving the project that carries it.
          // Copy that exact runtime back only when its own marker, the loaded
          // revision, and the registry prove nothing else intervened;
          // otherwise the stale-generation fence below still applies.
          const recovery = await recoverUnsavedAlarmGenerationsAtStartup({
            project: loaded.project,
            base: {
              revision: loaded.autosaveRevision,
              manifestHash: loaded.autosaveManifestHash,
            },
            readRegistry: () => tryReadClassroomAlarmRegistry(),
            isCurrent: isCurrentStartupLoad,
          });
          if (!isCurrentStartupLoad()) return;
          if (recovery.adopted.length) {
            adoptedUnsavedAlarmGeneration = true;
            loaded = { ...loaded, project: recovery.project };
          }
        }
        if (loaded) {
          const blocks = await loadClassBlocks().catch(() => null);
          if (!isCurrentStartupLoad()) return;
          if (!blocks) setErrorMessage("Class shortcuts could not be read. Your saved lesson is still available.");
          const block = blocks && classBlockForProject(blocks, loaded.project.id);
          if (block && featurePreferencesRef.current.pdf && loaded.project.scenes[loaded.project.activeSceneId]?.pdfPage) {
            resumePdf = true;
          }
          const framesVisible = loaded.project.slideFramesVisible !== false;
          const loadedStartupProject = resumePdf ? loaded.project : projectForBoardStartup(loaded.project, Boolean(block));
          // Preserve the last local display across a read interruption. This
          // path neither creates nor activates jobs. A fresh registry read
          // must confirm them. Opening an imported file still uses preparation.
          const descriptors = projectClassroomTimeAlarmDescriptors(loadedStartupProject);
          const waitForRegistry = descriptors.length > 0 && !tryReadClassroomAlarmRegistry();
          const preparedAlarms = waitForRegistry
            ? {
              availability: "unavailable" as const,
              project: loadedStartupProject,
              receipts: [],
              deferredReceipts: [],
              pausedIdentities: [],
              supersededIdentities: [],
            }
            : await prepareClassroomAlarmPublication(
                loadedStartupProject,
                Date.now(),
                { resolvePersistedTransactions: true },
              );
          trackPreparedClassroomAlarmReceipts([
            ...preparedAlarms.receipts,
            ...preparedAlarms.deferredReceipts,
          ]);
          if (!isCurrentStartupLoad()) {
            if (!await rollbackPreparedClassroomAlarmReceipts(preparedAlarms.receipts)) {
              setErrorMessage("A superseded saved-board alarm preparation could not be rolled back durably.");
            }
            return;
          }
          const startupProject = preparedAlarms.project;
          if (descriptors.length > 0 && preparedAlarms.availability === "unavailable") {
            deferredStartupAlarmsRef.current = { fileOpenGeneration: startupFileOpenGeneration, descriptors };
            deferAlarmRead();
          }
          slideFramesVisibleRef.current = framesVisible;
          // A late-opening tab missed the storage event. Publish the fence
          // synchronously with the project, before hydration can admit edits.
          supersededClassroomAlarmIdentityKeysRef.current = new Set(
            preparedAlarms.supersededIdentities.map(classroomAlarmIdentityKey),
          );
          if (preparedAlarms.supersededIdentities.length) setErrorMessage(SUPERSEDED_CLASSROOM_ALARM_WARNING);
          projectRef.current = startupProject;
          activeSceneIdRef.current = startupProject.activeSceneId;
          pdfBytesRef.current = loaded.pdfBytes;
          autosaveSnapshotRef.current = {
            project: startupProject,
            pdfBytes: loaded.pdfBytes,
          };
          // This is the exact durable baseline represented by IndexedDB. The
          // startup projection may contain unsaved timer/active-scene changes,
          // so admission checks compare candidates against the loaded payload
          // rather than mistaking those live changes for already stored data.
          autosaveContentBytesRef.current = loaded.totalContentBytes;
          recordActiveProjectContentSize(startupProject.id, autosaveContentBytesRef.current, true);
          autosaveExitFlushSnapshotRef.current = null;
          autosaveCoveredSnapshotRef.current = null;
          autosaveDirtyRef.current = false;
          // A cancellation fence can safely pause stale running metadata from
          // an interrupted prior edit. Persist that correction so the next
          // startup does not have to rediscover the same unsafe generation.
          // An adopted generation is not yet in IndexedDB; save it promptly.
          skipNextAutosaveEffectRef.current = startupProject === loadedStartupProject
            && !adoptedUnsavedAlarmGeneration;
          setAreSlideFramesVisible(framesVisible);
          if (resumePdf) setWorkspaceMode("pdf");
          if (block) setActiveClass({ block, projectId: startupProject.id });
          setProject(startupProject);
          setPdfBytes(loaded.pdfBytes);
          if (!await activatePublishedClassroomAlarmReceipts(
            preparedAlarms.receipts,
            { recordUnsavedGenerations: false },
          )) {
            setErrorMessage("Saved classroom timers were paused because their alarm schedule could not be activated durably.");
          } else if (preparedAlarms.pausedIdentities.length) {
            setErrorMessage("Some saved classroom timers were paused because their prior alarm authority was no longer safe to resume.");
          }
        } else {
          const blankProject = createBlankProject();
          const preparedAlarms = await prepareClassroomAlarmPublication(
            blankProject,
            Date.now(),
            { resolvePersistedTransactions: true },
          );
          trackPreparedClassroomAlarmReceipts([
            ...preparedAlarms.receipts,
            ...preparedAlarms.deferredReceipts,
          ]);
          if (!isCurrentStartupLoad()) {
            await rollbackPreparedClassroomAlarmReceipts(preparedAlarms.receipts);
            return;
          }
          supersededClassroomAlarmIdentityKeysRef.current.clear();
          projectRef.current = blankProject;
          activeSceneIdRef.current = blankProject.activeSceneId;
          setProject(blankProject);
          await activatePublishedClassroomAlarmReceipts(
            preparedAlarms.receipts,
            { recordUnsavedGenerations: false },
          );
        }
      })
      .catch((error) => {
        if (isCurrentStartupLoad() && !isAbortLikeError(error)) {
          // Reserve undefined for normal cross-tab conflict resolution. A
          // read failure without a fingerprint cannot replace a stored lesson.
          unreadableTargetRef.current ??= null;
          setAutosaveRecoveryKind("unreadable");
          setAutosaveRecoveryDetail(error instanceof Error ? error.message : String(error));
          // Keep the unread autosave untouched. Showing a temporary blank
          // board must not turn a transient IndexedDB/PDF-integrity failure
          // into permanent data loss before the teacher can recover storage.
          const fallbackProject = createBlankProject();
          supersededClassroomAlarmIdentityKeysRef.current.clear();
          projectRef.current = fallbackProject;
          activeSceneIdRef.current = fallbackProject.activeSceneId;
          pdfBytesRef.current = {};
          autosaveSnapshotRef.current = {
            project: fallbackProject,
            pdfBytes: {},
          };
          autosaveExitFlushSnapshotRef.current = null;
          autosaveCoveredSnapshotRef.current = null;
          autosaveDirtyRef.current = false;
          autosaveSuspendedRef.current = true;
          skipNextAutosaveEffectRef.current = true;
          setSaveStatus("error");
          setProject(fallbackProject);
        }
      })
      .finally(() => {
        if (startupAutosaveAbortControllerRef.current === controller) {
          startupAutosaveAbortControllerRef.current = null;
        }
      });
    return () => {
      cancelled = true;
      controller.abort();
      if (startupAutosaveAbortControllerRef.current === controller) {
        startupAutosaveAbortControllerRef.current = null;
      }
    };
  }, [
    activatePublishedClassroomAlarmReceipts,
    assertAlarmWriteAuthority,
    deferAlarmRead,
    recordActiveProjectContentSize,
    rollbackPreparedClassroomAlarmReceipts,
    trackPreparedClassroomAlarmReceipts,
  ]);

  useEffect(() => {
    let cancelled = false;
    loadScreenshotLibrary()
      .then((items) => {
        if (cancelled) return;
        screenshotsRef.current = items;
        setScreenshots(items);
      })
      .catch((error) => {
        if (!cancelled) {
          setErrorMessage(`Screenshot Library could not be opened: ${error instanceof Error ? error.message : String(error)}`);
        }
      })
      .finally(() => {
        if (!cancelled) setIsScreenshotLibraryLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!project) return;
    activeSceneIdRef.current = project.activeSceneId;
  }, [project?.activeSceneId]);

  useEffect(() => {
    slideFrameAspectRatioRef.current = project?.slideFrameAspectRatio ?? "freeform";
  }, [project?.slideFrameAspectRatio]);

  useEffect(() => {
    slideQuickDrawEnabledRef.current = project?.slideQuickDrawEnabled === true;
  }, [project?.slideQuickDrawEnabled]);

  useEffect(() => {
    setMathInteraction(null);
    setIsScreenshotCaptureActive(false);
    setIsProbabilitySpinning(false);
    setSpinnerPointerAnimations([]);
    if (workspaceMode !== "slides" && slideFrameDrawingActiveRef.current) {
      stopSlideFrameDrawing();
    }
    slideFrameGestureRef.current = null;
    if (frameDragPreviewRef.current) frameDragPreviewRef.current.hidden = true;
    api?.updateFrameRendering({
      enabled: slideFramesVisibleRef.current,
      outline: true,
      name: true,
      clip: false,
    });
  }, [api, project?.activeSceneId, stopSlideFrameDrawing, workspaceMode]);

  useEffect(() => {
    const syncFullscreenState = () => {
      const shellIsFullscreen = Boolean(
        shellRef.current && document.fullscreenElement === shellRef.current,
      );
      const intent = fullscreenIntentRef.current;
      if (shellIsFullscreen && intent) {
        intent.entered = true;
      } else if (intent?.entered) {
        // A native Escape can end manual fullscreen without going through
        // toggleFullscreen. Retire that owner so a later stale request cannot
        // mistake it for a still-current fullscreen intent.
        fullscreenIntentRef.current = null;
        if (intent.kind === "clean") {
          isCleanFullscreenRef.current = false;
          setIsCleanFullscreen(false);
        }
      }
      setIsFullscreen(shellIsFullscreen);
    };
    document.addEventListener("fullscreenchange", syncFullscreenState);
    syncFullscreenState();
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  useEffect(() => {
    if (presentation) return;
    const toggleChrome = (event: KeyboardEvent) => {
      if (event.repeat || !event.shiftKey || (!event.ctrlKey && !event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key !== "h" && key !== "f") return;
      if (isEditableKeyboardTarget(event.target)) return;
      if (hasVisibleModalSurface()) return;
      event.preventDefault();
      if (key === "h") setIsNavigationVisible((visible) => !visible);
      else toggleFooterPreference();
    };
    window.addEventListener("keydown", toggleChrome, true);
    return () => window.removeEventListener("keydown", toggleChrome, true);
  }, [presentation, toggleFooterPreference]);

  useLayoutEffect(() => {
    if (!project) return;
    const snapshot = { project, pdfBytes };
    const sameQueuedExitSnapshot = autosaveSnapshotsMatch(
      autosaveExitFlushSnapshotRef.current,
      snapshot.project,
      snapshot.pdfBytes,
    );
    const sameCoveredSnapshot = autosaveSnapshotsMatch(
      autosaveCoveredSnapshotRef.current,
      snapshot.project,
      snapshot.pdfBytes,
    );
    autosaveSnapshotRef.current = snapshot;
    if (skipNextAutosaveEffectRef.current) {
      skipNextAutosaveEffectRef.current = false;
      return;
    }
    if (autosaveSuspendedRef.current) return;
    if (sameQueuedExitSnapshot || sameCoveredSnapshot) {
      autosaveDirtyRef.current = false;
      return;
    }
    autosaveCoveredSnapshotRef.current = null;
    autosaveExitFlushSnapshotRef.current = null;
    autosaveExitFlushQueuedRef.current = false;
    autosaveDirtyRef.current = true;
    setSaveStatus("saving");
    if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);

    // A keyup can request an urgent text-entry flush just before React commits
    // the matching controlled-input update. This layout effect must replace
    // that timer so it saves the fresh snapshot, but it must not replace the
    // urgent intent with the ordinary trailing delay.
    if (autosaveUrgentRef.current) {
      autosaveTimerRef.current = window.setTimeout(
        () => flushAutosave(true),
        0,
      );
      return;
    }

    const elapsed = Date.now() - autosaveLastQueuedAtRef.current;
    const interval = Math.max(
      AUTOSAVE_BASE_INTERVAL_MS,
      getAutosaveCooldownMs(
        autosaveContentBytesRef.current,
        autosaveLastDurationMsRef.current,
      ),
    );
    if (!autosaveSavingRef.current && elapsed >= interval) {
      flushAutosave();
      return;
    }
    if (autosaveSavingRef.current) {
      // Preserve one immediate, latest-only follow-up when edits arrive while
      // a save is in flight. Waiting through a duration-based cooldown here
      // can leave the visible document ahead of its recovery copy for several
      // extra seconds on the slow devices that need autosave most.
      autosaveUrgentRef.current = true;
      return;
    }
    autosaveTimerRef.current = window.setTimeout(
      () => flushAutosave(),
      Math.max(0, interval - elapsed),
    );
    return () => {
      if (autosaveTimerRef.current !== null) {
        window.clearTimeout(autosaveTimerRef.current);
        autosaveTimerRef.current = null;
      }
    };
  }, [project, pdfBytes, flushAutosave]);

  useEffect(() => {
    const scheduleInteractionFlush = (urgent = false) => {
      // Record urgency before yielding to a timer. A controlled input can
      // commit another render first, and its layout effect clears/replaces the
      // current autosave timer.
      if (urgent) autosaveUrgentRef.current = true;
      commitPendingScenePersistence();
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = window.setTimeout(() => flushAutosave(urgent), 0);
    };
    const flushAfterInteraction = () => scheduleInteractionFlush();
    const flushAfterMutationKey = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const target = event.target;
      const textEntry = (
        target instanceof HTMLInputElement
        || target instanceof HTMLTextAreaElement
        || (target instanceof HTMLElement && target.isContentEditable)
      );
      if (
        textEntry
        || key === "delete"
        || key === "backspace"
        || key === "enter"
        || key === "escape"
        || key.startsWith("arrow")
        || ((event.ctrlKey || event.metaKey) && (key === "z" || key === "y"))
      ) {
        // Text-entry commits are user-visible document changes. If an older
        // save is still in flight (or the normal project cooldown has not
        // elapsed), mark one immediate follow-up instead of making the user
        // wait for that trailing delay. `flushAutosave(true)` keeps the
        // one-write-at-a-time mutation queue intact while allowing the latest
        // snapshot to bypass the cooldown.
        scheduleInteractionFlush(textEntry);
      }
    };
    const flushNewestPageExitSnapshot = () => {
      // Excalidraw can hold the final pointer stroke in its live scene before
      // the debounced onChange callback reaches React. Capture that scene
      // synchronously while onChange is still allowed to run; only then let
      // page teardown suppress transient callbacks and flush the snapshot.
      commitLiveScenePersistence(
        hydratedSceneIdRef.current
          || activeSceneIdRef.current
          || projectRef.current?.activeSceneId
          || "",
      );
      commitPendingScenePersistence();
      const snapshot = autosaveSnapshotRef.current;
      if (!snapshot || alarmWriteFenced(snapshot.project)) return;
      // A late React commit can mark the same snapshot dirty after its exit
      // write was queued. Treat that tuple as already covered, even if a
      // second exit event reset the boolean guard in between.
      if (autosaveSnapshotsMatch(
        autosaveExitFlushSnapshotRef.current,
        snapshot.project,
        snapshot.pdfBytes,
      )) {
        autosaveDirtyRef.current = false;
        autosaveUrgentRef.current = false;
        return;
      }
      if (!autosaveDirtyRef.current || autosaveExitFlushQueuedRef.current) return;
      autosaveExitFlushQueuedRef.current = true;
      autosaveExitFlushSnapshotRef.current = snapshot;
      flushAutosave(true, true);
    };
    const flushWhenHidden = () => {
      if (document.visibilityState === "hidden") flushNewestPageExitSnapshot();
      else autosaveExitFlushQueuedRef.current = false;
    };
    const flushBeforePageExit = (event: BeforeUnloadEvent) => {
      // IndexedDB work started here is best effort only: browsers may tear
      // down the document before its promise settles. The sticky ref below
      // keeps the native warning honest after a failed write instead of
      // implying that this async callback can guarantee recovery on unload.
      // A dismissed beforeunload prompt leaves this document alive and does
      // not reliably emit pageshow. Let the guard reopen on the next task in
      // that case; during a real navigation the document is torn down before
      // this callback can run.
      window.setTimeout(() => {
        autosavePageExitRef.current = false;
        autosaveExitFlushQueuedRef.current = false;
      }, 0);
      flushNewestPageExitSnapshot();
      autosavePageExitRef.current = true;
      if (
        !pendingScenePersistenceRef.current
        && !autosaveDirtyRef.current
        && !autosaveSavingRef.current
        && !autosaveNeedsUnloadWarningRef.current
      ) return;
      event.preventDefault();
      event.returnValue = "";
    };
    const flushOnPageHide = () => {
      flushNewestPageExitSnapshot();
      autosavePageExitRef.current = true;
    };
    const resetPageExit = () => {
      autosavePageExitRef.current = false;
      autosaveExitFlushQueuedRef.current = false;
    };
    window.addEventListener("pointerup", flushAfterInteraction);
    window.addEventListener("click", flushAfterInteraction);
    window.addEventListener("keyup", flushAfterMutationKey);
    document.addEventListener("visibilitychange", flushWhenHidden);
    window.addEventListener("beforeunload", flushBeforePageExit);
    window.addEventListener("pagehide", flushOnPageHide);
    window.addEventListener("pageshow", resetPageExit);
    return () => {
      window.removeEventListener("pointerup", flushAfterInteraction);
      window.removeEventListener("click", flushAfterInteraction);
      window.removeEventListener("keyup", flushAfterMutationKey);
      document.removeEventListener("visibilitychange", flushWhenHidden);
      window.removeEventListener("beforeunload", flushBeforePageExit);
      window.removeEventListener("pagehide", flushOnPageHide);
      window.removeEventListener("pageshow", resetPageExit);
      if (autosaveTimerRef.current !== null) window.clearTimeout(autosaveTimerRef.current);
      if (scenePersistenceTimerRef.current !== null) {
        window.clearTimeout(scenePersistenceTimerRef.current);
      }
    };
  }, [alarmWriteFenced, commitLiveScenePersistence, commitPendingScenePersistence, flushAutosave]);

  const runSlideFrameAction = useCallback((action: SlideFrameAction) => {
    if (!api) return;
    slideFramesVisibleRef.current = true;
    api.updateFrameRendering({ enabled: true, clip: false });
    setAreSlideFramesVisible(true);
    setProject((current) => current && current.slideFramesVisible === false ? {
      ...current,
      updatedAt: nowIso(),
      slideFramesVisible: true,
    } : current);
    if (action.kind === "draw") {
      const aspectMode = slideFrameAspectRatioRef.current;
      activateSlideFrameTool(api, aspectMode);
      return;
    }
    pendingCreatedFrameIdRef.current = action.frameId;
    addBlankSlideFrame(api, action.title, action.frameId);
  }, [api]);

  const runSlideRotationAction = useCallback((action: PendingSlideRotationAction): boolean => {
    if (
      !api
      || switchingSceneRef.current
      || activeSceneIdRef.current !== action.sceneId
      || hydratedSceneIdRef.current !== action.sceneId
    ) return false;

    const currentProject = projectRef.current;
    const currentSlide = currentProject?.slideOrder.find((slide) => slide.id === action.slideId);
    if (
      !currentSlide
      || currentSlide.sceneId !== action.sceneId
      || currentSlide.frameId !== action.frameId
    ) {
      api.setToast({ message: "That slide is no longer available." });
      return true;
    }

    try {
      const result = rotateSlideContent(api.getSceneElements(), action.frameId, action.degrees);
      if (result.status === "no-content") {
        api.setToast({ message: "This slide has no content to rotate." });
        return true;
      }
      if (result.status === "no-op") {
        api.setToast({ message: "Choose an angle that changes the slide." });
        return true;
      }
      api.updateScene({
        elements: result.elements,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      const direction = action.degrees < 0 ? "left" : "right";
      const amount = Number(Math.abs(action.degrees).toFixed(2));
      api.setToast({
        message: `Rotated ${action.title} ${direction} ${amount}°. Undo is available.`,
      });
      return true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      return true;
    }
  }, [api]);

  const focusProjectSearchTarget = useCallback((target: PendingProjectSearchTarget) => {
    if (!api) return;
    pendingProjectSearchTargetRef.current = target;
    void afterNextPaint().then(() => {
      // PDF mode centers its page background over two paints. Search wins on
      // the following paint so the exact text, not the page, remains focused.
      window.requestAnimationFrame(() => {
        if (
          pendingProjectSearchTargetRef.current !== target
          || activeSceneIdRef.current !== target.sceneId
        ) return;
        pendingProjectSearchTargetRef.current = null;
        const element = api.getSceneElements().find((candidate) => (
          candidate.id === target.elementId && !candidate.isDeleted
        ));
        if (!element) {
          api.setToast({ message: "That search result is no longer on the canvas." });
          return;
        }
        api.setActiveTool({ type: "selection" });
        api.updateScene({
          appState: replacementSelection([element.id]),
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        api.scrollToContent(element, { animate: true, duration: 250 });
      });
    });
  }, [api]);

  const loadSceneIntoEditor = useCallback((scene: SerializedScene) => {
    // In-place actions such as PDF rotation also enter here directly.
    // The readiness effect below will load the latest scene after startup.
    if (!api || api.getAppState().isLoading) return;
    const hydrationGeneration = beginSceneHydration();
    const sceneId = scene.id;
    // Snapshot first: a stored scene can intentionally share the same live
    // BinaryFiles object returned by Excalidraw after persistence. Clearing
    // that map below must not also erase the source files we are about to add.
    const canonicalFiles = { ...scene.files } as unknown as BinaryFiles;
    const canonicalElements = scene.elements as unknown as readonly ExcalidrawElement[];
    const displayScene = materializeClassroomTimeSceneForDisplay(
      canonicalElements,
      canonicalFiles,
      projectRef.current?.projectCalendar,
      deviceClassroomCalendarRef.current,
      Date.now(),
      createLocalId,
      editorThemeRef.current,
    );
    const liveAppState = api.getAppState();
    const editorPreferences = featurePreferencesRef.current;
    // Legacy projects may contain a wrapper-owned custom tool marker, but the
    // corresponding pointer overlay is React state and is not persisted.
    // Normalize a clone on read so hydration cannot revive a dead tool.
    // Excalidraw merges missing keys. A blank board must not inherit the
    // previous board's paper colour when switching projects or PDF pages.
    const hydratedAppState: Record<string, unknown> = {
      viewBackgroundColor: DEFAULT_BOARD_APPEARANCE.viewBackgroundColor,
      ...scene.appState,
    };
    // Some generated scenes (notably PDF pages) intentionally omit activeTool.
    // Excalidraw merges absent app-state keys, so an outgoing wrapper custom
    // tool would otherwise survive even though its React overlay was torn down.
    if (!hydratedAppState.activeTool && isPersistedWrapperTool(liveAppState.activeTool)) {
      hydratedAppState.activeTool = { ...liveAppState.activeTool };
    }
    const currentProject = projectRef.current;
    const outgoingSceneId = hydratedSceneIdRef.current;
    const outgoingSceneIsPdf = !!(
      outgoingSceneId
      && currentProject?.scenes[outgoingSceneId]?.pdfPage
    );
    if (
      workspaceModeRef.current === "pdf"
      && scene.pdfPage
      && !presentationRef.current
    ) {
      const rememberedPdfTool = pdfActiveToolRef.current;
      const retainedTool = (
        rememberedPdfTool && rememberedPdfTool.projectId === currentProject?.id
          ? rememberedPdfTool.tool
          : null
      )
        || (outgoingSceneIsPdf ? retainedPdfActiveTool(liveAppState.activeTool) : null)
        || retainedPdfActiveTool(hydratedAppState.activeTool);
      if (retainedTool) {
        hydratedAppState.activeTool = retainedTool;
        if (currentProject) {
          pdfActiveToolRef.current = {
            projectId: currentProject.id,
            tool: retainedTool,
          };
        }
      }
    }
    canonicalizePersistedWrapperTool(hydratedAppState);
    // Excalidraw's addFiles() is merge-only and its decoded-image cache is
    // keyed by file ID. Empty the live map before replacing the elements so
    // reopening a project with the same scene/file IDs cannot keep stale
    // image bytes or leak files from the previous scene. Adding after
    // updateScene also lets Excalidraw invalidate image caches against the new
    // elements that reference those IDs.
    const liveFiles = api.getFiles();
    for (const fileId of Object.keys(liveFiles)) delete liveFiles[fileId as FileId];
    classroomTimeTickFenceRef.current.push({
      sceneId,
      elementFingerprint: classroomTimeElementFingerprint(displayScene.elements),
      fileFingerprint: classroomTimeFileFingerprint(displayScene.files),
    });
    if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
    api.updateScene({
      elements: displayScene.elements,
      appState: {
        ...(hydratedAppState as unknown as AppState),
        penMode: editorPreferences.penOnly,
        penDetected: true,
        gridModeEnabled: editorPreferences.showGrid,
        objectsSnapModeEnabled: editorPreferences.snapToObjects,
        theme: editorThemeRef.current,
        stats: liveAppState.stats,
        openSidebar: liveAppState.openSidebar,
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    hydratedSceneIdRef.current = scene.id;
    api.addFiles(Object.values(displayScene.files));
    api.updateFrameRendering({ enabled: slideFramesVisibleRef.current, clip: false });
    api.history.clear();
    const hydrationBaseline = normalizedHydrationChange(
      scene,
      canonicalElements,
      api.getAppState(),
      canonicalFiles,
      transientDarkPdfFileIdsRef.current,
    );
    sceneHydrationBaselineRef.current = {
      generation: hydrationGeneration,
      snapshot: snapshotSceneHydrationChange(hydrationBaseline),
    };
    sceneHydrationOuterFrameRef.current = window.requestAnimationFrame(() => {
      sceneHydrationOuterFrameRef.current = null;
      if (
        sceneHydrationGenerationRef.current !== hydrationGeneration
        || projectRef.current?.activeSceneId !== sceneId
      ) return;
      // Excalidraw may deliver its initial onChange after updateScene returns.
      // Keep scene persistence suppressed through a second paint so the
      // startup "Saved locally" state cannot precede that hydration event.
      sceneHydrationInnerFrameRef.current = window.requestAnimationFrame(() => {
        sceneHydrationInnerFrameRef.current = null;
        if (
          sceneHydrationGenerationRef.current !== hydrationGeneration
          || projectRef.current?.activeSceneId !== sceneId
        ) return;
        switchingSceneRef.current = false;
        sceneInputBlockedRef.current = false;
        setIsSceneInputBlocked(false);
        sceneHydrationBaselineRef.current = null;
        if (workspaceModeRef.current === "pdf" && scene.pdfPage) {
          const background = api.getSceneElements().find(
            (element) => element.id === scene.pdfPage?.backgroundElementId,
          );
          if (background) {
            const rememberedZoom = pdfSharedZoomRef.current;
            if (rememberedZoom === null) {
              api.scrollToContent(background, { animate: false });
              pdfSharedZoomRef.current = normalizeSharedPdfZoom(api.getAppState().zoom.value);
            } else {
              const appState = api.getAppState();
              const viewport = centeredPdfViewport(
                background,
                appState.width,
                appState.height,
                rememberedZoom,
              );
              api.updateScene({
                appState: {
                  scrollX: viewport.scrollX,
                  scrollY: viewport.scrollY,
                  zoom: { value: viewport.zoom as AppState["zoom"]["value"] },
                },
                captureUpdate: CaptureUpdateAction.NEVER,
              });
            }
          }
        }
        // The dark-PDF effect may have rendered while the replacement scene
        // was still behind the imperative editor boundary. Re-run it only
        // after both hydration paints have completed so no display-only
        // update can re-enter Excalidraw's LayerUI during scene replacement.
        setDarkPdfDisplayRevision((revision) => revision + 1);
        const bufferedHydrationChange = bufferedHydrationChangeRef.current;
        const pendingSceneId = pendingScenePersistenceRef.current?.sceneId;
        if (
          bufferedHydrationChange
          && bufferedHydrationChange.sceneId === sceneId
          && (!pendingSceneId || pendingSceneId === sceneId)
        ) {
          bufferedHydrationChangeRef.current = null;
          // Replay the latest non-hydration onChange through the normal
          // persistence debounce. This keeps the editor's synthetic
          // hydration echo out of autosave while retaining a real edit made
          // before the second paint completed.
          queueScenePersistence(bufferedHydrationChange);
        } else if (bufferedHydrationChange) {
          // A buffer for another scene can coexist with a normal pending
          // snapshot from an earlier transition. Drain both in order now
          // that the project map already contains every scene; never drop the
          // cross-scene buffer by blindly clearing the ref.
          commitPendingScenePersistence();
          commitPendingScenePersistence();
        }
        if (!autosaveStartupReadyRef.current) {
          autosaveStartupReadyRef.current = true;
          if (
            !autosaveSuspendedRef.current
            && !autosaveDirtyRef.current
            && !autosaveSavingRef.current
            && !pendingScenePersistenceRef.current
          ) {
            setSaveStatus("saved");
          }
        }
        if (pendingFrameIdRef.current) {
          focusSlide(api, pendingFrameIdRef.current, true);
          pendingFrameIdRef.current = null;
        }
        if (pendingSlideFrameActionRef.current) {
          const pendingAction = pendingSlideFrameActionRef.current;
          pendingSlideFrameActionRef.current = null;
          if (
            pendingAction.sceneId === sceneId
            && featurePreferencesRef.current.slides
          ) runSlideFrameAction(pendingAction.action);
        }
        const pendingRotation = pendingSlideRotationActionRef.current;
        if (
          pendingRotation
          && pendingRotation.sceneId === sceneId
          && featurePreferencesRef.current.slides
          && runSlideRotationAction(pendingRotation)
        ) pendingSlideRotationActionRef.current = null;
        const pendingSearchTarget = pendingProjectSearchTargetRef.current;
        if (pendingSearchTarget?.sceneId === sceneId) {
          focusProjectSearchTarget(pendingSearchTarget);
        }
      });
    });
  }, [
    api,
    beginSceneHydration,
    commitPendingScenePersistence,
    focusProjectSearchTarget,
    queueScenePersistence,
    runSlideFrameAction,
    runSlideRotationAction,
  ]);

  useLayoutEffect(() => {
    if (!api || !project) return;
    // A fresh editor publishes its API before restoring initialData. That
    // library-only restore replaces the canvas with an empty scene. Keep
    // input and persistence blocked until it finishes, then let this effect
    // hydrate the latest requested page, even if the user navigated meanwhile.
    if (api.getAppState().isLoading) {
      const unsubscribe = api.onChange((_elements, state) => {
        if (state.isLoading) return;
        unsubscribe();
        setProjectHydrationRevision((revision) => revision + 1);
      });
      return unsubscribe;
    }
    const scene = project.scenes[project.activeSceneId];
    if (scene) loadSceneIntoEditor(scene);
  }, [api, project?.id, project?.activeSceneId, projectHydrationRevision, loadSceneIntoEditor]);

  useEffect(() => {
    if (!api || !project || switchingSceneRef.current || nativeImageExportOpenRef.current) return;
    const sceneId = hydratedSceneIdRef.current;
    if (!sceneId || classroomTimeSchedulerIndexRef.current.widgetCount === 0) return;
    const scene = project.scenes[sceneId];
    if (!scene) return;
    const liveElements = api.getSceneElementsIncludingDeleted();
    const liveFiles = api.getFiles();
    const canonical = canonicalizeClassroomTimeWidgetsForPersistence(
      liveElements,
      persistentFilesForScene(scene, liveFiles, transientDarkPdfFileIdsRef.current),
      project.projectCalendar,
      Date.now(),
      createLocalId,
    );
    const display = materializeClassroomTimeSceneForDisplay(
      canonical.elements,
      canonical.files,
      project.projectCalendar,
      deviceClassroomCalendarRef.current,
      Date.now(),
      createLocalId,
      editorThemeRef.current,
    );
    const filesToAdd = Object.values(display.files).filter((file) => (
      liveFiles[file.id]?.dataURL !== file.dataURL
    ));
    if (filesToAdd.length) api.addFiles(filesToAdd);
    for (const fileId of display.orphanedFileIds) delete liveFiles[fileId];
    if (classroomTimeElementFingerprint(display.elements)
      === classroomTimeElementFingerprint(liveElements)) return;
    classroomTimeTickFenceRef.current.push({
      sceneId,
      elementFingerprint: classroomTimeElementFingerprint(display.elements),
      fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
    });
    if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
    api.updateScene({
      elements: display.elements,
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }, [api, deviceClassroomCalendar, project?.id, project?.projectCalendar]);

  useEffect(() => {
    const frameId = pendingCreatedFrameIdRef.current;
    if (!frameId || !project) return;
    const slide = project.slideOrder.find((candidate) => candidate.frameId === frameId);
    if (!slide) return;
    pendingCreatedFrameIdRef.current = null;
    setActiveSlideId(slide.id);
  }, [project?.slideOrder]);

  // Direct projections (including clock edits) must protect exactly the
  // same Clear records as the debounced save, even on a different page.
  const projectWithCurrentUndo = useCallback((
    current: ClassroomProject | null,
    change: PendingScenePersistence,
    clearedSlides: readonly ClassroomSlide[] = [],
  ) => projectWithPendingScene(current, preserveDeletedForPendingPdfUndo(
    change, pendingPdfAnnotationClearTransaction(pendingPdfUndoRef.current)?.pages,
  )!, clearedSlides), []);

  // Project the very same file set as autosave, including retained Undo
  // tombstones, shared files and the original light PDF background. The
  // editor file cache also contains unused images, which cost no save space.
  const checkImageEdit = useCallback((change: PendingScenePersistence) => {
    const pending = pendingPdfUndoRef.current;
    const projected = projectWithCurrentUndo(projectRef.current, change, clearedBoardSlidesRef.current);
    if (!projected) throw new Error("The current project is unavailable.");
    assertImageEditFits(projected, pdfBytesRef.current, pending);
  }, [projectWithCurrentUndo]);

  const addCheckedImageFiles = useCallback((
    added: BinaryFileData[],
    elements: readonly ExcalidrawElement[],
  ) => {
    const sceneId = hydratedSceneIdRef.current;
    const scene = sceneId && projectRef.current?.scenes[sceneId];
    if (!api || !scene || switchingSceneRef.current) throw new Error("The canvas changed before the image was ready.");
    checkImageEdit({
      sceneId: scene.id,
      elements,
      appState: api.getAppState(),
      files: persistentFilesForScene(
        scene, mergeSceneFiles(api.getFiles(), added, []), transientDarkPdfFileIdsRef.current,
      ),
    });
    api.addFiles(added);
  }, [api, checkImageEdit]);

  // Native paste, image chooser and history changes can publish resized
  // bytes without going through addCheckedImageFiles. Remember only the
  // currently referenced, accepted payloads between debounced saves.
  const checkedSceneImagesRef = useRef<{
    generation: number;
    sceneId: string;
    urls: Map<FileId, DataURL>;
  } | null>(null);
  const finishNativeImageExport = useCallback(() => {
    preparingNativeImageExportRef.current = false;
    nativeImageExportOpenRef.current = false;
    if (restoreExportOptionsFocusRef.current) {
      restoreExportOptionsFocusRef.current = false;
      window.requestAnimationFrame(() => exportOptionsTriggerRef.current?.focus());
    }
    if (suspendDarkPdfDisplayRef.current) {
      suspendDarkPdfDisplayRef.current = false;
      setDarkPdfDisplayRevision((revision) => revision + 1);
    }
    const exportSceneId = hydratedSceneIdRef.current;
    window.requestAnimationFrame(() => {
      const currentProject = projectRef.current;
      if (
        !api
        || nativeImageExportOpenRef.current
        || !currentProject
        || !exportSceneId
        || hydratedSceneIdRef.current !== exportSceneId
        || switchingSceneRef.current
      ) return;
      const restored = materializeClassroomTimeSceneForDisplay(
        api.getSceneElementsIncludingDeleted(),
        api.getFiles(),
        currentProject.projectCalendar,
        deviceClassroomCalendarRef.current,
        Date.now(),
        createLocalId,
        editorThemeRef.current,
      );
      if (restored.addedFiles.length) api.addFiles([...restored.addedFiles]);
      for (const fileId of restored.orphanedFileIds) delete api.getFiles()[fileId];
      classroomTimeTickFenceRef.current.push({
        sceneId: exportSceneId,
        elementFingerprint: classroomTimeElementFingerprint(restored.elements),
        fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
      });
      if (classroomTimeTickFenceRef.current.length > 8) {
        classroomTimeTickFenceRef.current.shift();
      }
      api.updateScene({
        elements: restored.elements,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    });
  }, [api]);

  const handleChange = useCallback<NonNullable<ExcalidrawProps["onChange"]>>((elements, appState, files) => {
    if (autosavePageExitRef.current) return;
    if (api && appState.errorMessage === NATIVE_IMAGE_NOT_ADDED) {
      // Our file hook already reported this failure or cancelled a stale
      // image. Remove only its native modal and still save the cleanup.
      api.updateScene({ appState: { errorMessage: null }, captureUpdate: CaptureUpdateAction.NEVER });
    }
    if (nativeZenModeRef.current !== appState.zenModeEnabled) {
      nativeZenModeRef.current = appState.zenModeEnabled;
      setIsNativeZenMode(appState.zenModeEnabled);
    }
    if (presentationRef.current?.tool === "eraser" && api) {
      const activeSceneId = activeSceneIdRef.current;
      const protectedFrameIds = new Set(
        projectRef.current?.slideOrder.flatMap((slide) => (
          slide.sceneId === activeSceneId ? [slide.frameId] : []
        )) ?? [],
      );
      const protectedElements = protectPresentationSlideFrameElements(
        elements,
        protectedFrameIds,
        pendingScenePersistenceRef.current?.sceneId === activeSceneId
          ? pendingScenePersistenceRef.current.elements as readonly ExcalidrawElement[]
          : projectRef.current?.scenes[activeSceneId || ""]?.elements as readonly ExcalidrawElement[] | undefined,
      );
      if (protectedElements !== elements) {
        api.updateScene({
          elements: protectedElements,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        api.setToast({ message: "The slide boundary is protected. That eraser gesture inside the slide was cancelled." });
        return;
      }
    }
    const isNativeImageExportOpen = appState.openDialog?.name === "imageExport";
    if (isNativeImageExportOpen) {
      preparingNativeImageExportRef.current = false;
      nativeImageExportOpenRef.current = true;
    } else if (nativeImageExportOpenRef.current && !preparingNativeImageExportRef.current) {
      finishNativeImageExport();
    }
    const sidebarTab = appState.openSidebar?.name === "default" ? appState.openSidebar.tab : undefined;
    const redirectNativeSearchToProjectFind = sidebarTab === "search"
      && featurePreferencesRef.current.projectFind
      && !nativeCanvasSearchOpenRef.current;
    if (redirectNativeSearchToProjectFind) {
      api?.updateScene({
        appState: { openSidebar: { name: "default", tab: PROJECT_FIND_SIDEBAR_TAB } },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      setIsProjectFindOpen(true);
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
        const input = editorHostRef.current?.querySelector<HTMLInputElement>(".project-find-query");
        input?.focus();
        input?.select();
      }));
    } else {
      if (sidebarTab !== "search") nativeCanvasSearchOpenRef.current = false;
      const projectFindOpen = sidebarTab === PROJECT_FIND_SIDEBAR_TAB;
      if (!projectFindOpen) pendingProjectSearchTargetRef.current = null;
      setIsProjectFindOpen(projectFindOpen);
    }
    if (sidebarTab === PERSONAL_LIBRARY_SIDEBAR_TAB || sidebarTab === SCREENSHOT_SIDEBAR_TAB) {
      lastLibraryTabRef.current = sidebarTab;
    }
    const isNativeLibraryOpen = appState.openSidebar?.name === "default"
      && (sidebarTab === PERSONAL_LIBRARY_SIDEBAR_TAB || sidebarTab === SCREENSHOT_SIDEBAR_TAB);
    if (libraryOpenRef.current !== isNativeLibraryOpen) {
      libraryOpenRef.current = isNativeLibraryOpen;
      setIsLibraryOpen(isNativeLibraryOpen);
    }
    const sizePositionEnabled = featurePreferencesRef.current.sizePosition;
    if (!sizePositionEnabled && appState.stats.open) {
      api?.updateScene({
        appState: { stats: { ...appState.stats, open: false } },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
    setIsSizePositionOpen(sizePositionEnabled && appState.stats.open);
    setZoom(Math.round(appState.zoom.value * 100));
    setStrokeWidth(appState.currentItemStrokeWidth);
    setAreSlideFramesVisible(appState.frameRendering.enabled);
    const nextProbabilitySelection = summarizeSelectedProbabilityPieces(elements, appState.selectedElementIds);
    setProbabilitySelection((current) => {
      if (!current && !nextProbabilitySelection) return current;
      if (current?.coins === nextProbabilitySelection?.coins && current?.dice === nextProbabilitySelection?.dice && current?.spinners === nextProbabilitySelection?.spinners) return current;
      return nextProbabilitySelection;
    });
    const nextClassroomTimeSelection = selectedClassroomTimeWidget(elements, appState.selectedElementIds);
    setSelectedClassroomTime((current) => {
      if (!current && !nextClassroomTimeSelection) return current;
      if (
        current
        && nextClassroomTimeSelection
        && current.anchorId === nextClassroomTimeSelection.anchorId
        && current.ownerId === nextClassroomTimeSelection.ownerId
        && serializedValuesEqual(current.elementIds, nextClassroomTimeSelection.elementIds)
        && serializedValuesEqual(current.metadata, nextClassroomTimeSelection.metadata)
      ) return current;
      return nextClassroomTimeSelection;
    });
    setPresentationClassroomTimeSelection((remembered) => (
      updateRememberedPresentationClassroomTimeSelection(
        remembered,
        nextClassroomTimeSelection,
        {
          projectId: projectRef.current?.id || null,
          sceneId: hydratedSceneIdRef.current,
        },
      )
    ));
    setClassroomTimeActiveTarget((current) => classroomTimeActiveTargetAfterSelection(
      current,
      nextClassroomTimeSelection,
      presentationRef.current !== null,
    ));
    const containsBlockedContent = elements.some(
      (element) => isBlockedEmbeddedElementType(element.type) || !!element.link,
    );
    if (containsBlockedContent) {
      const safeElements = elements
        .filter((element) => !isBlockedEmbeddedElementType(element.type))
        .map((element) => element.link
          ? { ...element, link: null }
          : element) as readonly ExcalidrawElement[];
      api?.updateScene({ elements: safeElements, captureUpdate: CaptureUpdateAction.NEVER });
      api?.setToast({ message: "External links and web embeds are disabled in PatterDraw." });
      return;
    }
    const fencedSceneId = activeSceneIdRef.current;
    const tickFenceIndex = classroomTimeTickFenceRef.current.findIndex((fence) => (
      classroomTimeTickFenceMatches(fence, fencedSceneId, elements, files)
    ));
    if (tickFenceIndex >= 0) {
      classroomTimeTickFenceRef.current.splice(tickFenceIndex, 1);
      return;
    }
    if (fencedSceneId && classroomTimeTickFenceRef.current.some((fence) => fence.sceneId === fencedSceneId)) {
      classroomTimeTickFenceRef.current = classroomTimeTickFenceRef.current.filter(
        (fence) => fence.sceneId !== fencedSceneId,
      );
    }
    const alarmAuthorityFenceIndex = classroomTimeAlarmAuthorityFenceRef.current.findIndex((fence) => (
      classroomTimeTickFenceMatches(fence, fencedSceneId, elements, files)
    ));
    const alarmAuthorityPrepared = alarmAuthorityFenceIndex >= 0;
    if (alarmAuthorityPrepared) {
      classroomTimeAlarmAuthorityFenceRef.current.splice(alarmAuthorityFenceIndex, 1);
    } else if (fencedSceneId && classroomTimeAlarmAuthorityFenceRef.current.some(
      (fence) => fence.sceneId === fencedSceneId,
    )) {
      classroomTimeAlarmAuthorityFenceRef.current = classroomTimeAlarmAuthorityFenceRef.current.filter(
        (fence) => fence.sceneId !== fencedSceneId,
      );
    }
    if (switchingSceneRef.current) {
      const baseline = sceneHydrationBaselineRef.current;
      const sceneId = projectRef.current?.activeSceneId || activeSceneIdRef.current || null;
      const scene = sceneId
        ? (currentSceneRef.current?.id === sceneId
          ? currentSceneRef.current
          : projectRef.current?.scenes[sceneId])
        : null;
      if (
        baseline
        && baseline.generation === sceneHydrationGenerationRef.current
        && scene
        && scene.id === baseline.snapshot.sceneId
      ) {
        const normalized = normalizedHydrationChange(
          scene,
          elements,
          appState,
          files,
          transientDarkPdfFileIdsRef.current,
        );
        if (!hydrationChangeMatchesSnapshot(normalized, baseline.snapshot)) {
          // Keep only the newest callback. Synthetic hydration echoes match
          // the baseline and are ignored; a real edit is replayed after the
          // second hydration paint through queueScenePersistence().
          bufferedHydrationChangeRef.current = normalized;
        }
      }
      return;
    }
    if (
      workspaceModeRef.current === "pdf"
      && currentSceneRef.current?.pdfPage
      && currentSceneRef.current.id === activeSceneIdRef.current
    ) {
      pdfSharedZoomRef.current = normalizeSharedPdfZoom(appState.zoom.value);
      if (!presentationRef.current) {
        const retainedTool = retainedPdfActiveTool(appState.activeTool);
        const currentProject = projectRef.current;
        pdfActiveToolRef.current = retainedTool && currentProject
          ? { projectId: currentProject.id, tool: retainedTool }
          : null;
        if (retainedTool && retainedTool.locked !== appState.activeTool.locked) {
          api?.updateScene({
            appState: { activeTool: retainedTool },
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          return;
        }
      }
    }
    const preferences = featurePreferencesRef.current;
    const applyingPreferences = applyingEditorPreferencesRef.current;
    const wrapperPreferenceUpdateSettled = !!applyingPreferences
      && appState.penMode === applyingPreferences.penOnly
      && appState.gridModeEnabled === applyingPreferences.showGrid
      && appState.objectsSnapModeEnabled === applyingPreferences.snapToObjects;
    if (wrapperPreferenceUpdateSettled) applyingEditorPreferencesRef.current = null;
    // Excalidraw can emit an older app-state snapshot between two rapid
    // settings changes. Ignore that stale snapshot until the wrapper-owned
    // update lands; native toolbar/shortcut changes still flow back once the
    // pending update has settled.
    if (!applyingPreferences || wrapperPreferenceUpdateSettled) {
      if (appState.penMode !== preferences.penOnly) {
        setFeaturePreference("penOnly", appState.penMode);
      }
      if (appState.gridModeEnabled !== preferences.showGrid) {
        setFeaturePreference("showGrid", appState.gridModeEnabled);
      }
      if (appState.objectsSnapModeEnabled !== preferences.snapToObjects) {
        setFeaturePreference("snapToObjects", appState.objectsSnapModeEnabled);
      }
    }
    const activeToolType = appState.activeTool.type;
    if (
      lassoActiveRef.current
      && !(activeToolType === "custom" && appState.activeTool.customType === CLASSROOM_LASSO_TOOL)
    ) {
      lassoActiveRef.current = false;
      setIsLassoActive(false);
    }
    if (
      bucketFillActiveRef.current
      && !(activeToolType === "custom" && appState.activeTool.customType === CLASSROOM_BUCKET_FILL_TOOL)
    ) {
      bucketFillActiveRef.current = false;
      setIsBucketFillActive(false);
      if (appState.activeTool.locked) {
        // Bucket Fill locks its custom tool to remain repeatable. Native tools
        // inherit that flag unless we explicitly release it at this boundary.
        api?.updateScene({
          appState: {
            activeTool: { ...appState.activeTool, locked: false },
          },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        return;
      }
    }
    const previousToolType = activeToolTypeRef.current;
    if (activeToolType === "line" && previousToolType !== "line") {
      activeToolTypeRef.current = activeToolType;
      roughnessBeforeLineRef.current = appState.currentItemRoughness;
      if (appState.currentItemRoughness !== 0) {
        api?.updateScene({
          appState: { currentItemRoughness: 0 },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        return;
      }
    } else if (activeToolType !== "line" && previousToolType === "line") {
      activeToolTypeRef.current = activeToolType;
      const restoredRoughness = roughnessBeforeLineRef.current;
      roughnessBeforeLineRef.current = null;
      if (restoredRoughness !== null && appState.currentItemRoughness !== restoredRoughness) {
        api?.updateScene({
          appState: { currentItemRoughness: restoredRoughness },
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        return;
      }
    } else {
      activeToolTypeRef.current = activeToolType;
    }
    const sceneId = activeSceneIdRef.current;
    if (!sceneId) return;
    const currentProject = projectRef.current;
    const persistedAlarmScene = currentProject?.scenes[sceneId];
    // Check both sides. Removing the last timer must still cancel its alarm,
    // while ordinary drawing shouldn't read the registry or build job maps.
    const hasTimeMarkers = elements.some((element) => element.customData?.classroomTimeWidget);
    if (api && currentProject && persistedAlarmScene && !alarmAuthorityPrepared
      && (hasTimeMarkers || (persistedAlarmScene.elements as unknown as readonly ExcalidrawElement[])
        .some((element) => element.customData?.classroomTimeWidget))) {
      const ungroupedOwnerId = elements.reduce<string | null>((ownerId, element) => {
        if (ownerId || element.isDeleted) return ownerId;
        const classroomOwnerId = classroomTimeWidgetOwnerId(element);
        return classroomOwnerId && !element.groupIds.includes(classroomOwnerId)
          ? classroomOwnerId
          : null;
      }, null);
      const now = Date.now();
      const alarmElements = ungroupedOwnerId
        ? ungroupClassroomTimeWidget(
            elements,
            ungroupedOwnerId,
            now,
            currentProject.projectCalendar,
            editorThemeRef.current,
          )
        : elements;
      const previousElements = persistedAlarmScene.elements as unknown as readonly ExcalidrawElement[];
      const previousDescriptors = activeClassroomTimeAlarmDescriptors(
        currentProject.id,
        previousElements,
      );
      const nextDescriptors = activeClassroomTimeAlarmDescriptors(
        currentProject.id,
        alarmElements,
      );
      const nextById = new Map(nextDescriptors.map((descriptor) => [descriptor.id, descriptor]));
      const cancellationByKey = new Map<string, ClassroomAlarmIdentity>();
      for (const descriptor of previousDescriptors) {
        const next = nextById.get(descriptor.id);
        if (next && classroomAlarmJobMatchesDescriptor(
          classroomAlarmJobFromDescriptor(descriptor),
          next,
        )) continue;
        const identity = {
          sourceProjectId: currentProject.id,
          ownerId: descriptor.ownerId,
          target: descriptor.target,
        } as const;
        cancellationByKey.set(`${identity.ownerId}:${identity.target}`, identity);
      }
      const previousOwners = new Set(previousElements.flatMap((element) => {
        if (element.isDeleted) return [];
        const metadata = classroomTimeWidgetMetadata(element);
        return metadata ? [metadata.ownerId] : [];
      }));
      const nextOwners = new Set(alarmElements.flatMap((element) => {
        if (element.isDeleted) return [];
        const metadata = classroomTimeWidgetMetadata(element);
        return metadata ? [metadata.ownerId] : [];
      }));
      for (const ownerId of previousOwners) {
        if (nextOwners.has(ownerId) && ownerId !== ungroupedOwnerId) continue;
        for (const target of ["timer", "pomodoro"] as const) {
          cancellationByKey.set(`${ownerId}:${target}`, {
            sourceProjectId: currentProject.id,
            ownerId,
            target,
          });
        }
      }
      const cancellationIdentities = [...cancellationByKey.values()];
      if (cancellationIdentities.length) {
        const fileFingerprint = classroomTimeFileFingerprint(files);
        const cancellationExpectation = classroomAlarmCancellationExpectation(
          previousDescriptors,
          cancellationIdentities,
          completedClassroomTimeAlarmGenerationsForElements(
            currentProject.id,
            previousElements,
            now,
          ),
          now,
        );
        const cancellationFence: ClassroomTimeSchedulerPublicationFence = {
          project: currentProject,
          activeSceneId: sceneId,
          hydrationGeneration: sceneHydrationGenerationRef.current,
          operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
          elementFingerprint: classroomTimeElementFingerprint(elements),
          fileFingerprint,
        };
        void (async () => {
          try {
            const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
              cancellationExpectation.jobs,
              cancellationExpectation.completedGenerations,
              cancellationExpectation.absentIdentities,
              now,
            );
            if (cancellation.status !== "persisted") {
              throw new Error("The canvas change could not be saved because its alarms could not be cancelled durably.");
            }
            const currentSceneId = hydratedSceneIdRef.current;
            const publicationIsCurrent = classroomTimeSchedulerPublicationFenceMatches(
              cancellationFence,
              {
                project: projectRef.current,
                activeSceneId: currentSceneId,
                hydrationGeneration: sceneHydrationGenerationRef.current,
                operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
                elementFingerprint: currentSceneId
                  ? classroomTimeElementFingerprint(api.getSceneElementsIncludingDeleted())
                  : null,
                fileFingerprint: currentSceneId
                  ? classroomTimeFileFingerprint(api.getFiles())
                  : null,
              },
              switchingSceneRef.current,
            );
            if (!publicationIsCurrent) {
              const liveSceneId = hydratedSceneIdRef.current;
              if (
                projectRef.current?.id === currentProject.id
                && liveSceneId
                && liveSceneId === projectRef.current.activeSceneId
                && !switchingSceneRef.current
              ) {
                const liveElements = api.getSceneElementsIncludingDeleted();
                const safeLiveElements = pauseClassroomTimeElementsWithoutMatchingAlarmJob(
                  liveElements,
                  currentProject.id,
                  readClassroomAlarmRegistry(),
                  Date.now(),
                  classroomTimeStagedTransactionIdsRef.current,
                );
                if (safeLiveElements !== liveElements) {
                  classroomTimeAlarmAuthorityFenceRef.current.push({
                    sceneId: liveSceneId,
                    elementFingerprint: classroomTimeElementFingerprint(safeLiveElements),
                    fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
                  });
                  if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
                    classroomTimeAlarmAuthorityFenceRef.current.shift();
                  }
                  api.updateScene({
                    elements: safeLiveElements,
                    captureUpdate: CaptureUpdateAction.NEVER,
                  });
                }
              }
              return;
            }
            const safeElements = pauseClassroomTimeElementsWithoutMatchingAlarmJob(
              alarmElements,
              currentProject.id,
              cancellation.registry,
              Date.now(),
              classroomTimeStagedTransactionIdsRef.current,
            );
            classroomTimeAlarmAuthorityFenceRef.current.push({
              sceneId,
              elementFingerprint: classroomTimeElementFingerprint(safeElements),
              fileFingerprint,
            });
            if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
              classroomTimeAlarmAuthorityFenceRef.current.shift();
            }
            api.updateScene({
              elements: safeElements,
              captureUpdate: CaptureUpdateAction.NEVER,
            });
            // Registry reconciliation only visits surviving owners. Retire
            // removed identities after this exact cancellation and publication.
            for (const identity of cancellation.receipt?.identities ?? []) {
              if (!nextOwners.has(identity.ownerId)) {
                supersededClassroomAlarmIdentityKeysRef.current.delete(classroomAlarmIdentityKey(identity));
              }
            }
          } catch (error) {
            setErrorMessage(error instanceof Error ? error.message : String(error));
          }
        })();
        return;
      }
      const registry = pendingAlarmReadRef.current ? null : tryReadClassroomAlarmRegistry();
      if (!registry && previousDescriptors.length) deferAlarmRead();
      const safeElements = pauseClassroomTimeElementsWithoutMatchingAlarmJob(
        alarmElements,
        currentProject.id,
        registry,
        now,
        classroomTimeStagedTransactionIdsRef.current,
        previousDescriptors,
      );
      if (safeElements !== elements) {
        api.updateScene({
          elements: safeElements,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        return;
      }
    }
    const currentProjectId = projectRef.current?.id;
    if (currentProjectId && (hasTimeMarkers
      || classroomTimeSchedulerIndexRef.current.projectId !== currentProjectId
      || classroomTimeSchedulerIndexRef.current.scenes.has(sceneId))) {
      const nextSchedulerIndex = updateClassroomTimeSchedulerSceneIndex(
        classroomTimeSchedulerIndexRef.current,
        currentProjectId,
        sceneId,
        elements,
      );
      classroomTimeSchedulerIndexRef.current = nextSchedulerIndex;
    }
    const persistedScene = currentSceneRef.current?.id === sceneId
      ? currentSceneRef.current
      : null;
    const persistentBackgroundElements = persistedScene
      ? canonicalizePdfBackgroundForPersistence(
        persistedScene,
        elements as unknown as readonly Record<string, unknown>[],
      ) as unknown as readonly ExcalidrawElement[]
      : elements;
    const wrapperSafePersistentElements = detachElementsFromSlideFrames(persistentBackgroundElements);
    const wrapperSafePersistentFiles = persistedScene
      ? persistentFilesForScene(
          persistedScene,
          files,
          transientDarkPdfFileIdsRef.current,
        )
      : files;
    const persistentScene = canonicalizeClassroomTimeWidgetsForPersistence(
      wrapperSafePersistentElements,
      wrapperSafePersistentFiles,
      projectRef.current?.projectCalendar,
      Date.now(),
      createLocalId,
    );
    if (api && persistedScene) {
      const generation = sceneHydrationGenerationRef.current;
      const last = checkedSceneImagesRef.current;
      const previous = last?.generation === generation && last.sceneId === sceneId ? last.urls : null;
      const urls = new Map<FileId, DataURL>();
      const changed = new Set<FileId>();
      // Use the live file identities for detecting changes and for rollback.
      // Auto-themed clocks may get a fresh light-theme ID each time their
      // content is canonicalized, including every notification during ink.
      for (const element of wrapperSafePersistentElements) {
        // Deleted records can remain in native history without counting
        // towards this save. Recheck the file when it becomes live again.
        if (element.type !== "image" || !element.fileId || element.isDeleted) continue;
        const id = element.fileId;
        const url = wrapperSafePersistentFiles[id]?.dataURL;
        if (!url || urls.has(id)) continue;
        urls.set(id, url);
        const accepted = previous ? previous.get(id) : persistedScene.files[id]?.dataURL;
        if (url !== accepted) changed.add(id);
      }
      if (changed.size) {
        try {
          checkImageEdit({ sceneId, appState, elements: persistentScene.elements, files: persistentScene.files });
        } catch (error) {
          // Keep intervening ink and prior images. Only roll back the files
          // that this native edit would introduce, before queuing any save.
          const prior = pendingScenePersistenceRef.current;
          const priorElements = prior?.sceneId === sceneId ? prior.elements
            : persistedScene.elements as unknown as readonly ExcalidrawElement[];
          const priorById = new Map(priorElements.map((element) => [element.id, element]));
          const restored = elements.flatMap((element): ExcalidrawElement[] => {
            if (element.type !== "image" || !element.fileId || !changed.has(element.fileId)) return [element];
            const before = priorById.get(element.id);
            return before?.type === "image" && before.fileId && !changed.has(before.fileId) ? [before] : [];
          });
          api.updateScene({ elements: restored, captureUpdate: CaptureUpdateAction.NEVER });
          setErrorMessage(error instanceof Error ? error.message : String(error));
          return;
        }
      }
      checkedSceneImagesRef.current = { generation, sceneId, urls };
    }
    const displayFileId = persistedScene
      && !suspendDarkPdfDisplayRef.current
      ? darkPdfDisplayFileIdsRef.current.get(sceneId)
      : undefined;
    const editorBackgroundElements = persistedScene
      ? canonicalizePdfBackground(
        persistedScene,
        elements as unknown as readonly Record<string, unknown>[],
        displayFileId,
      ) as unknown as readonly ExcalidrawElement[]
      : elements;
    const editorElements = detachElementsFromSlideFrames(editorBackgroundElements);
    queueScenePersistence({
      sceneId,
      elements: persistentScene.elements,
      appState,
      files: persistentScene.files,
    });
    const elementGestureInProgress = !!(
      appState.newElement
      || appState.resizingElement
      || appState.isResizing
      || appState.isRotating
      || appState.multiElement
    );
    if (api && editorElements !== elements && !elementGestureInProgress) {
      window.cancelAnimationFrame(slideDetachmentFrameRef.current);
      slideDetachmentFrameRef.current = window.requestAnimationFrame(() => {
        if (switchingSceneRef.current || activeSceneIdRef.current !== sceneId) return;
        const liveElements = api.getSceneElementsIncludingDeleted();
        const liveScene = currentSceneRef.current?.id === sceneId
          ? currentSceneRef.current
          : null;
        const liveDisplayFileId = liveScene
          && !suspendDarkPdfDisplayRef.current
          ? darkPdfDisplayFileIdsRef.current.get(sceneId)
          : undefined;
        const liveBackgroundSafeElements = liveScene
          ? canonicalizePdfBackground(
            liveScene,
            liveElements as unknown as readonly Record<string, unknown>[],
            liveDisplayFileId,
          ) as unknown as readonly ExcalidrawElement[]
          : liveElements;
        const liveDetachedElements = detachElementsFromSlideFrames(liveBackgroundSafeElements);
        if (liveDetachedElements === liveElements) return;
        api.updateScene({
          elements: liveDetachedElements,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      });
    }
  }, [api, checkImageEdit, deferAlarmRead, finishNativeImageExport, queueScenePersistence, setFeaturePreference]);

  const toggleLibrary = useCallback(() => {
    if (!api) return;
    const nextOpen = api.toggleSidebar({ name: "default", tab: lastLibraryTabRef.current });
    libraryOpenRef.current = nextOpen;
    setIsLibraryOpen(nextOpen);
  }, [api]);

  const focusSidebarSearchInput = useCallback((
    selector: string,
    preserveFocusedControlWithin?: string,
  ) => {
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      const input = editorHostRef.current?.querySelector<HTMLInputElement>(selector);
      const focusedElement = document.activeElement;
      if (
        input
        && focusedElement instanceof HTMLElement
        && focusedElement !== input
        && preserveFocusedControlWithin
        && focusedElement.closest(preserveFocusedControlWithin)
      ) {
        return;
      }
      input?.focus();
      input?.select();
    }));
  }, []);

  const openProjectFind = useCallback(() => {
    if (!api || !featurePreferencesRef.current.projectFind) return;
    nativeCanvasSearchOpenRef.current = false;
    commitPendingScenePersistence();
    api.updateScene({
      appState: { openSidebar: { name: "default", tab: PROJECT_FIND_SIDEBAR_TAB } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setIsProjectFindOpen(true);
    // The sidebar can take two render frames to mount. Respect a user who
    // deliberately reaches another Project Find control before that delayed
    // autofocus runs instead of pulling focus back to the query.
    focusSidebarSearchInput(".project-find-query", ".project-find-panel");
  }, [api, commitPendingScenePersistence, focusSidebarSearchInput]);

  const toggleProjectFind = useCallback(() => {
    if (!api || !featurePreferencesRef.current.projectFind) return;
    const open = api.getAppState().openSidebar?.name === "default"
      && api.getAppState().openSidebar?.tab === PROJECT_FIND_SIDEBAR_TAB;
    if (open) {
      pendingProjectSearchTargetRef.current = null;
      api.updateScene({
        appState: { openSidebar: null },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      setIsProjectFindOpen(false);
      window.requestAnimationFrame(() => projectFindTriggerRef.current?.focus());
      return;
    }
    openProjectFind();
  }, [api, openProjectFind]);

  const openCurrentCanvasSearch = useCallback(() => {
    if (!api || !featurePreferencesRef.current.projectFind) return;
    nativeCanvasSearchOpenRef.current = true;
    api.updateScene({
      appState: { openSidebar: { name: "default", tab: "search" } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setIsProjectFindOpen(false);
    focusSidebarSearchInput(".layer-ui__search input");
  }, [api, focusSidebarSearchInput]);

  const toggleSizePosition = useCallback(() => {
    if (!api) return;
    const appState = api.getAppState();
    const open = !appState.stats.open;
    api.updateScene({
      appState: {
        stats: {
          open,
          panels: appState.stats.panels || 3,
        },
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setIsSizePositionOpen(open);
  }, [api]);

  useEffect(() => {
    if (!api || featurePreferences.sizePosition || !api.getAppState().stats.open) return;
    api.updateScene({
      appState: { stats: { ...api.getAppState().stats, open: false } },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setIsSizePositionOpen(false);
  }, [api, featurePreferences.sizePosition]);

  useEffect(() => {
    const host = editorHostRef.current;
    if (!host) return;
    const applyAccessibleLabel = () => {
      const panel = host.querySelector<HTMLElement>(".exc-stats");
      if (!panel) return;
      panel.setAttribute("role", "region");
      panel.setAttribute("aria-label", "Size & Position");
      panel.querySelector(".title h2")?.setAttribute("aria-label", "Size & Position");
      const inputLabels: Record<string, string> = {
        X: "X position",
        Y: "Y position",
        W: "Width",
        H: "Height",
        A: "Angle",
      };
      for (const container of Array.from(panel.querySelectorAll<HTMLElement>(".drag-input-container"))) {
        const label = inputLabels[container.dataset.testid || ""];
        if (!label) continue;
        const input = container.querySelector<HTMLInputElement>("input.drag-input");
        input?.setAttribute("aria-label", label);
      }
    };
    applyAccessibleLabel();
    const observer = new MutationObserver(applyAccessibleLabel);
    observer.observe(host, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isSizePositionOpen]);

  useEffect(() => {
    if (!api || featurePreferences.projectFind) return;
    pendingProjectSearchTargetRef.current = null;
    const sidebar = api.getAppState().openSidebar;
    if (sidebar?.name !== "default" || (sidebar.tab !== PROJECT_FIND_SIDEBAR_TAB && sidebar.tab !== "search")) return;
    api.updateScene({
      appState: { openSidebar: null },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    setIsProjectFindOpen(false);
  }, [api, featurePreferences.projectFind]);

  useEffect(() => {
    if (!projectFindShortcutBridge) return;
    projectFindShortcutBridge.enabled = !presentation && featurePreferences.projectFind;
    projectFindShortcutBridge.open = openProjectFind;
    return () => {
      if (projectFindShortcutBridge.open !== openProjectFind) return;
      projectFindShortcutBridge.enabled = false;
      projectFindShortcutBridge.open = null;
    };
  }, [featurePreferences.projectFind, openProjectFind, presentation]);

  useEffect(() => {
    if (!shortcutHelpBridge) return;
    shortcutHelpBridge.open = openShortcutHelp;
    return () => {
      if (shortcutHelpBridge.open === openShortcutHelp) {
        shortcutHelpBridge.open = null;
      }
    };
  }, [openShortcutHelp]);

  useEffect(() => {
    if (featurePreferences.insert) return;
    setEquationEditor(null);
    setMermaidEditor(null);
  }, [featurePreferences.insert]);

  useEffect(() => {
    if (featurePreferences.mathTools) return;
    const lassoWasActive = lassoActiveRef.current;
    lassoActiveRef.current = false;
    preparedLassoSelectionRef.current = null;
    setIsLassoActive(false);
    setLassoGeometryFactory(null);
    setLassoInitialSelection(null);
    setIsMathToolsOpen(false);
    setIsCalculatorOpen(false);
    setClassroomTimeDialog(null);
    setIsGeoGonOpen(false);
    setMathToolEdit(null);
    setMathInteraction(null);
    setIsProbabilitySpinning(false);
    setSpinnerPointerAnimations([]);
    if (lassoWasActive) api?.setActiveTool({ type: "selection" });
  }, [api, featurePreferences.mathTools]);

  useEffect(() => {
    if (featurePreferences.library) return;
    setIsScreenshotCaptureActive(false);
    if (libraryOpenRef.current && api) {
      api.toggleSidebar({ name: "default", force: false });
    }
    libraryOpenRef.current = false;
    setIsLibraryOpen(false);
  }, [api, featurePreferences.library]);

  const handleLibraryChange = useCallback((libraryItems: LibraryItems) => {
    const safeLibraryItems = sanitizeLibraryItems(libraryItems);
    const pendingTransfer = pendingClassroomTimeLibraryTransferRef.current;
    const transfer = pendingTransfer && pendingTransfer.expiresAt >= Date.now()
      ? applyClassroomTimeLibraryTransferIntent(safeLibraryItems, pendingTransfer)
      : { items: safeLibraryItems, matchedItemId: null };
    if (!pendingTransfer || pendingTransfer.expiresAt < Date.now() || transfer.matchedItemId) {
      pendingClassroomTimeLibraryTransferRef.current = null;
    }
    const preparedLibraryItems = transfer.items;
    libraryItemIdsRef.current = new Set(preparedLibraryItems.map((item) => item.id));
    if (preparedLibraryItems !== libraryItems && api) {
      if (safeLibraryItems !== libraryItems) {
        api.setToast({ message: "Unsupported or unsafe content was removed from the library." });
      }
      const preparedById = new Map(preparedLibraryItems.map((item) => [item.id, item]));
      void api.updateLibrary({
        libraryItems: (current) => {
          const safe = sanitizeLibraryItems(current);
          return safe.map((item) => preparedById.get(item.id) ?? item) as LibraryItems;
        },
        merge: false,
      }).catch((error) => {
        setErrorMessage(`Personal library could not be cleaned: ${error instanceof Error ? error.message : String(error)}`);
      });
    }
    const persistence = saveLibraryItems(preparedLibraryItems);
    libraryPersistencePromiseRef.current = persistence;
    void persistence.catch((error) => {
      setErrorMessage(`Personal library could not be saved: ${error instanceof Error ? error.message : String(error)}`);
    });
  }, [api]);

  const openLoadedProject = useCallback(async (
    loaded: LoadedClassroomProject,
    operation?: FileOpenOperation,
    forceOverwriteProtectedCopy = false,
    {
      keepOutgoingInRecents = false,
      consumeRecent,
      createClassBlock,
      remountEditor = false,
    }: {
      keepOutgoingInRecents?: boolean;
      consumeRecent?: RecentProjectSummary;
      createClassBlock?: ClassBlock;
      remountEditor?: boolean;
    } = {},
  ): Promise<boolean> => {
    const isCurrentOperation = () => !operation || isCurrentFileOpenOperation(operation);
    if (!isCurrentOperation()) return false;
    // A user can draw before the outgoing scene's two hydration paints have
    // completed. Fold that buffered edit into the old project before this
    // replacement starts, rather than clearing it below with the other
    // pending scene state.
    const outgoingProject = commitLiveScenePersistence(
      hydratedSceneIdRef.current || activeSceneIdRef.current || projectRef.current?.activeSceneId || "",
    );
    const outgoingPdfBytes = pdfBytesRef.current;
    const outgoingBlock = activeClass?.projectId === outgoingProject?.id ? activeClass?.block : undefined;
    const preserveOutgoing = keepOutgoingInRecents || Boolean(outgoingBlock);
    if (preserveOutgoing && outgoingProject) {
      try {
        assertAlarmWriteAuthority(outgoingProject);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
        return false;
      }
    }
    const parkProject = preserveOutgoing && outgoingProject
      && outgoingProject.id !== loaded.project.id
      && (outgoingBlock || projectNeedsSwitchProtection(outgoingProject))
      ? { project: outgoingProject, pdfBytes: outgoingPdfBytes }
      : undefined;
    flushAutosave(true);
    await autosaveQueueRef.current.catch(() => undefined);
    if (!isCurrentOperation()) return false;
    // The completed write may have rejected an older same-tab timer snapshot
    // or scheduled the ordinary urgent follow-up. Drain that newest outgoing
    // tuple before alarm cancellation yields to another browser task; the
    // replacement save below must not race an orphaned autosave timer.
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    if (!autosaveSuspendedRef.current && autosaveDirtyRef.current) {
      flushAutosave(true);
      await autosaveQueueRef.current.catch(() => undefined);
      if (!isCurrentOperation()) return false;
    }
    const resumePdf = Boolean(consumeRecent && featurePreferencesRef.current.pdf
      && loaded.project.scenes[loaded.project.activeSceneId]?.pdfPage);
    let startupProject = resumePdf ? loaded.project : projectForBoardStartup(loaded.project, Boolean(consumeRecent?.classBlock));
    const replacedAlarmExpectation = replacedClassroomTimeAlarmCancellationExpectation(
      outgoingProject ?? null,
      startupProject,
    );
    let outgoingCancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null = null;
    const restoreOutgoingAlarmsAfterAbandon = async () => {
      const receipt = outgoingCancellationReceipt;
      outgoingCancellationReceipt = null;
      return restoreAbandonedOpenClassroomAlarms(receipt, outgoingProject ?? null);
    };
    if (replacedAlarmExpectation.jobs.length
      || replacedAlarmExpectation.completedGenerations.length
      || replacedAlarmExpectation.absentIdentities.length) {
      const cancelled = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
        replacedAlarmExpectation.jobs,
        replacedAlarmExpectation.completedGenerations,
        replacedAlarmExpectation.absentIdentities,
        Date.now(),
      );
      if (cancelled.status !== "persisted" || !cancelled.receipt) {
        if (isCurrentOperation()) {
          setErrorMessage("The project was not opened because its classroom alarms could not be reconciled durably.");
        }
        return false;
      }
      outgoingCancellationReceipt = cancelled.receipt;
      if (!isCurrentOperation()) {
        if (!await restoreOutgoingAlarmsAfterAbandon()) {
          setErrorMessage("The superseded project open was stopped, but its prior classroom timers had to be paused because their exact alarm schedule could not be restored.");
        }
        return false;
      }
    }
    let preparedAlarms: PreparedClassroomAlarmPublication;
    try {
      preparedAlarms = await prepareClassroomAlarmPublication(
        startupProject,
        Date.now(),
        { resolvePersistedTransactions: true },
      );
    } catch (error) {
      if (!await restoreOutgoingAlarmsAfterAbandon()) {
        setErrorMessage("The project was not opened, and its prior classroom timers had to be paused because their exact alarm schedule could not be restored.");
      }
      throw error;
    }
    if (preparedAlarms.availability === "unavailable") {
      trackPreparedClassroomAlarmReceipts(preparedAlarms.deferredReceipts);
      if (preparedAlarms.deferredReceipts.length) deferAlarmRead();
      if (!await restoreOutgoingAlarmsAfterAbandon()) {
        setErrorMessage("The project was not opened, and its prior classroom timers had to be paused because their exact alarm schedule could not be restored.");
      } else if (isCurrentOperation()) {
        setErrorMessage("The project was not opened because classroom alarm storage could not be read safely. Try again after checking browser storage.");
      }
      return false;
    }
    trackPreparedClassroomAlarmReceipts(preparedAlarms.receipts);
    startupProject = preparedAlarms.project;
    if (!isCurrentOperation()) {
      if (!await rollbackPreparedClassroomAlarmReceipts(preparedAlarms.receipts)) {
        setErrorMessage("A superseded project-open alarm preparation could not be rolled back durably.");
      }
      if (!await restoreOutgoingAlarmsAfterAbandon()) {
        setErrorMessage("The superseded project open was stopped, but its prior classroom timers had to be paused because their exact alarm schedule could not be restored.");
      }
      return false;
    }
    // A replacement saves before mounting the project. Stop here if the
    // final registry snapshot already proves that write would be stale.
    if (preparedAlarms.supersededIdentities.length) {
      const rolledBack = await rollbackPreparedClassroomAlarmReceipts(preparedAlarms.receipts);
      const restored = await restoreOutgoingAlarmsAfterAbandon();
      if (isCurrentOperation()) {
        setErrorMessage(rolledBack && restored
          ? "The project was not opened because a newer classroom timer change was saved in another tab. Reload the newer project first."
          : "The project was not opened because its timers changed in another tab. Some prior alarms could not be restored.");
      }
      return false;
    }
    // Once replacement owns autosave, finish it before accepting another
    // user cancellation. Otherwise the mounted editor can be left suspended.
    if (operation) {
      busyCancelRef.current = null;
      setBusyCanCancel(false);
    }
    pendingFrameIdRef.current = null;
    pendingProjectSearchTargetRef.current = null;
    pendingSlideFrameActionRef.current = null;
    pendingSlideRotationActionRef.current = null;
    setSlideRotationTargetId(null);
    pendingScenePersistenceRef.current = null;
    if (scenePersistenceTimerRef.current !== null) {
      window.clearTimeout(scenePersistenceTimerRef.current);
      scenePersistenceTimerRef.current = null;
    }
    autosaveDirtyRef.current = false;
    autosaveUrgentRef.current = false;
    autosaveContentBytesRef.current = 0;
    autosaveLastDurationMsRef.current = 0;
    if (autosaveTimerRef.current !== null) {
      window.clearTimeout(autosaveTimerRef.current);
      autosaveTimerRef.current = null;
    }
    autosaveSuspendedRef.current = true;
    autosaveSuspensionGenerationRef.current = operation?.generation ?? null;
    autosaveSavingRef.current = false;
    autosaveCoveredSnapshotRef.current = null;
    let replacementSaved = false;
    let recoveredBlock: ClassBlock | undefined;
    let measuredReplacementBytes = 0;
    let replacementConflict: AutosaveConflictError | null = null;
    autosaveSavingRef.current = true;
    autosaveCoveredSnapshotRef.current = {
      project: startupProject,
      pdfBytes: loaded.pdfBytes,
    };
    const replacementSave = saveAutosave(
      startupProject,
      loaded.pdfBytes,
      {
        prepared: true,
        onContentMeasured: (bytes) => { measuredReplacementBytes = bytes; },
        forceOverwrite: forceOverwriteProtectedCopy,
        unreadableTarget: unreadableTargetRef.current,
        replacePdfBlobs: true,
        signal: operation?.signal,
        parkProject,
        consumeRecent,
        createClassBlock,
        precommitGuard: () => {
          assertAlarmWriteAuthority(startupProject);
          if (!preserveOutgoing) return;
          if (outgoingProject) assertAlarmWriteAuthority(outgoingProject);
          if (
            pdfBytesRef.current !== outgoingPdfBytes
            || (
              projectRef.current !== outgoingProject
              && !autosaveManifestsMatch(outgoingProject ?? undefined, projectRef.current ?? undefined)
            )
            || autosaveSuspensionGenerationRef.current !== operation?.generation
          ) {
            throw new Error("The current project changed during the switch. Try again.");
          }
        },
      },
    ).then((contentSize) => {
      recoveredBlock = contentSize.recoveredBlock;
      autosaveContentBytesRef.current = contentSize.totalBytes;
    });
    autosaveQueueRef.current = replacementSave;
    try {
      await replacementSave;
      if (isCurrentOperation()) replacementSaved = true;
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        if (error instanceof AutosaveConflictError) {
          replacementConflict = error;
          setAutosaveWarning(null);
          setErrorMessage(null);
        } else {
          reportAutosaveFailure(error, { reannounce: true });
        }
      }
    }
    if (autosaveQueueRef.current === replacementSave) autosaveSavingRef.current = false;
    if (!isCurrentOperation()) {
      if (!await rollbackPreparedClassroomAlarmReceipts(preparedAlarms.receipts)) {
        setErrorMessage("A superseded project-open alarm preparation could not be rolled back durably.");
      }
      if (!await restoreOutgoingAlarmsAfterAbandon()) {
        setErrorMessage("The superseded project open was stopped, but its prior classroom timers had to be paused because their exact alarm schedule could not be restored.");
      }
      return false;
    }
    if ((preserveOutgoing || consumeRecent || createClassBlock) && !replacementSaved) {
      await rollbackPreparedClassroomAlarmReceipts(preparedAlarms.receipts);
      const restored = await restoreOutgoingAlarmsAfterAbandon();
      if (!isCurrentOperation()) return false;
      autosaveSuspendedRef.current = Boolean(replacementConflict);
      autosaveSuspensionGenerationRef.current = null;
      autosaveCoveredSnapshotRef.current = null;
      autosaveDirtyRef.current = true;
      autosaveNeedsUnloadWarningRef.current = true;
      setSaveStatus("error");
      if (replacementConflict) {
        setAutosaveRecoveryKind("conflict");
        setAutosaveRecoveryDetail(replacementConflict.message);
      }
      if (!restored) setErrorMessage("The project stayed open, but some classroom timers had to be paused.");
      return false;
    }
    if (!replacementSaved) {
      autosaveCoveredSnapshotRef.current = null;
      autosaveNeedsUnloadWarningRef.current = true;
    } else {
      setAutosaveWarning(null);
      autosaveNeedsUnloadWarningRef.current = false;
    }
    pendingScenePersistenceRef.current = null;
    if (scenePersistenceTimerRef.current !== null) {
      window.clearTimeout(scenePersistenceTimerRef.current);
      scenePersistenceTimerRef.current = null;
    }
    // Do not enter the hydration-suppression window until this operation is
    // still current and ready to commit. A superseded archive must not leave
    // the previous editor stuck with switchingSceneRef=true.
    finalizePendingPdfUndo();
    stopPresentationRef.current?.();
    beginSceneHydration();
    // The outgoing editor (including a temporary blank during an import)
    // can finish its own hydration while the replacement save is pending.
    // Only the incoming editor may mark the newly published project ready.
    autosaveStartupReadyRef.current = false;
    pdfBytesRef.current = loaded.pdfBytes;
    // Storage events during the replacement save still saw the outgoing project.
    const publishedRegistry = tryReadClassroomAlarmRegistry();
    const superseded = publishedRegistry
      ? newerClassroomAlarmIdentitiesInProject(startupProject, publishedRegistry)
      : preparedAlarms.supersededIdentities;
    supersededClassroomAlarmIdentityKeysRef.current = new Set(superseded.map(classroomAlarmIdentityKey));
    if (superseded.length) setErrorMessage(SUPERSEDED_CLASSROOM_ALARM_WARNING);
    if (!publishedRegistry) deferAlarmRead();
    projectRef.current = startupProject;
    // From this point the incoming project is the synchronously published
    // source of truth. The outgoing cancellation belongs to the successful
    // replacement and must not be restored by a later async cleanup path.
    outgoingCancellationReceipt = null;
    recordActiveProjectContentSize(startupProject.id, measuredReplacementBytes, true);
    activeSceneIdRef.current = startupProject.activeSceneId;
    autosaveSnapshotRef.current = {
      project: startupProject,
      pdfBytes: loaded.pdfBytes,
    };
    autosaveExitFlushSnapshotRef.current = null;
    autosaveExitFlushQueuedRef.current = false;
    autosaveDirtyRef.current = !replacementSaved;
    autosaveLastQueuedAtRef.current = replacementSaved ? Date.now() : 0;
    skipNextAutosaveEffectRef.current = true;
    setPdfBytes(loaded.pdfBytes);
    const framesVisible = loaded.project.slideFramesVisible !== false;
    slideFramesVisibleRef.current = framesVisible;
    setAreSlideFramesVisible(framesVisible);
    // Project archives are allowed to reuse the same project and scene IDs.
    // Force the editor hydration effect to run for a full replacement even
    // when its identity fields are unchanged.
    setProjectHydrationRevision((revision) => revision + 1);
    if (replacementSaved) unreadableTargetRef.current = undefined;
    const block = recoveredBlock ?? createClassBlock ?? consumeRecent?.classBlock
      ?? (outgoingProject?.id === startupProject.id ? outgoingBlock : undefined);
    setActiveClass(block ? { block, projectId: startupProject.id } : undefined);
    setProject(startupProject);
    setActiveSlideId(null);
    setSlideRotationTargetId(null);
    setWorkspaceMode(resumePdf ? "pdf" : "board");
    if (remountEditor) {
      if (api) {
        for (const id of Object.keys(api.getFiles())) delete api.getFiles()[id as FileId];
        api.resetScene();
        api.history.clear();
      }
      setInitialExcalidrawData((previous) => libraryPersistencePromiseRef.current
        .then(() => loadLibraryItems())
        .then((libraryItems) => ({ libraryItems }))
        .catch(() => previous));
      setApi(null);
      setEditorRevision((revision) => revision + 1);
    }
    pendingCreatedFrameIdRef.current = null;
    pendingSlideFrameActionRef.current = null;
    pendingSlideRotationActionRef.current = null;
    setEquationEditor(null);
    setMermaidEditor(null);
    setMathToolEdit(null);
    setIsMathToolsOpen(false);
    setSaveStatus(replacementSaved ? "saving" : "error");
    if (replacementConflict) {
      autosaveSuspendedRef.current = true;
      autosaveSuspensionGenerationRef.current = null;
      setAutosaveRecoveryKind("conflict");
      setAutosaveRecoveryDetail(replacementConflict.message);
    } else if (forceOverwriteProtectedCopy && !replacementSaved) {
      // The protected copy was not replaced. Keep recovery mode active while
      // showing the newly opened board so a quota/storage failure cannot turn
      // into a silent overwrite on the next edit.
      autosaveSuspendedRef.current = true;
      autosaveSuspensionGenerationRef.current = null;
    } else {
      autosaveSuspendedRef.current = false;
      autosaveSuspensionGenerationRef.current = null;
      setAutosaveRecoveryKind(null);
      setAutosaveRecoveryDetail(null);
    }
    // Ordinary file-open publication keeps its existing alarm behavior and
    // records no same-tab recovery markers.
    if (!await activatePublishedClassroomAlarmReceipts(
      preparedAlarms.receipts,
      { recordUnsavedGenerations: false },
    )) {
      setErrorMessage("The opened project was loaded, but its classroom timers were paused because alarm activation failed.");
    } else if (preparedAlarms.pausedIdentities.length) {
      setErrorMessage("The project opened with some classroom timers paused because their prior alarm authority was no longer safe to resume.");
    }
  return true;
  }, [
    activeClass,
    assertAlarmWriteAuthority,
    activatePublishedClassroomAlarmReceipts,
    api,
    beginSceneHydration,
    commitLiveScenePersistence,
    commitPendingScenePersistence,
    deferAlarmRead,
    finalizePendingPdfUndo,
    flushAutosave,
    isCurrentFileOpenOperation,
    recordActiveProjectContentSize,
    reportAutosaveFailure,
    restoreAbandonedOpenClassroomAlarms,
    rollbackPreparedClassroomAlarmReceipts,
    trackPreparedClassroomAlarmReceipts,
  ]);

  const openLoadedProjectRef = useRef(openLoadedProject);
  openLoadedProjectRef.current = openLoadedProject;

  const restoreParkedWorkspace = useCallback(async (
    workspace: ParkedWorkspace,
    restoreOperation: FileOpenOperation,
  ): Promise<boolean> => {
    const canRestore = () => isCurrentFileOpenOperation(restoreOperation)
      && projectRef.current?.id === workspace.blankId;
    if (!canRestore()) return false;
    try {
      const prior = await loadRecentProject(workspace.projectId);
      return canRestore()
        && await openLoadedProjectRef.current(prior, restoreOperation, false, { consumeRecent: prior.summary });
    } catch {
      // A failed IndexedDB transaction leaves the saved project in Recents.
      return false;
    }
  }, [isCurrentFileOpenOperation]);

  const openFileAfterProtection = useCallback(async (
    file: File,
    compatibilityAttempt?: PdfCompatibilityAttempt,
    keepOutgoingInRecents = false,
  ) => {
    const operation = beginFileOpenOperation();
    const isCurrentOperation = () => isCurrentFileOpenOperation(operation);
    let parkedWorkspace: ParkedWorkspace | undefined;
    const disableCancel = () => {
      busyCancelRef.current = null;
      setBusyCanCancel(false);
    };
    const cancelOpen = () => {
      if (!isCurrentOperation()) return;
      disableCancel();
      if (inputRef.current) inputRef.current.value = "";
      if (!parkedWorkspace) {
        fileOpenAbortControllerRef.current?.abort();
        setBusyMessage(null);
        return;
      }

      // Abort the archive read or decode and restore with a fresh signal. The
      // old import cannot publish or dismiss this operation's progress.
      const restoreOperation = beginFileOpenOperation();
      setBusyMessage("Restoring the previous project…");
      void restoreParkedWorkspace(parkedWorkspace, restoreOperation).then((restored) => {
        if (!isCurrentFileOpenOperation(restoreOperation)) return;
        setBusyMessage(null);
        if (!restored) setErrorMessage("Open canceled. Your previous project is available in Recent Projects.");
      });
    };
    const enableCancel = () => {
      busyCancelRef.current = cancelOpen;
      setBusyCanCancel(true);
    };
    enableCancel();
    setErrorMessage(null);
    setBusyMessage(`Opening ${file.name}…`);
    try {
      const lowerName = file.name.toLowerCase();
      const isProjectArchive = lowerName.endsWith(".patterdraw")
        || lowerName.endsWith(".canvasclassroom");
      const knownNonPdfFile = isProjectArchive || lowerName.endsWith(".excalidraw")
        || file.type === "application/vnd.excalidraw+json";
      let isPdfFile = file.type === "application/pdf" || lowerName.endsWith(".pdf");
      if (!isPdfFile && !knownNonPdfFile) {
        const { hasPdfByteSignature } = await import("./lib/pdf/import-pdf");
        const headerBytes = new Uint8Array(await file.slice(0, 1_029).arrayBuffer());
        if (!isCurrentOperation()) return;
        isPdfFile = hasPdfByteSignature(headerBytes);
      }
      const replaceProtectedAutosave = autosaveRecoveryDetail !== null;
      if (
        replaceProtectedAutosave
        && !window.confirm(
          autosaveRecoveryKind === "conflict"
            ? `Open ${file.name} and replace the newer autosave saved by another tab? Download this tab's board first if you want a separate backup.`
            : `Open ${file.name} and replace the protected unreadable autosave? Download the temporary board first if you want a separate backup.`,
        )
      ) return;
      const maxFileBytes = isProjectArchive ? MAX_PROJECT_ARCHIVE_BYTES : MAX_NATIVE_SCENE_BLOB_BYTES;
      if (!isPdfFile && file.size > maxFileBytes) {
        throw new Error("The selected project is too large to open safely.");
      }
      if (isPdfFile) {
        const preflightCurrentProject = commitLiveScenePersistence(
          hydratedSceneIdRef.current
            || activeSceneIdRef.current
            || projectRef.current?.activeSceneId
            || "",
        ) || createBlankProject();
        const preflightProject = projectForPdfReplacement(preflightCurrentProject);
        assertProjectCanAcceptPdfPages(preflightProject, 1);
        const maxPages = remainingProjectPdfPageCapacity(preflightProject);
        const rasterBudget = getBrowserPdfRasterBudget();
        const preflightRasterUsage = await inspectLocalProjectRasterUsage(preflightProject, {
          rasterBudget,
          signal: operation.signal,
        });
        if (!isCurrentOperation()) return;
        const remainingRaster = remainingLocalProjectRasterCapacity(
          preflightRasterUsage,
          rasterBudget,
        );
        if (remainingRaster.pixels < 1 || remainingRaster.encodedBytes < 1) {
          throw new Error("This project has no remaining image capacity for another PDF page.");
        }
        const preflightSize = assertProjectCanAcceptAdditionalBytes(
          preflightProject,
          {},
          file.size,
        );
        const maxEncodedBytesPerDocument = Math.min(
          remainingRaster.encodedBytes,
          Math.max(
            0,
            Math.floor((MAX_PROJECT_BYTES - preflightSize.totalBytes - file.size) * 3 / 4),
          ),
        );
        // Only hard-block on bytes that must exist in IndexedDB. Raster output
        // varies sharply by PDF, so treating its maximum envelope as required
        // would reject safe classroom PDFs long before the actual project
        // budget is reached.
        await assessAdditionalStorage(file.size, operation.signal);
        if (!isCurrentOperation()) return;
        const importOptions = {
          maxEncodedBytesPerDocument,
          maxPages,
          maxRasterPixelsForImport: remainingRaster.pixels,
          onProgress: (progress: Readonly<PdfOperationProgress>) => {
            if (isCurrentOperation()) setBusyMessage(pdfOperationProgressMessage(progress));
          },
          rasterBudget,
          signal: operation.signal,
        };
        const imported = await (compatibilityAttempt
          ? (await import("./lib/pdf/import-compatibility")).importPdfCompatibilityCopy(
            compatibilityAttempt.originalFile,
            file,
            {
              ...importOptions,
              confirmation: {
                accepted: true,
                flatteningAcknowledged: true,
              },
              originalFailure: compatibilityAttempt.originalFailure,
              rejectedOriginalInspection: compatibilityAttempt.rejectedOriginalInspection,
            },
          ).then((result) => result.imported)
          : (await import("./lib/pdf/import-pdf")).importPdf(file, importOptions));
        if (!isCurrentOperation()) return;
        // Capture any last live annotation before the imported PDF becomes
        // the active scene. The normal debounce may not have reached the
        // pending ref yet when a large PDF finishes parsing.
        const currentBase = commitLiveScenePersistence(
          hydratedSceneIdRef.current
            || activeSceneIdRef.current
            || projectRef.current?.activeSceneId
            || "",
        ) || createBlankProject();
        const replacementBase = projectForPdfReplacement(currentBase);
        const baseManifestHash = autosaveManifestHash(currentBase);
        const basePdfBytes = pdfBytesRef.current;
        if (!baseManifestHash) throw new Error("The current board could not be fingerprinted safely.");
        assertProjectCanAcceptPdfPages(replacementBase, imported.scenes.length);
        const baseRasterUsage = currentBase === preflightCurrentProject
          ? preflightRasterUsage
          : await inspectLocalProjectRasterUsage(replacementBase, {
            rasterBudget,
            signal: operation.signal,
          });
        if (!isCurrentOperation()) return;
        addLocalProjectRasterUsage(baseRasterUsage, imported.rasterUsage, rasterBudget);
        const nextPdfBytes = {
          [imported.source.id]: imported.bytes,
        };
        const nextProject = replaceProjectPdf(
          currentBase,
          imported.scenes,
          imported.source,
          nowIso(),
        );
        assertProjectFitsContentBudget(nextProject, nextPdfBytes);
        const storageAdmission = getPdfStorageAdmissionRequirement(
          currentBase,
          basePdfBytes,
          nextProject,
          nextPdfBytes,
          { persistedContentBytes: autosaveContentBytesRef.current },
        );
        await assessAdditionalStorage(storageAdmission.requiredBytes, operation.signal);
        if (!isCurrentOperation()) return;
        if (Object.values(currentBase.scenes).some((scene) => countPdfPageAnnotations(scene) > 0)) {
          // Normal Open replaces every previous PDF page. Preserve handwritten
          // work before the import can remove those sources from autosave.
          setBusyMessage("Protecting your annotated PDF…");
          try {
            const { saveAutosaveHistorySnapshot, listAutosaveHistorySnapshots } = await import("./lib/autosave-history");
            if (!isCurrentOperation()) return;
            const saved = await saveAutosaveHistorySnapshot(
              { project: currentBase, pdfBytes: basePdfBytes }, { signal: operation.signal },
            );
            if (!isCurrentOperation()) return;
            const retained = await listAutosaveHistorySnapshots();
            if (!isCurrentOperation()) return;
            if (!saved.retained || !retained.some((entry) => entry.snapshotId === saved.summary.snapshotId)) {
              throw new Error("The recovery copy could not be retained.");
            }
            setRecoverySnapshots(retained);
            setRecoveryHistoryUnreadable(false);
          } catch (error) {
            if (isAbortLikeError(error)) throw error;
            throw new Error("The annotated PDF was kept open because its recovery copy could not be saved. Download a backup and check local storage.", { cause: error });
          }
        }
        const removedAlarmExpectation = removedClassroomTimeAlarmCancellationExpectation(
          currentBase,
          nextProject,
        );
        let cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null = null;
        if (removedAlarmExpectation.jobs.length
          || removedAlarmExpectation.completedGenerations.length
          || removedAlarmExpectation.absentIdentities.length) {
          const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
            removedAlarmExpectation.jobs,
            removedAlarmExpectation.completedGenerations,
            removedAlarmExpectation.absentIdentities,
            Date.now(),
          );
          if (cancellation.status !== "persisted" || !cancellation.receipt) {
            throw new Error("The old PDF could not be replaced because its classroom alarms could not be cancelled durably.");
          }
          cancellationReceipt = cancellation.receipt;
          if (!isCurrentOperation()) {
            await restoreAbandonedOpenClassroomAlarms(cancellationReceipt, currentBase);
            return;
          }
        }
        // Rendering and validation remain cancellable. The atomic IndexedDB
        // transaction below is the explicit commit boundary: once it begins,
        // the UI no longer offers a cancellation it could not honestly
        // guarantee after transaction completion.
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(`Saving ${file.name} locally…`);
        let published = false;
        try {
          await persistPdfCandidateBeforePublication(nextProject, nextPdfBytes, {
            forceOverwrite: replaceProtectedAutosave,
            isBaseCurrent: () => (
              pdfBytesRef.current === basePdfBytes
              && autosaveManifestHash(projectRef.current ?? undefined) === baseManifestHash
            ),
            publish: () => {
              published = true;
              cancellationReceipt = null;
              finalizePendingPdfUndo();
              setErrorMessage(null);
              stopPresentationRef.current?.();
              beginSceneHydration();
              pendingFrameIdRef.current = null;
              pendingProjectSearchTargetRef.current = null;
              pendingCreatedFrameIdRef.current = null;
              pendingSlideFrameActionRef.current = null;
              pendingSlideRotationActionRef.current = null;
              setSlideRotationTargetId(null);
              autosaveSuspendedRef.current = false;
              autosaveSuspensionGenerationRef.current = null;
              setAutosaveRecoveryKind(null);
              setAutosaveRecoveryDetail(null);
              pdfBytesRef.current = nextPdfBytes;
              projectRef.current = nextProject;
              activeSceneIdRef.current = nextProject.activeSceneId;
              setPdfBytes(nextPdfBytes);
              setProject(nextProject);
              setWorkspaceMode("pdf");
              setEquationEditor(null);
              setMermaidEditor(null);
            },
            signal: operation.signal,
          });
        } catch (error) {
          if (!published && cancellationReceipt) {
            const restored = await restoreAbandonedOpenClassroomAlarms(
              cancellationReceipt,
              currentBase,
            );
            if (!restored) {
              throw new Error(
                "The PDF was not replaced, and timers on the prior PDF were paused because their exact alarm schedule could not be restored.",
                { cause: error },
              );
            }
          }
          throw error;
        }
      } else if (isProjectArchive) {
        if (keepOutgoingInRecents && !replaceProtectedAutosave
          && projectRef.current && projectNeedsSwitchProtection(projectRef.current)) {
          const projectId = projectRef.current.id;
          const blank = createBlankProject();
          // Parking replaces the active autosave and publishes the blank
          // editor as one switch. Offer Cancel again once it can restore it.
          disableCancel();
          setBusyMessage("Saving the current project…");
          if (!await openLoadedProject(
            { project: blank, pdfBytes: {} }, operation, false,
            { keepOutgoingInRecents: true, remountEditor: true },
          )) return;
          parkedWorkspace = { projectId, blankId: blank.id };
          await afterNextPaint();
          if (!isCurrentOperation()) return;
          enableCancel();
          setBusyMessage(`Opening ${file.name}…`);
        }
        const bytes = await readBoundedProjectFileBytes(file);
        if (!isCurrentOperation()) return;
        const loaded = await decodeProjectFile(
          bytes,
          MAX_PROJECT_BYTES,
          { signal: operation.signal },
        );
        if (!isCurrentOperation()) return;
        const recentCopy = await getRecentProjectSummary(loaded.project.id).catch((error) => {
          // A confirmed recovery import can still open in memory when the
          // browser's local store is unreadable.
          if (!replaceProtectedAutosave) throw error;
          return undefined;
        });
        if (!isCurrentOperation()) return;
        if (recentCopy || (keepOutgoingInRecents && loaded.project.id === projectRef.current?.id)) {
          loaded.project = {
            ...loaded.project,
            id: createLocalId(),
            title: `${recentProjectTitle(loaded.project)} (copy)`,
            titleMode: "custom",
          };
        }
        disableCancel();
        setBusyMessage(`Saving ${file.name} locally…`);
        const opened = await openLoadedProjectRef.current(
          loaded, operation, replaceProtectedAutosave, { keepOutgoingInRecents: Boolean(parkedWorkspace) },
        );
        if (!opened && parkedWorkspace && isCurrentOperation()) {
          throw new Error("The archive could not be saved locally.");
        }
      } else if (
        lowerName.endsWith(".excalidraw")
        || file.type === "application/vnd.excalidraw+json"
      ) {
        assertImportBlobBytes(file, MAX_NATIVE_SCENE_BLOB_BYTES, "Excalidraw file");
        const text = await file.text();
        if (!isCurrentOperation()) return;
        const loaded = {
          project: nativeExcalidrawProject(text),
          pdfBytes: {},
        };
        // Native Excalidraw files bypass decodeProjectFile(), so run the same
        // async raster/PDF safety gate before autosave or editor hydration.
        // Tie it to this file operation so a superseded open cannot continue
        // decoding an oversized image after a newer intent wins.
        await assertLoadedProjectRasterSafety(loaded, { signal: operation.signal });
        if (!isCurrentOperation()) return;
        setBusyMessage(`Saving ${file.name} locally…`);
        await openLoadedProject(loaded, operation, replaceProtectedAutosave);
      } else {
        throw new Error("Open a .patterdraw, legacy .canvasclassroom, .excalidraw, or PDF file.");
      }
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        if (parkedWorkspace) {
          disableCancel();
          setBusyMessage("Restoring the previous project…");
          const restored = await restoreParkedWorkspace(parkedWorkspace, operation);
          if (isCurrentOperation() && !restored) {
            const detail = error instanceof Error ? error.message : String(error);
            setErrorMessage(`${detail} Your previous project is available in Recent Projects.`);
            return;
          }
        }
        if (!isCurrentOperation() || error instanceof AutosaveConflictError) return;
        // The same interruption that stopped the import can also make its
        // recovery module unavailable. Do not lose the live editor to a
        // second, unhandled module rejection inside this error handler.
        const recoveryTools = await import("./lib/pdf/import-compatibility").catch(() => null);
        if (!isCurrentOperation()) return;
        if (!recoveryTools) {
          setErrorMessage(unavailableFileRecoveryMessage(error));
          return;
        }
        const { getPdfImportRecovery } = recoveryTools;
        if (compatibilityAttempt) {
          // Keep the original one-shot recovery decision available when a
          // teacher picks the wrong conversion (wrong page count, identical
          // bytes, or another unsafe PDF). This offers another file choice,
          // never a conversion-of-a-conversion safety bypass.
          const originalRecovery = getPdfImportRecovery(compatibilityAttempt.originalFailure);
          setErrorMessage(
            `That converted copy could not be used: ${error instanceof Error ? error.message : String(error)}`,
          );
          if (originalRecovery?.kind === "choose-converted-copy") {
            setPendingPdfCompatibilityImport({
              context: "direct",
              failure: compatibilityAttempt.originalFailure,
              file: compatibilityAttempt.originalFile,
              processing: false,
              recovery: originalRecovery,
              rejectedOriginalInspection: compatibilityAttempt.rejectedOriginalInspection,
            });
          }
          return;
        }
        const recovery = getPdfImportRecovery(error);
        if (recovery) {
          let rejectedOriginalInspection: PendingPdfCompatibilityImport["rejectedOriginalInspection"];
          if (recovery.kind === "choose-converted-copy") {
            try {
              const { inspectPdfFile } = await import("./lib/pdf/import-pdf");
              const inspection = await inspectPdfFile(file, { signal: operation.signal });
              rejectedOriginalInspection = {
                pageCount: inspection.pageCount,
                sha256: inspection.sha256,
              };
            } catch (inspectionError) {
              if (isCurrentOperation() && !isAbortLikeError(inspectionError)) {
                setErrorMessage(inspectionError instanceof Error
                  ? inspectionError.message
                  : String(inspectionError));
              }
              return;
            }
          }
          if (isCurrentOperation()) {
            setErrorMessage(null);
            setPendingPdfCompatibilityImport({
              context: "direct",
              failure: error,
              file,
              processing: false,
              recovery,
              ...(rejectedOriginalInspection ? { rejectedOriginalInspection } : {}),
            });
          }
        } else {
          setErrorMessage(error instanceof Error ? error.message : String(error));
        }
      }
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
        if (inputRef.current) inputRef.current.value = "";
      }
    }
  }, [
    assessAdditionalStorage,
    autosaveRecoveryDetail,
    autosaveRecoveryKind,
    beginFileOpenOperation,
    beginSceneHydration,
    commitLiveScenePersistence,
    finalizePendingPdfUndo,
    isCurrentFileOpenOperation,
    openLoadedProject,
    persistPdfCandidateBeforePublication,
    restoreAbandonedOpenClassroomAlarms,
    restoreParkedWorkspace,
  ]);

  const handleFile = useCallback(async (file: File) => {
    const lowerName = file.name.toLowerCase();
    const keepOutgoingInRecents = lowerName.endsWith(".patterdraw") || lowerName.endsWith(".canvasclassroom");
    const replacesProject = keepOutgoingInRecents || lowerName.endsWith(".excalidraw")
      || file.type === "application/vnd.excalidraw+json";
    if (replacesProject) {
      const current = commitLiveScenePersistence(
        hydratedSceneIdRef.current
          || activeSceneIdRef.current
          || projectRef.current?.activeSceneId
          || "",
      ) ?? projectRef.current;
      if (current && projectNeedsSwitchProtection(current)) {
        // A newer Open already owns the user's intent while the protection
        // prompt is visible. A pending drop must not replace that prompt.
        abortSceneOperations(true);
        setPendingProjectSwitch({ file, processing: false, keepOutgoingInRecents });
        return;
      }
    }
    await openFileAfterProtection(file, undefined, keepOutgoingInRecents);
  }, [abortSceneOperations, commitLiveScenePersistence, openFileAfterProtection]);

  const saveProjectFile = useCallback(async (): Promise<boolean> => {
    const currentProject = commitCurrentLiveScenePersistence();
    if (!currentProject) return false;
    const operation = beginFileOpenOperation();
    const exportPdfBytes = clonePdfBytes(pdfBytesRef.current);
    busyCancelRef.current = () => {
      if (fileOpenGenerationRef.current !== operation.generation) return;
      fileOpenAbortControllerRef.current?.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
    };
    setBusyCanCancel(true);
    setBusyMessage("Preparing project backup…");
    try {
      await afterNextPaint();
      const bytes = await encodePreparedProjectFile(
        currentProject,
        exportPdfBytes,
        undefined,
        { signal: operation.signal },
      );
      if (!isCurrentFileOpenOperation(operation)) return false;
      downloadBlob(
        new Blob([bytesForBlob(bytes)], { type: "application/vnd.patterdraw+zip" }),
        `${safeFileStem(currentProject.title)}.patterdraw`,
      );
      return true;
    } catch (error) {
      if (!isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
      return false;
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
      }
    }
  }, [beginFileOpenOperation, commitCurrentLiveScenePersistence, isCurrentFileOpenOperation]);

  const openRecentProjects = useCallback((returnFocusTarget?: HTMLElement | null) => {
    recentProjectsReturnFocusRef.current = returnFocusTarget ?? null;
    setRecentProjectsError(null);
    setRecentProjectEntries(null);
    setIsRecentProjectsOpen(true);
    void listRecentProjects()
      .then(setRecentProjectEntries)
      .catch(() => setRecentProjectsError("Recent Projects could not be read from this browser."));
  }, []);

  const openClassBlock = useCallback(async (block: ClassBlock) => {
    if (recentProjectsBusyRef.current || busyMessage || autosaveSuspendedRef.current) {
      setErrorMessage("Finish the current operation or resolve the autosave issue before switching classes.");
      return;
    }
    recentProjectsBusyRef.current = true;
    const operation = beginFileOpenOperation();
    setErrorMessage(null);
    setBusyMessage(`Opening ${block}…`);
    try {
      const assignments = await loadClassBlocks();
      if (!isCurrentFileOpenOperation(operation)) return;
      const projectId = assignments[block];
      if (projectId && projectId === projectRef.current?.id) return;
      const recent = projectId ? await loadRecentProject(projectId) : undefined;
      if (!isCurrentFileOpenOperation(operation)) return;
      if (recent && recent.summary.classBlock !== block) {
        throw new Error("The saved class has changed. Reload before switching.");
      }
      // Publish one complete replacement, without an intermediate blank.
      // A failed read, validation or write keeps the current editor intact.
      const target = recent ?? {
        project: { ...createBlankProject(), title: block, titleMode: "custom" as const },
        pdfBytes: {},
      };
      await openLoadedProject(target, operation, false, {
        keepOutgoingInRecents: true,
        consumeRecent: recent?.summary,
        createClassBlock: recent ? undefined : block,
        remountEditor: true,
      });
    } catch (error) {
      if (isCurrentFileOpenOperation(operation) && !isAbortLikeError(error)) {
        const detail = error instanceof Error ? error.message : String(error);
        setErrorMessage(`${block} could not be opened. Your current workspace is still open. ${detail}`);
      }
    } finally {
      recentProjectsBusyRef.current = false;
      if (isCurrentFileOpenOperation(operation)) setBusyMessage(null);
    }
  }, [beginFileOpenOperation, busyMessage, isCurrentFileOpenOperation, openLoadedProject]);

  const switchRecentProject = useCallback(async (recentId?: string) => {
    if (recentProjectsBusyRef.current || busyMessage || autosaveSuspendedRef.current) {
      setRecentProjectsError("Finish the current operation or resolve the autosave issue before switching.");
      return;
    }
    recentProjectsBusyRef.current = true;
    setRecentProjectsBusy(true);
    setRecentProjectsError(null);
    setErrorMessage(null);
    const operation = beginFileOpenOperation();
    let parkedWorkspace: ParkedWorkspace | undefined;
    try {
      if (recentId) {
        setBusyMessage("Checking the recent project…");
        const summary = await getRecentProjectSummary(recentId);
        if (!isCurrentFileOpenOperation(operation)) return;
        if (summary?.id !== recentId) {
          throw new Error("This recent project is no longer available.");
        }
      }

      const projectId = projectRef.current && projectNeedsSwitchProtection(projectRef.current)
        ? projectRef.current.id : undefined;
      const blank = createBlankProject();
      setBusyMessage("Saving the current project…");
      const parked = await openLoadedProject(
        { project: blank, pdfBytes: {} }, operation, false,
        { keepOutgoingInRecents: true, remountEditor: true },
      );
      if (!parked) {
        setRecentProjectsError("The project could not be switched. Your current workspace is still open.");
        return;
      }
      if (recentId) {
        if (projectId) parkedWorkspace = { projectId, blankId: blank.id };
        await afterNextPaint();
        if (!isCurrentFileOpenOperation(operation)) return;
        setBusyMessage("Opening the recent project…");
        const recent = await loadRecentProject(recentId);
        if (!await openLoadedProjectRef.current(recent, operation, false, { consumeRecent: recent.summary })) {
          throw new Error("The recent project could not be opened. Its saved copy remains in Recent Projects.");
        }
      }
      setIsRecentProjectsOpen(false);
    } catch (error) {
      if (!isCurrentFileOpenOperation(operation)) return;
      const detail = error instanceof Error ? error.message : String(error);
      let notice = detail;
      if (parkedWorkspace) {
        setBusyMessage("Restoring the previous project…");
        const restored = await restoreParkedWorkspace(parkedWorkspace, operation);
        if (!isCurrentFileOpenOperation(operation)) return;
        if (!restored) notice = `${detail} Your previous project is available in Recent Projects.`;
      }
      setRecentProjectsError(notice);
      setRecentProjectEntries(await listRecentProjects().catch(() => null));
    } finally {
      recentProjectsBusyRef.current = false;
      setRecentProjectsBusy(false);
      if (isCurrentFileOpenOperation(operation)) setBusyMessage(null);
    }
  }, [beginFileOpenOperation, busyMessage, isCurrentFileOpenOperation, openLoadedProject, restoreParkedWorkspace]);

  const removeRecentProject = useCallback(async (entry: RecentProjectSummary) => {
    const confirmation = entry.classBlock
      ? `Remove “${entry.title}” and reset ${entry.classBlock}? Its saved board, PDF and annotations will be deleted from this browser.`
      : `Remove the saved local project “${entry.title}”?`;
    if (recentProjectsBusyRef.current || !window.confirm(confirmation)) return;
    recentProjectsBusyRef.current = true;
    setRecentProjectsBusy(true);
    setRecentProjectsError(null);
    try {
      if (await deleteRecentProject(entry)) {
        setRecentProjectEntries((entries) => entries?.filter(({ id }) => id !== entry.id) ?? null);
      } else {
        setRecentProjectEntries(await listRecentProjects());
        setRecentProjectsError("This project changed since the list opened. Review the updated copy before removing it.");
      }
    } catch {
      setRecentProjectsError("This browser could not remove the saved project.");
    } finally {
      recentProjectsBusyRef.current = false;
      setRecentProjectsBusy(false);
    }
  }, []);

  const pauseUnauthorizedLiveClassroomTimeWidgets = useCallback((now = Date.now()) => {
    const currentProject = projectRef.current;
    const sceneId = hydratedSceneIdRef.current;
    if (
      !api
      || !currentProject
      || !sceneId
      || currentProject.activeSceneId !== sceneId
      || switchingSceneRef.current
    ) return;
    const liveElements = api.getSceneElementsIncludingDeleted();
    const pausedElements = pauseClassroomTimeElementsWithoutMatchingAlarmJob(
      liveElements,
      currentProject.id,
      readClassroomAlarmRegistry(),
      now,
      classroomTimeStagedTransactionIdsRef.current,
    );
    if (pausedElements === liveElements) return;
    const display = materializeClassroomTimeSceneForDisplay(
      pausedElements,
      api.getFiles(),
      currentProject.projectCalendar,
      deviceClassroomCalendarRef.current,
      now,
      createLocalId,
      editorThemeRef.current,
    );
    if (display.addedFiles.length) api.addFiles([...display.addedFiles]);
    for (const fileId of display.orphanedFileIds) delete api.getFiles()[fileId];
    classroomTimeAlarmAuthorityFenceRef.current.push({
      sceneId,
      elementFingerprint: classroomTimeElementFingerprint(display.elements),
      fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
    });
    if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
      classroomTimeAlarmAuthorityFenceRef.current.shift();
    }
    api.updateScene({
      elements: display.elements,
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    commitLiveScenePersistence(sceneId, true);
    flushAutosave(true);
  }, [api, commitLiveScenePersistence, flushAutosave]);

  const requestBoardClear = useCallback(() => {
    if (
      !api || boardClearProcessingRef.current || switchingSceneRef.current
      || sceneInputBlockedRef.current || workspaceModeRef.current !== "board"
    ) return;
    const current = commitCurrentLiveScenePersistence();
    const sceneId = hydratedSceneIdRef.current;
    if (!current || !sceneId || current.activeSceneId !== sceneId || current.scenes[sceneId]?.pdfPage) return;
    const summary = boardClearSummary(current, sceneId);
    if (!summary.objectCount) {
      api.setToast({ message: "The main board is already empty." });
      return;
    }
    setErrorMessage(null);
    setPendingBoardClear({
      projectId: current.id,
      sceneId,
      ...summary,
      fingerprint: classroomTimeDisplayTickContentFingerprint(api.getSceneElementsIncludingDeleted()),
    });
  }, [api, commitCurrentLiveScenePersistence]);

  const confirmBoardClear = useCallback(async () => {
    const pending = pendingBoardClear;
    if (!api || !pending || boardClearProcessingRef.current) return;
    boardClearProcessingRef.current = true;
    setBoardClearProcessing(true);
    const operation = beginFileOpenOperation();
    const isCurrentOperation = () => isCurrentFileOpenOperation(operation);
    let cleared = false;
    try {
      const before = commitCurrentLiveScenePersistence();
      if (
        !before || before.id !== pending.projectId || before.activeSceneId !== pending.sceneId
        || hydratedSceneIdRef.current !== pending.sceneId || switchingSceneRef.current
        || workspaceModeRef.current !== "board" || before.scenes[pending.sceneId]?.pdfPage
      ) throw new Error("The board changed. Nothing was cleared; open Clear board again.");
      const summary = boardClearSummary(before, pending.sceneId);
      const fingerprint = classroomTimeDisplayTickContentFingerprint(api.getSceneElementsIncludingDeleted());
      if (fingerprint !== pending.fingerprint || summary.slideCount !== pending.slideCount) {
        setPendingBoardClear({ ...pending, ...summary, fingerprint });
        throw new Error("The board changed while confirmation was open. Review the updated counts, then confirm again.");
      }
      if (!summary.objectCount) {
        setPendingBoardClear(null);
        return;
      }
      const fence = beginClassroomTimeAsyncOperation();
      if (!fence) throw new Error("The board is still opening. Nothing was cleared.");
      const pdfData = clonePdfBytes(pdfBytesRef.current);
      setErrorMessage(null);
      flushAutosave(true);
      await autosaveQueueRef.current.catch(() => undefined);
      if (!isCurrentOperation()) return;
      const { saveAutosaveHistorySnapshot, listAutosaveHistorySnapshots } = await import("./lib/autosave-history");
      // Never erase the only durable copy. Even a requested browser download
      // would not prove the file reached disk, so recovery failure is fatal.
      const saved = await saveAutosaveHistorySnapshot({ project: before, pdfBytes: pdfData }, {
        signal: operation.signal,
      });
      if (!isCurrentOperation()) return;
      if (!saved.retained) throw new Error("The recovery copy could not be retained. Nothing was cleared.");
      const retained = await listAutosaveHistorySnapshots();
      if (!isCurrentOperation()) return;
      if (!retained.some((entry) => entry.snapshotId === saved.summary.snapshotId)) {
        throw new Error("The recovery copy was replaced by another history update. Nothing was cleared.");
      }
      setRecoverySnapshots(retained);
      setRecoveryHistoryUnreadable(false);
      setDismissedRecoverySnapshotId(null);
      if (!isCurrentClassroomTimeAsyncOperation(fence, true) || workspaceModeRef.current !== "board") {
        throw new Error("The board changed while its recovery copy was being saved. Nothing was cleared; review the board and try again.");
      }

      const current = commitCurrentLiveScenePersistence();
      const scene = current?.scenes[pending.sceneId];
      if (!current || !scene || scene.pdfPage) throw new Error("The main board is no longer available.");
      const elements = api.getSceneElementsIncludingDeleted().map((element) => (
        element.isDeleted ? element : newElementWith(element, { isDeleted: true })
      ));
      const appState = {
        ...api.getAppState(),
        selectedElementIds: {},
        selectedGroupIds: {},
        editingGroupId: null,
        editingFrame: null,
        scrollX: 0,
        scrollY: 0,
        zoom: { value: 1 as AppState["zoom"]["value"] },
      };
      const candidate = projectWithCurrentUndo(current, {
        sceneId: pending.sceneId,
        elements,
        appState,
        files: persistentFilesForScene(scene, api.getFiles(), transientDarkPdfFileIdsRef.current),
        preserveDeleted: true,
      });
      if (!candidate) throw new Error("The main board is no longer available.");
      const cancellationFence = beginClassroomTimeAsyncOperation();
      const identities = removedClassroomTimeAlarmIdentities(current, candidate);
      const cancellationExpectation = removedClassroomTimeAlarmCancellationExpectation(
        current,
        candidate,
      );
      if (identities.length) {
        const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
          cancellationExpectation.jobs,
          cancellationExpectation.completedGenerations,
          cancellationExpectation.absentIdentities,
          Date.now(),
        );
        if (cancellation.status !== "persisted") {
          throw new Error("The board could not be cleared because its classroom alarms could not be cancelled safely.");
        }
      }
      if (!isCurrentOperation() || !isCurrentClassroomTimeAsyncOperation(cancellationFence, true)) {
        if (identities.length) pauseUnauthorizedLiveClassroomTimeWidgets();
        throw new Error("The board changed before clearing finished. Nothing was cleared; try again.");
      }
      // A native Undo must restore wrapper-owned slide IDs and explicit order,
      // not recreate them from frame coordinates. Keep prior clear entries for
      // repeated Clear/Undo within this editor's scene-local history.
      const slideKey = (slide: ClassroomSlide) => JSON.stringify([slide.sceneId, slide.frameId]);
      const knownFrames = new Set(current.slideOrder.map(slideKey));
      clearedBoardSlidesRef.current = [
        ...current.slideOrder,
        ...clearedBoardSlidesRef.current.filter((slide) => !knownFrames.has(slideKey(slide))),
      ];
      classroomTimeAlarmAuthorityFenceRef.current.push({
        sceneId: pending.sceneId,
        elementFingerprint: classroomTimeElementFingerprint(elements),
        fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
      });
      if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) classroomTimeAlarmAuthorityFenceRef.current.shift();
      resetTransientPointerTools();
      pendingProjectSearchTargetRef.current = null;
      setActiveSlideId(null);
      setSelectedClassroomTime(null);
      cleared = true;
      api.updateScene({ elements, appState, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
      api.setActiveTool({ type: "selection" });
      // Commit the live mutation against the latest project; PDF edits and
      // other scene state must never be overwritten by the captured snapshot.
      commitLiveScenePersistence(pending.sceneId, true);
      flushAutosave(true);
      setPendingBoardClear(null);
      api.setToast({ message: "Board cleared. Use Undo to restore it, or Settings → Recovery history after leaving the board." });
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        const detail = error instanceof Error ? error.message : String(error);
        setErrorMessage(cleared
          ? `The board was cleared, but saving could not finish. Use Undo or Recovery history to restore it. ${detail}`
          : `Nothing was cleared. ${detail}`);
      }
    } finally {
      boardClearProcessingRef.current = false;
      setBoardClearProcessing(false);
      if (!isCurrentOperation()) setPendingBoardClear(null);
    }
  }, [
    api, pendingBoardClear, beginFileOpenOperation, isCurrentFileOpenOperation,
    beginClassroomTimeAsyncOperation, isCurrentClassroomTimeAsyncOperation,
    commitCurrentLiveScenePersistence, commitLiveScenePersistence, flushAutosave,
    pauseUnauthorizedLiveClassroomTimeWidgets, resetTransientPointerTools,
  ]);

  const cancelPendingProjectSwitch = useCallback(() => {
    if (pendingProjectSwitch?.processing) return;
    setPendingProjectSwitch(null);
    if (inputRef.current) inputRef.current.value = "";
  }, [pendingProjectSwitch?.processing]);

  const protectCurrentBoardAndOpen = useCallback(async (downloadBackup: boolean) => {
    const pending = pendingProjectSwitch;
    if (!pending || pending.processing) return;
    const operation = beginFileOpenOperation();
    const isCurrentOperation = () => isCurrentFileOpenOperation(operation);
    setPendingProjectSwitch({ ...pending, processing: true });
    busyCancelRef.current = () => {
      if (fileOpenGenerationRef.current !== operation.generation) return;
      fileOpenAbortControllerRef.current?.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
    };
    setBusyCanCancel(true);
    setErrorMessage(null);
    let portableBackupRequested = false;
    try {
      const currentProject = commitCurrentLiveScenePersistence();
      if (!currentProject || !projectNeedsSwitchProtection(currentProject)) {
        setPendingProjectSwitch(null);
        return openFileAfterProtection(pending.file, undefined, pending.keepOutgoingInRecents);
      }
      flushAutosave(true);
      await autosaveQueueRef.current.catch(() => undefined);
      if (!isCurrentOperation()) return;
      const currentPdfBytes = clonePdfBytes(pdfBytesRef.current);
      if (downloadBackup) {
        setBusyMessage("Preparing a portable backup before opening…");
        const bytes = await encodePreparedProjectFile(
          currentProject,
          currentPdfBytes,
          undefined,
          { signal: operation.signal },
        );
        if (!isCurrentOperation()) return;
        downloadBlob(
          new Blob([bytesForBlob(bytes)], { type: "application/vnd.patterdraw+zip" }),
          `${safeFileStem(currentProject.title)}.patterdraw`,
        );
        // Browsers expose the download request, not a durable acknowledgement
        // that the file reached disk. Local recovery must still succeed before
        // this tab is allowed to replace the only live board.
        portableBackupRequested = true;
      }

      setBusyMessage("Protecting the current board locally…");
      try {
        const {
          listAutosaveHistorySnapshots,
          saveAutosaveHistorySnapshot,
        } = await import("./lib/autosave-history");
        const saved = await saveAutosaveHistorySnapshot({
          project: currentProject,
          pdfBytes: currentPdfBytes,
        }, { signal: operation.signal });
        if (!isCurrentOperation()) return;
        if (!saved.retained) {
          throw new Error(
            "A newer recovery-history update won the local storage race, so this exact board was not retained. The current board remains open. Try opening the replacement again.",
          );
        }
        const retained = await listAutosaveHistorySnapshots();
        if (!isCurrentOperation()) return;
        setRecoverySnapshots(
          retained.length ? retained : saved.retained ? [saved.summary] : [],
        );
        setRecoveryHistoryUnreadable(false);
        setLocalReadinessDismissed(false);
        setDismissedRecoverySnapshotId(null);
      } catch (historyError) {
        if (isAbortLikeError(historyError)) throw historyError;
        const detail = historyError instanceof Error ? historyError.message : String(historyError);
        throw new Error(portableBackupRequested
          ? `PatterDraw requested the portable backup download, but cannot verify that it was saved. Local recovery history also failed: ${detail} The current board remains open. Check Downloads, repair local storage, and try again.`
          : `The current board could not be protected in local recovery history: ${detail} The current board remains open. Download a portable backup and try again.`);
      }
      if (!isCurrentOperation()) return;
      setPendingProjectSwitch(null);
      return openFileAfterProtection(pending.file, undefined, pending.keepOutgoingInRecents);
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
        setPendingProjectSwitch((current) => current ? { ...current, processing: false } : null);
      }
    }
  }, [
    api,
    beginFileOpenOperation,
    commitCurrentLiveScenePersistence,
    flushAutosave,
    isCurrentFileOpenOperation,
    openFileAfterProtection,
    pendingProjectSwitch,
  ]);

  const cancelPdfCompatibilityImport = useCallback(() => {
    if (pendingPdfCompatibilityImport?.processing) return;
    setPendingPdfCompatibilityImport(null);
    if (inputRef.current) inputRef.current.value = "";
  }, [pendingPdfCompatibilityImport?.processing]);

  const retryPdfCompatibilitySafetyCheck = useCallback(async () => {
    const pending = pendingPdfCompatibilityImport;
    if (!pending || pending.processing) return;
    setPendingPdfCompatibilityImport(null);
    if (pending.context === "batch") {
      await submitPdfInsertionRef.current?.(pending.submission);
      return;
    }
    await openFileAfterProtection(pending.file);
  }, [openFileAfterProtection, pendingPdfCompatibilityImport]);

  const importPdfCompatibilityCopy = useCallback(async (convertedFile: File) => {
    const pending = pendingPdfCompatibilityImport;
    if (!pending || pending.processing) return;
    if (!pending.rejectedOriginalInspection) {
      setErrorMessage("The rejected PDF could not be identified for compatibility-copy import.");
      return;
    }
    const rejectedOriginalInspection = pending.rejectedOriginalInspection;
    if (pending.context === "direct") {
      setPendingPdfCompatibilityImport(null);
      await openFileAfterProtection(convertedFile, {
        originalFailure: pending.failure,
        originalFile: pending.file,
        rejectedOriginalInspection,
      });
      return;
    }

    const insertion = pendingPdfInsert;
    const source = insertion?.files.find((file) => file.id === pending.sourceInstanceId);
    const originalFile = source?.compatibilityOriginal?.file ?? source?.file;
    if (!insertion || !source || !originalFile || originalFile !== pending.file) {
      setPendingPdfCompatibilityImport(null);
      setErrorMessage("The PDF insertion changed before its compatibility copy could be checked. Select the PDFs again.");
      return;
    }
    const operation = beginFileOpenOperation();
    const isCurrentOperation = () => isCurrentFileOpenOperation(operation);
    busyCancelRef.current = () => {
      if (fileOpenGenerationRef.current !== operation.generation) return;
      fileOpenAbortControllerRef.current?.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
    };
    setBusyCanCancel(true);
    setBusyMessage(`Checking ${convertedFile.name}…`);
    setPendingPdfCompatibilityImport({ ...pending, processing: true });
    setErrorMessage(null);
    try {
      const { inspectPdfFile } = await import("./lib/pdf/import-pdf");
      const original = await inspectPdfFile(originalFile, { signal: operation.signal });
      if (!isCurrentOperation()) return;
      if (
        original.sha256 !== rejectedOriginalInspection.sha256
        || original.pageCount !== rejectedOriginalInspection.pageCount
      ) {
        throw new Error("The original PDF changed after its rejected import attempt.");
      }
      const converted = await inspectPdfFile(convertedFile, { signal: operation.signal });
      if (!isCurrentOperation()) return;
      if (converted.sha256 === original.sha256) {
        throw new Error("The selected compatibility copy is identical to the rejected original PDF.");
      }
      if (converted.pageCount !== original.pageCount) {
        throw new Error(
          `The compatibility copy has ${converted.pageCount} pages, but the original has ${original.pageCount}. Convert the complete PDF so page order stays exact.`,
        );
      }
      const nextInsertion: PendingPdfInsert = {
        ...insertion,
        files: insertion.files.map((file) => file.id === source.id
          ? {
            ...file,
            compatibilityAttempted: true,
            compatibilityOriginal: source.compatibilityOriginal ?? {
              failure: pending.failure,
              file: originalFile,
              rejectedOriginalInspection,
            },
            file: convertedFile,
            name: `${originalFile.name.replace(/\.pdf$/i, "")} (visual compatibility copy).pdf`,
            pageCount: converted.pageCount,
            sha256: converted.sha256,
          }
          : file),
      };
      // Release the precheck operation before the atomic batch importer owns
      // cancellation and progress. The batch dialog remains in place behind
      // this one, and no project state has changed yet.
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
      setPendingPdfInsert(nextInsertion);
      setPendingPdfCompatibilityImport(null);
      await submitPdfInsertionRef.current?.(pending.submission, nextInsertion);
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
        setPendingPdfCompatibilityImport((current) => current
          ? { ...current, processing: false }
          : null);
      }
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
      }
    }
  }, [
    beginFileOpenOperation,
    isCurrentFileOpenOperation,
    openFileAfterProtection,
    pendingPdfCompatibilityImport,
    pendingPdfInsert,
  ]);

  const recoverPreviousBoard = useCallback(async (snapshotId: string) => {
    const recovery = recoverySnapshots.find((entry) => entry.snapshotId === snapshotId);
    if (!recovery || localReadinessBusy) return;
    if (!window.confirm(
      `Recover “${recovery.title}”? PatterDraw will protect the current board locally before replacing it.`,
    )) return;
    const operation = beginFileOpenOperation();
    const isCurrentOperation = () => isCurrentFileOpenOperation(operation);
    busyCancelRef.current = () => {
      if (fileOpenGenerationRef.current !== operation.generation) return;
      fileOpenAbortControllerRef.current?.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
    };
    setBusyCanCancel(true);
    setLocalReadinessBusy(true);
    setErrorMessage(null);
    setRecoveryHistoryStatus(null);
    setBusyMessage(`Checking recovery copy “${recovery.title}”…`);
    try {
      const {
        listAutosaveHistorySnapshots,
        loadAutosaveHistorySnapshotWithFallback,
        saveAutosaveHistorySnapshot,
      } = await import("./lib/autosave-history");
      const fallback = await loadAutosaveHistorySnapshotWithFallback(
        recovery.snapshotId,
        { signal: operation.signal },
      );
      if (!isCurrentOperation()) return;
      if (fallback.failed.length) {
        setDamagedRecoverySnapshotIds((current) => new Set([
          ...current,
          ...fallback.failed.map((failure) => failure.snapshotId),
        ]));
      }
      const actualRecovery = fallback.summary;
      if (actualRecovery.snapshotId !== recovery.snapshotId) {
        const fallbackMessage = `“${recovery.title}” is damaged or incomplete. An older usable copy, “${actualRecovery.title}” from ${new Date(actualRecovery.capturedAt).toLocaleString()}, is available.`;
        setRecoveryHistoryStatus({ kind: "warning", message: fallbackMessage });
        if (!window.confirm(`${fallbackMessage} Recover the older copy instead?`)) return;
      }

      const currentProject = commitCurrentLiveScenePersistence();
      if (currentProject && projectNeedsSwitchProtection(currentProject)) {
        flushAutosave(true);
        await autosaveQueueRef.current.catch(() => undefined);
        if (!isCurrentOperation()) return;
        setBusyMessage("Protecting the current board before recovery…");
        const saved = await saveAutosaveHistorySnapshot({
          project: currentProject,
          pdfBytes: clonePdfBytes(pdfBytesRef.current),
        }, { signal: operation.signal });
        if (!isCurrentOperation()) return;
        if (!saved.retained) {
          throw new Error(
            "A newer recovery-history update won the local storage race, so this exact board was not retained. The current board remains open. Try recovery again.",
          );
        }
        const retained = await listAutosaveHistorySnapshots();
        if (!isCurrentOperation()) return;
        setRecoverySnapshots(
          retained.length ? retained : saved.retained ? [saved.summary] : [],
        );
        setRecoveryHistoryUnreadable(false);
        setLocalReadinessDismissed(false);
        setDismissedRecoverySnapshotId(null);
      }

      setBusyMessage(`Recovering “${actualRecovery.title}”…`);
      // Don't let the next switch overwrite a newer parked project with a
      // recovered version of the same ID. Reuse an ordinary recent only if
      // the entire sanitized manifest (including source hashes) is identical.
      const recovered = fallback.loaded.project;
      const parked = recovered.id === currentProject?.id ? undefined : await getRecentProjectSummary(recovered.id);
      if (!isCurrentOperation()) return;
      let consumeRecent: RecentProjectSummary | undefined;
      if (parked) {
        const recent = parked.classBlock ? null : await loadRecentProject(recovered.id).catch(() => null);
        if (recent && !recent.summary.classBlock && autosaveManifestsMatch(recent.project, recovered)) {
          consumeRecent = recent.summary;
        } else {
          // Preserve the recovered title when it already distinguishes this
          // version. Give identically named or class copies an explicit label.
          const needsLabel = parked.classBlock || parked.title === recentProjectTitle(recovered);
          fallback.loaded.project = {
            ...recovered,
            id: createLocalId(),
            ...(needsLabel ? { title: `${recentProjectTitle(recovered)} (copy)`, titleMode: "custom" as const } : {}),
          };
        }
      }
      if (!isCurrentOperation()) return;
      const opened = await openLoadedProject(fallback.loaded, operation, false, { consumeRecent });
      if (opened && isCurrentOperation()) {
        setDismissedRecoverySnapshotId(actualRecovery.snapshotId);
        setIsRecoveryHistoryOpen(false);
        setRecoveryHistoryStatus(null);
      }
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        const failed = error && typeof error === "object" && "failed" in error
          ? (error as { failed?: unknown }).failed
          : null;
        if (Array.isArray(failed)) {
          const failedIds = failed.flatMap((failure) => (
            failure
            && typeof failure === "object"
            && "snapshotId" in failure
            && typeof failure.snapshotId === "string"
              ? [failure.snapshotId]
              : []
          ));
          if (failedIds.length) {
            setDamagedRecoverySnapshotIds((current) => new Set([...current, ...failedIds]));
          }
        }
        const detail = error instanceof Error ? error.message : String(error);
        setRecoveryHistoryStatus({ kind: "error", message: detail });
        setErrorMessage(detail);
      }
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
        setLocalReadinessBusy(false);
      }
    }
  }, [
    beginFileOpenOperation,
    commitCurrentLiveScenePersistence,
    flushAutosave,
    isCurrentFileOpenOperation,
    localReadinessBusy,
    openLoadedProject,
    recoverySnapshots,
  ]);

  const openRecoveryHistory = useCallback((returnFocusTarget?: HTMLElement | null) => {
    recoveryHistoryReturnFocusRef.current = returnFocusTarget
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setRecoveryHistoryStatus(null);
    setIsRecoveryHistoryOpen(true);
    void import("./lib/autosave-history")
      .then(({ listAutosaveHistorySnapshots }) => listAutosaveHistorySnapshots())
      .then((entries) => {
        setRecoverySnapshots(entries);
        setRecoveryHistoryUnreadable(false);
        const retainedIds = new Set(entries.map((entry) => entry.snapshotId));
        setDamagedRecoverySnapshotIds((current) => new Set(
          [...current].filter((snapshotId) => retainedIds.has(snapshotId)),
        ));
      })
      .catch((error) => {
        setRecoveryHistoryUnreadable(true);
        setRecoveryHistoryStatus({
          kind: "error",
          message: error instanceof Error ? error.message : String(error),
        });
      });
  }, []);

  const deleteRecoverySnapshot = useCallback(async (snapshotId: string) => {
    if (localReadinessBusy) return;
    setLocalReadinessBusy(true);
    setRecoveryHistoryStatus(null);
    try {
      const { deleteAutosaveHistorySnapshots } = await import("./lib/autosave-history");
      const result = await deleteAutosaveHistorySnapshots([snapshotId]);
      setRecoverySnapshots(result.entries);
      setRecoveryHistoryUnreadable(false);
      setDamagedRecoverySnapshotIds((current) => {
        const next = new Set(current);
        next.delete(snapshotId);
        return next;
      });
      setDismissedRecoverySnapshotId((current) => current === snapshotId ? null : current);
      setRecoveryHistoryStatus({
        kind: "info",
        message: `Deleted 1 recovery copy${result.orphanedPdfSha256s.length ? " and its unused source PDF data" : ""}.`,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setRecoveryHistoryStatus({ kind: "error", message: detail });
      setErrorMessage(detail);
    } finally {
      setLocalReadinessBusy(false);
    }
  }, [localReadinessBusy]);

  const clearRecoveryHistory = useCallback(async () => {
    if (localReadinessBusy) return;
    const visibleCopyCount = recoverySnapshots.length;
    setLocalReadinessBusy(true);
    setRecoveryHistoryStatus(null);
    try {
      const { clearAutosaveHistorySnapshots } = await import("./lib/autosave-history");
      const result = await clearAutosaveHistorySnapshots();
      setRecoverySnapshots(result.entries);
      setRecoveryHistoryUnreadable(false);
      setDamagedRecoverySnapshotIds(new Set());
      setDismissedRecoverySnapshotId(null);
      setRecoveryHistoryStatus({
        kind: "info",
        message: recoveryHistoryUnreadable
          ? "Cleared all local recovery data and repaired the history index. Your current board was not changed."
          : `Deleted ${visibleCopyCount} recovery ${visibleCopyCount === 1 ? "copy" : "copies"}. Your current board was not changed.`,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      setRecoveryHistoryStatus({ kind: "error", message: detail });
      setErrorMessage(detail);
    } finally {
      setLocalReadinessBusy(false);
    }
  }, [localReadinessBusy, recoveryHistoryUnreadable, recoverySnapshots.length]);

  const resumeAutosaveWithCurrentBoard = useCallback(async () => {
    const currentProject = commitCurrentLiveScenePersistence();
    if (!currentProject || !autosaveRecoveryDetail) return;
    if (!window.confirm(
      autosaveRecoveryKind === "conflict"
        ? "Replace the newer autosave saved by another tab with this tab's board and resume autosave? Download this board first if you want a separate backup."
        : "Replace the unreadable stored autosave with this temporary board and resume autosave? Download this board first if you want a separate backup.",
    )) return;

    const snapshot = {
      project: currentProject,
      pdfBytes: pdfBytesRef.current,
    };
    autosaveSnapshotRef.current = snapshot;
    autosaveExitFlushSnapshotRef.current = null;
    autosaveExitFlushQueuedRef.current = false;
    setBusyMessage(
      autosaveRecoveryKind === "conflict"
        ? "Replacing the newer autosave…"
        : "Replacing the unreadable autosave…",
    );
    setSaveStatus("saving");
    let followupNeeded = false;
    try {
      await autosaveQueueRef.current.catch(() => undefined);
      autosaveSavingRef.current = true;
      autosaveCoveredSnapshotRef.current = snapshot;
      const replacementSave = saveAutosave(
        snapshot.project,
        snapshot.pdfBytes,
        {
          forceOverwrite: true, prepared: true, replacePdfBlobs: true,
          precommitGuard: () => assertAlarmWriteAuthority(snapshot.project),
          unreadableTarget: unreadableTargetRef.current,
          onContentMeasured: (bytes) => recordMeasuredAutosave(snapshot, bytes),
        },
      ).then((contentSize) => {
        unreadableTargetRef.current = undefined;
        if (contentSize.recoveredBlock) setActiveClass({ block: contentSize.recoveredBlock, projectId: snapshot.project.id });
        autosaveContentBytesRef.current = contentSize.totalBytes;
      });
      autosaveQueueRef.current = replacementSave;
      await replacementSave;
      const latestSnapshot = autosaveSnapshotRef.current;
      const newerSnapshotPending = latestSnapshot?.project !== snapshot.project
        || latestSnapshot?.pdfBytes !== snapshot.pdfBytes;
      if (newerSnapshotPending) {
        autosaveCoveredSnapshotRef.current = null;
        autosaveExitFlushSnapshotRef.current = null;
        autosaveExitFlushQueuedRef.current = false;
      }
      autosaveDirtyRef.current = newerSnapshotPending;
      followupNeeded = newerSnapshotPending;
      autosaveUrgentRef.current = false;
      autosaveNeedsUnloadWarningRef.current = newerSnapshotPending;
      autosaveLastQueuedAtRef.current = Date.now();
      autosaveSuspendedRef.current = false;
      autosaveSuspensionGenerationRef.current = null;
      setAutosaveRecoveryKind(null);
      setAutosaveRecoveryDetail(null);
      setAutosaveWarning(null);
      setErrorMessage(null);
      setSaveStatus(newerSnapshotPending ? "saving" : "saved");
    } catch (error) {
      // Keep recovery mode active if the explicit replacement cannot be
      // committed atomically. The unreadable stored copy remains untouched.
      autosaveCoveredSnapshotRef.current = null;
      autosaveExitFlushSnapshotRef.current = null;
      autosaveExitFlushQueuedRef.current = false;
      autosaveDirtyRef.current = true;
      autosaveNeedsUnloadWarningRef.current = true;
      setSaveStatus("error");
      reportAutosaveFailure(error, { reannounce: true });
    } finally {
      autosaveSavingRef.current = false;
      setBusyMessage(null);
    }
    if (followupNeeded) flushAutosave(true);
  }, [assertAlarmWriteAuthority, autosaveRecoveryDetail, autosaveRecoveryKind, commitCurrentLiveScenePersistence, flushAutosave, recordMeasuredAutosave, reportAutosaveFailure]);

  const executePdfExport = useCallback(async (
    currentProject: ClassroomProject,
    exportPdfBytes: Record<PdfDocumentId, Uint8Array>,
    kind: "slides" | PdfExportMode,
    deviceCalendarSnapshot: ClassroomDeviceCalendarStoreV1,
    annotationMode: "hybrid" | "visual" = "hybrid",
    capturedAt = Date.now(),
    boardTheme: "light" | "dark" = editorThemeRef.current,
  ) => {
    pdfExportAbortControllerRef.current?.abort();
    const controller = new AbortController();
    pdfExportAbortControllerRef.current = controller;
    busyCancelRef.current = () => {
      if (pdfExportAbortControllerRef.current !== controller) return;
      controller.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
    };
    setBusyCanCancel(true);
    setExportOpen(false);
    setBusyMessage(kind === "slides" ? "Exporting slides…" : "Exporting annotated PDF…");
    try {
      await afterNextPaint();
      const {
        exportAnnotatedPdf,
        exportSlidesPdf,
        PdfHybridFallbackRequiredError,
      } = await import("./lib/pdf/export-pdf");
      const exportOptions = {
        capturedAt,
        signal: controller.signal,
        classroomTimeRenderContextForScene: (
          scene: Readonly<SerializedScene>,
          exportCapturedAt: number,
        ) => classroomTimeRenderContext(
          scene.elements as unknown as readonly ExcalidrawElement[],
          currentProject.projectCalendar,
          deviceCalendarSnapshot,
          exportCapturedAt,
          boardTheme,
        ),
        onProgress: (progress: PdfOperationProgress) => {
          if (!controller.signal.aborted && pdfExportAbortControllerRef.current === controller) {
            if (progress.phase === "saving") {
              // pdf-lib cannot interrupt final serialization. Remove the
              // Cancel affordance synchronously so the UI never claims that
              // this last memory-bound step stopped while it is still running.
              busyCancelRef.current = null;
              setBusyCanCancel(false);
            }
            setBusyMessage(pdfOperationProgressMessage(progress));
          }
        },
      };
      let blob: Blob;
      if (kind === "slides") {
        blob = await exportSlidesPdf(currentProject, exportOptions);
      } else {
        try {
          blob = await exportAnnotatedPdf(currentProject, exportPdfBytes, kind, {
            ...exportOptions,
            annotationMode,
          });
        } catch (error) {
          if (
            annotationMode === "hybrid"
            && error instanceof PdfHybridFallbackRequiredError
          ) {
            if (pdfPreferencesRef.current.offerVisualPdfFallback) {
              setPendingVisualPdfFallback({
                project: currentProject,
                pdfBytes: exportPdfBytes,
                deviceCalendarSnapshot,
                mode: kind,
                capturedAt,
                boardTheme,
              });
              return;
            }
            throw new Error(
              "Higher-fidelity PDF export could not safely preserve this annotation stack. Visual PDF fallback offers are turned off in PDF settings.",
              { cause: error },
            );
          }
          throw error;
        }
      }
      if (controller.signal.aborted || pdfExportAbortControllerRef.current !== controller) return;
      const suffix = kind === "slides" ? "slides" : kind === "expand" ? "annotated-expanded" : "annotated-openboard-fit";
      downloadBlob(blob, `${safeFileStem(currentProject.title)}-${suffix}.pdf`);
    } catch (error) {
      if (!isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (pdfExportAbortControllerRef.current === controller) {
        pdfExportAbortControllerRef.current = null;
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
      }
    }
  }, []);

  const runPdfExport = useCallback(async (kind: "slides" | PdfExportMode) => {
    const currentProject = commitCurrentLiveScenePersistence();
    if (!currentProject) return;
    setPendingVisualPdfFallback(null);
    const exportPdfBytes = clonePdfBytes(pdfBytesRef.current);
    const capturedAt = Date.now();
    const boardTheme = editorThemeRef.current;
    const deviceCalendarSnapshot = createClassroomCalendarStoreV1(
      "device",
      deviceClassroomCalendarRef.current.events,
    );
    const exportProject = materializeProjectClassroomTimeWidgets(
      currentProject,
      capturedAt,
      deviceCalendarSnapshot,
      boardTheme,
    );
    await executePdfExport(
      exportProject,
      exportPdfBytes,
      kind,
      deviceCalendarSnapshot,
      "hybrid",
      capturedAt,
      boardTheme,
    );
  }, [commitCurrentLiveScenePersistence, executePdfExport]);

  const cancelVisualPdfFallback = useCallback(() => {
    setPendingVisualPdfFallback(null);
  }, []);

  const confirmVisualPdfFallback = useCallback(() => {
    const pending = pendingVisualPdfFallback;
    if (!pending) return;
    setPendingVisualPdfFallback(null);
    void executePdfExport(
      pending.project,
      pending.pdfBytes,
      pending.mode,
      pending.deviceCalendarSnapshot,
      "visual",
      pending.capturedAt,
      pending.boardTheme,
    );
  }, [executePdfExport, pendingVisualPdfFallback]);

  const runPptxExport = useCallback(async () => {
    const currentProject = commitCurrentLiveScenePersistence();
    if (!currentProject) return;
    setExportOpen(false);
    setBusyMessage("Exporting PowerPoint…");
    try {
      await afterNextPaint();
      const { exportSlidesPptx } = await import("./lib/export-pptx");
      const capturedAt = Date.now();
      const exportProject = materializeProjectClassroomTimeWidgets(
        currentProject,
        capturedAt,
        deviceClassroomCalendarRef.current,
        editorThemeRef.current,
      );
      const blob = await exportSlidesPptx(exportProject);
      downloadBlob(blob, `${safeFileStem(currentProject.title)}-slides.pptx`);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyMessage(null);
    }
  }, [commitCurrentLiveScenePersistence]);

  const runExcalidrawExport = useCallback(async (selectionOnly: boolean) => {
    if (!api || switchingSceneRef.current) return;
    setExportOpen(false);
    setBusyMessage("Preparing editable drawing…");
    try {
      const capturedAt = Date.now();
      const { selectedElementIds, selectedGroupIds } = api.getAppState();
      const selection = selectionOnly
        ? { selectedElementIds: { ...selectedElementIds }, selectedGroupIds: { ...selectedGroupIds } }
        : undefined;
      // Use the same current, project-only snapshot as Save. This also
      // restores canonical PDF pixels instead of device-only dark previews.
      const current = commitCurrentLiveScenePersistence();
      if (!current || current.activeSceneId !== hydratedSceneIdRef.current) {
        throw new Error("Wait for the current drawing to open, then try again.");
      }
      const scene = current.scenes[current.activeSceneId];
      await afterNextPaint();
      const { exportExcalidrawScene } = await import("./lib/export-excalidraw");
      const blob = exportExcalidrawScene(scene, selection, { capturedAt, projectCalendar: current.projectCalendar });
      const suffix = selectionOnly ? "-selection" : scene.pdfPage ? "-page" : "";
      downloadBlob(blob, safeFileStem(current.title) + suffix + ".excalidraw");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyMessage(null);
    }
  }, [api, commitCurrentLiveScenePersistence]);

  const runFullBoardExport = useCallback(async () => {
    if (!api || !project) return;
    setExportOpen(false);
    setBusyMessage("Exporting the full board…");
    try {
      await waitForSceneHydrationToSettle(() => switchingSceneRef.current);
      await afterNextPaint();
      const scene = currentSceneRef.current;
      const liveElements = api.getSceneElements();
      const elements = scene
        ? canonicalizePdfBackground(
          scene,
          liveElements as unknown as readonly Record<string, unknown>[],
        ) as unknown as readonly ExcalidrawElement[]
        : liveElements;
      const capturedAt = Date.now();
      const renderContext = classroomTimeRenderContext(
        elements,
        project.projectCalendar,
        deviceClassroomCalendarRef.current,
        capturedAt,
        editorThemeRef.current,
      );
      const materializedElements = materializeClassroomTimeWidgetsForExport(
        elements,
        capturedAt,
        renderContext,
      );
      const files = scene
        ? cloneBinaryFiles(persistentFilesForScene(scene, api.getFiles(), transientDarkPdfFileIdsRef.current))
        : cloneBinaryFiles(api.getFiles());
      const { blob, scale } = await exportFullBoardPng(api, { elements: materializedElements, files });
      downloadBlob(blob, `${safeFileStem(project.title)}-full-board.png`);
      api.setToast({
        message: scale < 1
          ? "Full board downloaded. A very large canvas was scaled to fit the safe image limit."
          : "Full board downloaded as a shareable PNG.",
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyMessage(null);
    }
  }, [api, project]);

  const openNativeImageExport = useCallback(async () => {
    if (!api || !project || nativeImageExportOpenRef.current) return;
    const requestGeneration = ++nativeImageExportRequestGenerationRef.current;
    // Scene changes during preparation are not dialog closes. Fence display
    // refreshes until Excalidraw reports the dialog, then until it closes.
    preparingNativeImageExportRef.current = true;
    nativeImageExportOpenRef.current = true;
    setExportOpen(false);
    setBusyMessage("Preparing image export…");
    let opened = false;
    try {
      await waitForSceneHydrationToSettle(() => switchingSceneRef.current);
      if (requestGeneration !== nativeImageExportRequestGenerationRef.current) return;
      const sceneId = hydratedSceneIdRef.current;
      if (!sceneId) return;
      const projectForImage = () => {
        const current = projectRef.current;
        if (!current || current.id !== project.id || switchingSceneRef.current
          || hydratedSceneIdRef.current !== sceneId) return false;
        const live = api.getSceneElementsIncludingDeleted();
        const projected = canonicalizeClassroomTimeWidgetsForClipboard(
          live,
          current.projectCalendar,
          imageExportOwnerIds(live),
          Date.now(),
          createLocalId,
        );
        if (projected !== live) {
          classroomTimeTickFenceRef.current.push({
            sceneId,
            elementFingerprint: classroomTimeElementFingerprint(projected),
            fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
          });
          if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
          api.updateScene({ elements: projected, captureUpdate: CaptureUpdateAction.NEVER });
        }
        return true;
      };
      if (!projectForImage()) return;
      await afterNextPaint();
      if (requestGeneration !== nativeImageExportRequestGenerationRef.current
        || switchingSceneRef.current || hydratedSceneIdRef.current !== sceneId) return;
      const scene = currentSceneRef.current;
      if (scene?.pdfPage) {
        suspendDarkPdfDisplayRef.current = true;
        darkPdfPreviewGenerationRef.current += 1;
        for (const controller of darkPdfRenderControllersRef.current) controller.abort();
        darkPdfRenderControllersRef.current.clear();
        // Retire the full-page display raster while the background still
        // references it so Excalidraw invalidates the decoded-image cache. The
        // native export dialog deliberately renders the canonical source page.
        retireActiveDarkPdfDisplayFile();
        darkPdfPreviewCacheRef.current.clear();
        darkPdfDisplayFileIdsRef.current.clear();
        const liveElements = api.getSceneElementsIncludingDeleted();
        const lightElements = canonicalizePdfBackground(
          scene,
          liveElements as unknown as readonly Record<string, unknown>[],
        ) as unknown as readonly ExcalidrawElement[];
        if (lightElements !== liveElements) {
          api.updateScene({
            elements: lightElements,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
        await afterNextPaint();
      }
      // Read the live scene again after paint and PDF replacement. No await
      // may separate this projection from the dialog's scene snapshot.
      if (requestGeneration !== nativeImageExportRequestGenerationRef.current || !projectForImage()) return;
      restoreExportOptionsFocusRef.current = true;
      api.updateScene({
        appState: {
          name: project.title,
          exportWithDarkMode: false,
          openDialog: { name: "imageExport" },
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      opened = true;
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      if (!opened && requestGeneration === nativeImageExportRequestGenerationRef.current) {
        finishNativeImageExport();
      }
      setBusyMessage(null);
    }
  }, [api, finishNativeImageExport, project, retireActiveDarkPdfDisplayFile]);

  const openEquationEditor = useCallback(() => {
    if (!api) return;
    const selectedIds = api.getAppState().selectedElementIds;
    const selectedEquation = api.getSceneElements().find(
      (element) => selectedIds[element.id] && latexSourceForElement(element),
    );
    setEquationEditor({
      targetId: selectedEquation?.id || null,
      initialSource: latexSourceForElement(selectedEquation) || "",
    });
    setMermaidEditor(null);
  }, [api]);

  const openMathTools = useCallback((launcher?: HTMLButtonElement) => {
    mathToolsLauncherRef.current = launcher ?? null;
    setMathToolEdit(api ? editableMathToolSelection(api.getSceneElements(), api.getAppState().selectedElementIds) : null);
    setExportOpen(false);
    setEquationEditor(null);
    setMermaidEditor(null);
    setMathInteraction(null);
    setIsMathToolsOpen(true);
  }, [api]);

  const mathToolViewport = useCallback((): MathToolViewport => {
    if (!api) return { zoom: 1 };
    const state = api.getAppState();
    const zoom = state.zoom.value;
    const target = mathToolEdit ? api.getSceneElements().find((element) => element.id === mathToolEdit.targetId) : null;
    if (!target || target.type !== "image") return { zoom };
    const metadata = sanitizeClassroomMathToolMetadata(target.customData?.classroomMathTool);
    if (!metadata) return { zoom };
    const centre = sceneCoordsToViewportCoords({ sceneX: target.x + target.width / 2, sceneY: target.y + target.height / 2 }, state);
    return {
      zoom,
      target: {
        ...centre, width: target.width * zoom, height: target.height * zoom,
        naturalWidth: metadata.naturalWidth, naturalHeight: metadata.naturalHeight,
        angle: target.angle, flipX: target.scale[0], flipY: target.scale[1],
      },
    };
  }, [api, mathToolEdit]);

  const finishMathRender = useCallback((operation: SceneOperation) => {
    if (pendingMathRenderRef.current !== operation) return;
    pendingMathRenderRef.current = null;
    if (sceneOperationBusyRef.current.delete(operation) && !sceneOperationBusyRef.current.size) {
      setBusyMessage(null);
    }
    finishSceneOperation(operation);
  }, [finishSceneOperation]);

  const closeMathTools = useCallback(() => {
    // Closing this dialog does not change the scene, so cancel its pending
    // render explicitly without interrupting any unrelated editor operations.
    const pending = pendingMathRenderRef.current;
    if (pending) {
      pending.controller.abort();
      finishMathRender(pending);
    }
    focusAfterMathToolsRef.current = "trigger";
    setIsMathToolsOpen(false);
    setMathToolEdit(null);
  }, [finishMathRender]);

  const prepareLiveClassroomTimeWidgetUpdate = useCallback((
    ownerId: string,
    metadata: ClassroomTimeWidgetMetadataV1,
    captureUpdate = CaptureUpdateAction.IMMEDIATELY,
  ): (() => void) => {
    if (!api || switchingSceneRef.current) throw new Error("That classroom time widget is no longer available.");
    const baseProject = commitCurrentLiveScenePersistence();
    const sceneId = hydratedSceneIdRef.current;
    const scene = sceneId ? baseProject?.scenes[sceneId] : undefined;
    if (!baseProject || !sceneId || !scene) throw new Error("That classroom time widget is no longer available.");
    const liveElements = api.getSceneElementsIncludingDeleted();
    let anchorFound = false;
    const withMetadata = liveElements.map((element) => {
      if (element.isDeleted || classroomTimeWidgetOwnerId(element) !== ownerId) return element;
      if (!classroomTimeWidgetMetadata(element)) return element;
      anchorFound = true;
      return replaceClassroomTimeMetadata(element, metadata);
    });
    if (!anchorFound) throw new Error("That classroom time widget is no longer available.");
    const now = Date.now();
    const renderContext = classroomTimeRenderContext(
      withMetadata,
      baseProject.projectCalendar,
      deviceClassroomCalendarRef.current,
      now,
      editorThemeRef.current,
    );
    const reconciled = reconcileClassroomTimeWidgets(withMetadata, {
      now,
      files: api.getFiles(),
      createId: createLocalId,
      renderContext,
    });
    const liveFiles = mergeSceneFiles(
      api.getFiles(),
      reconciled.addedFiles,
      reconciled.orphanedFileIds,
    );
    const projected = projectWithCurrentUndo(baseProject, {
      sceneId,
      elements: reconciled.elements,
      appState: api.getAppState(),
      files: persistentFilesForScene(scene, liveFiles, transientDarkPdfFileIdsRef.current),
      preserveDeleted: true,
    });
    if (!projected) throw new Error("That classroom time widget is no longer available.");
    assertImageEditFits(projected, pdfBytesRef.current, pendingPdfUndoRef.current);
    return () => {
      if (reconciled.addedFiles.length) api.addFiles([...reconciled.addedFiles]);
      for (const fileId of reconciled.orphanedFileIds) delete api.getFiles()[fileId];
      const anchorId = reconciled.elements.find((element) => (
        !element.isDeleted
        && classroomTimeWidgetOwnerId(element) === ownerId
        && classroomTimeWidgetMetadata(element) !== null
      ))?.id;
      classroomTimeAlarmAuthorityFenceRef.current.push({
        sceneId,
        elementFingerprint: classroomTimeElementFingerprint(reconciled.elements),
        fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
        expectedDisplayContentFingerprint: classroomTimeDisplayTickContentFingerprint(
          reconciled.elements,
        ),
      });
      if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
        classroomTimeAlarmAuthorityFenceRef.current.shift();
      }
      api.updateScene({
        elements: reconciled.elements,
        appState: anchorId ? replacementSelection([anchorId]) : undefined,
        captureUpdate,
      });
      commitLiveScenePersistence(sceneId, true);
      flushAutosave(true);
    };
  }, [api, commitCurrentLiveScenePersistence, commitLiveScenePersistence, flushAutosave]);

  const openClassroomTimeTool = useCallback((kind: ClassroomTimeWidgetKind) => {
    const ownerId = createLocalId();
    const metadata = createClassroomTimeMetadataFromPreferences(
      kind,
      ownerId,
      classroomTimePreferencesRef.current,
    );
    focusAfterMathToolsRef.current = null;
    setIsMathToolsOpen(false);
    setMathToolEdit(null);
    setClassroomTimeDialog({ mode: "insert", metadata });
  }, []);

  const reconcileExternalClassroomAlarmRegistry = useCallback((
    registry: ClassroomAlarmRegistryV1,
  ) => {
    try {
      const finishVerification = () => {
        pendingAlarmReadRef.current = false;
        setAlarmReadWarning(false);
      };
      const now = Date.now();
      const publishedProject = projectRef.current;
      if (!publishedProject) return;
      const superseded = newerClassroomAlarmIdentitiesInProject(
        publishedProject,
        registry,
        now,
      );
      const supersededKeys = new Set(superseded.map(classroomAlarmIdentityKey));
      for (const ownerId of classroomTimeOwnerIds(publishedProject)) {
        for (const target of ["timer", "pomodoro"] as const) {
          const key = classroomAlarmIdentityKey({
            sourceProjectId: publishedProject.id,
            ownerId,
            target,
          });
          if (supersededKeys.has(key)) {
            supersededClassroomAlarmIdentityKeysRef.current.add(key);
          } else {
            supersededClassroomAlarmIdentityKeysRef.current.delete(key);
          }
        }
      }
      if (superseded.length) {
        setErrorMessage(SUPERSEDED_CLASSROOM_ALARM_WARNING);
      }
      const baseProject = commitCurrentLiveScenePersistence() ?? projectRef.current;
      if (!baseProject) return;
      const safeProject = pauseUnauthorizedClassroomTimeWidgetsInProject(
        baseProject,
        { ...registry, jobs: applyClassroomAlarmCancellationAuthority(registry.jobs, registry.cancellationTombstones, now) },
        now,
        classroomTimeStagedTransactionIdsRef.current,
      );
      if (safeProject === baseProject) {
        finishVerification();
        if (supersededClassroomAlarmIdentityKeysRef.current.size === 0) flushAutosave(true);
        return;
      }
      classroomTimeAsyncOperationGenerationRef.current += 1;
      assertProjectFitsContentBudget(safeProject, pdfBytesRef.current);
      const sceneId = hydratedSceneIdRef.current;
      const safeScene = sceneId && safeProject.activeSceneId === sceneId
        ? safeProject.scenes[sceneId]
        : null;
      const rehydrateInterruptedSwitch = !!api && !!safeScene && switchingSceneRef.current;
      let display: ReturnType<typeof materializeClassroomTimeSceneForDisplay> | null = null;
      if (api && safeScene && !rehydrateInterruptedSwitch) {
        display = materializeClassroomTimeSceneForDisplay(
          safeScene.elements as unknown as readonly ExcalidrawElement[],
          safeScene.files as unknown as BinaryFiles,
          safeProject.projectCalendar,
          deviceClassroomCalendarRef.current,
          now,
          createLocalId,
          editorThemeRef.current,
        );
      }
      stageProjectMutationForAutosave(safeProject);
      if (rehydrateInterruptedSwitch && safeScene) {
        loadSceneIntoEditor(safeScene);
      } else if (api && display && sceneId) {
        if (display.addedFiles.length) api.addFiles([...display.addedFiles]);
        for (const fileId of display.orphanedFileIds) delete api.getFiles()[fileId];
        classroomTimeAlarmAuthorityFenceRef.current.push({
          sceneId,
          elementFingerprint: classroomTimeElementFingerprint(display.elements),
          fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
        });
        if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
          classroomTimeAlarmAuthorityFenceRef.current.shift();
        }
        api.updateScene({
          elements: display.elements,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
      finishVerification();
      flushAutosave(true);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [
    api,
    commitCurrentLiveScenePersistence,
    flushAutosave,
    loadSceneIntoEditor,
    stageProjectMutationForAutosave,
  ]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== CLASSROOM_ALARM_REGISTRY_STORAGE_KEY && event.key !== null) return;
      classroomTimeAsyncOperationGenerationRef.current += 1;
      if (pendingAlarmReadRef.current) return;
      const registry = tryReadClassroomAlarmRegistry();
      if (registry) reconcileExternalClassroomAlarmRegistry(registry);
      else deferAlarmRead();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [deferAlarmRead, reconcileExternalClassroomAlarmRegistry]);

  const verifyDeferredClassroomAlarms = useCallback(async () => {
    let registry = tryReadClassroomAlarmRegistry();
    if (!registry) return;
    pruneResolvedClassroomAlarmTransactionIds(
      classroomTimeStagedTransactionIdsRef.current,
      registry,
    );
    const startup = deferredStartupAlarmsRef.current;
    const startupIsCurrent = !!startup
      && startup.fileOpenGeneration === fileOpenGenerationRef.current;
    // A power loss, activation interruption, or unavailable rollback read can
    // leave an exact stage awaiting resolution. Activate it only when the
    // current published lesson still contains every staged generation;
    // otherwise roll back that exact receipt. Never recreate a missing job or
    // cancel by identity.
    for (const receipt of listStagedClassroomAlarmTransactions(registry)) {
      const tracked = classroomTimeStagedTransactionIdsRef.current.has(receipt.transactionId);
      const matchesStartup = startupIsCurrent && receipt.stagedJobs.every((job) => (
        startup.descriptors.some((descriptor) => classroomAlarmJobMatchesDescriptor(job, descriptor))
      ));
      if (!tracked && !matchesStartup) continue;
      const pending = receipt.stagedJobs.map(pendingClassroomAlarmJob);
      const isCurrentStage = (snapshot: ClassroomAlarmRegistryV1) => (
        matchStagedClassroomAlarmTransaction(snapshot, pending, Date.now())?.transactionId
          === receipt.transactionId
      );
      if (!isCurrentStage(registry)) continue;
      const stillPublished = () => !!projectRef.current
        && classroomAlarmTransactionReceiptMatchesProject(receipt, projectRef.current);
      try {
        const published = stillPublished();
        if (published) recordUnsavedClassroomAlarmJobs(receipt.stagedJobs);
        const result = published
          ? await activateClassroomAlarmTransaction(receipt, Date.now(), undefined, stillPublished)
          : await rollbackClassroomAlarmTransaction(receipt, Date.now());
        if (result.readUnavailable) return;
      } catch {
        // A competing change can retire the receipt while waiting for the
        // lock. Resolve against the current registry, never by identity.
      }
      registry = tryReadClassroomAlarmRegistry();
      if (!registry) return;
      pruneResolvedClassroomAlarmTransactionIds(
        classroomTimeStagedTransactionIdsRef.current,
        registry,
      );
      // A failed write can leave the exact job staged. Retry on a later tick
      // without publishing a guessed pause.
      if (isCurrentStage(registry)) return;
    }
    deferredStartupAlarmsRef.current = null;
    reconcileExternalClassroomAlarmRegistry(registry);
  }, [reconcileExternalClassroomAlarmRegistry, recordUnsavedClassroomAlarmJobs]);

  // Build and validate the edit from the current scene *after* waiting for
  // the lock but *before* removing an alarm. A capacity or Undo rejection must
  // leave the original alarm intact. Publish only the candidate we validated.
  const applyClassroomTimeWidgetEdit = useCallback(async (
    fence: ClassroomTimeSchedulerPublicationFence,
    expectation: ClassroomAlarmCancellationExpectation,
    prepare: () => () => void,
    nowMs = Date.now(),
  ): Promise<boolean> => {
    if (!expectation.jobs.length
      && !expectation.completedGenerations.length
      && !expectation.absentIdentities.length) {
      const publish = prepare();
      publish();
      return true;
    }
    pendingClassroomTimeControlRef.current = fence;
    try {
      let publish: (() => void) | undefined;
      let preparationError: unknown;
      const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
        expectation.jobs,
        expectation.completedGenerations,
        expectation.absentIdentities,
        nowMs,
        undefined,
        () => {
          if (!isCurrentClassroomTimeAsyncOperation(fence, true)) {
            throw new DOMException("The board changed before the alarm write.", "AbortError");
          }
          try {
            publish = prepare();
          } catch (error) {
            preparationError = error;
            throw error;
          }
        },
      );
      if (preparationError) throw preparationError;
      const cancelled = !!cancellation.receipt?.cancelledJobs.length;
      if (!isCurrentClassroomTimeAsyncOperation(fence, true) || isAbortLikeError(cancellation.error)) {
        if (cancelled) pauseUnauthorizedLiveClassroomTimeWidgets();
        if (sceneOperationMountedRef.current && projectRef.current?.id === fence.project?.id
          && hydratedSceneIdRef.current === fence.activeSceneId
          && classroomTimeAsyncOperationGenerationRef.current === fence.operationGeneration) {
          setErrorMessage(cancelled
            ? "The board changed after the alarm was cancelled. Check the timer and press Start to restart it."
            : "The board changed. Try the widget change again.");
        }
        return false;
      }
      if (cancellation.status !== "persisted" || !publish) {
        throw new Error("The widget could not be changed because its alarm changes could not be saved on this device.");
      }
      try {
        publish();
      } catch (error) {
        if (!cancelled) throw error;
        pauseUnauthorizedLiveClassroomTimeWidgets();
        throw new Error("The alarm was cancelled, but the widget change failed. Check the timer and press Start to restart it.");
      }
      return true;
    } finally {
      if (pendingClassroomTimeControlRef.current === fence) pendingClassroomTimeControlRef.current = null;
    }
  }, [isCurrentClassroomTimeAsyncOperation, pauseUnauthorizedLiveClassroomTimeWidgets]);

  const submitClassroomTimeWidget = useCallback(async (metadata: ClassroomTimeWidgetMetadataV1, signal: AbortSignal) => {
    if (!api || !classroomTimeDialog) return;
    try {
      if (classroomTimeDialog.mode === "update") {
        const operationFence = beginClassroomTimeAsyncOperation();
        if (!operationFence) return;
        const currentProject = projectRef.current;
        const anchor = api.getSceneElements().find((element) => (
          element.id === classroomTimeDialog.anchorId
        ));
        if (!currentProject || !anchor) {
          throw new Error("That classroom time widget is no longer available.");
        }
        const oldDescriptors = activeClassroomTimeAlarmDescriptors(
          currentProject.id,
          [anchor],
        );
        let safeMetadata = metadata;
        const requestedDescriptors = activeClassroomTimeAlarmDescriptors(
          currentProject.id,
          [replaceClassroomTimeMetadata(anchor, safeMetadata)],
        );
        for (const descriptor of requestedDescriptors) {
          const existing = oldDescriptors.find((candidate) => candidate.id === descriptor.id);
          if (!existing || !classroomAlarmJobMatchesDescriptor(
            classroomAlarmJobFromDescriptor(existing),
            descriptor,
          )) {
            safeMetadata = applyClassroomTimeControl(
              safeMetadata,
              descriptor.target,
              "pause",
              Date.now(),
            );
          }
        }
        const cancellation = customizedClassroomAlarmCancellationExpectation(currentProject.id, anchor, safeMetadata);
        if (!await applyClassroomTimeWidgetEdit(
          operationFence,
          cancellation,
          () => {
            // Cancel, Escape or unmount can retire this draft while another
            // tab holds the alarm lock. Check before cancelling the old job.
            signal.throwIfAborted();
            return prepareLiveClassroomTimeWidgetUpdate(safeMetadata.ownerId, safeMetadata);
          },
        )) return;
        if (signal.aborted) return;
        setClassroomTimeDialog((current) => current === classroomTimeDialog ? null : current);
        showClassroomTimeConfirmationToast(
          cancellation.jobs.length || cancellation.completedGenerations.length || cancellation.absentIdentities.length
            ? "Classroom time widget updated. Changed alarms are paused until you press Start."
            : "Classroom time widget updated.",
        );
        return;
      }
      const baseProject = commitCurrentLiveScenePersistence();
      const sceneId = hydratedSceneIdRef.current;
      const scene = sceneId ? baseProject?.scenes[sceneId] : undefined;
      if (!baseProject || !sceneId || !scene || switchingSceneRef.current) return;
      if (countProjectClassroomTimeWidgets(baseProject) >= MAX_CLASSROOM_TIME_WIDGETS) {
        throw new Error(`A project can contain at most ${MAX_CLASSROOM_TIME_WIDGETS} classroom time widgets.`);
      }
      const appState = api.getAppState();
      const center = viewportCoordsToSceneCoords({
        clientX: appState.offsetLeft + appState.width / 2,
        clientY: appState.offsetTop + appState.height / 2,
      }, appState);
      const now = Date.now();
      const created = createClassroomTimeWidgetScene({
        metadata,
        x: center.x - 170,
        y: center.y - 125,
        now,
        createId: createLocalId,
      });
      const initialElements = [...api.getSceneElementsIncludingDeleted(), ...created.elements];
      const initialFiles = mergeSceneFiles(api.getFiles(), created.files, []);
      const renderContext = classroomTimeRenderContext(
        initialElements,
        baseProject.projectCalendar,
        deviceClassroomCalendarRef.current,
        now,
        editorThemeRef.current,
      );
      const reconciled = reconcileClassroomTimeWidgets(initialElements, {
        now,
        files: initialFiles,
        createId: createLocalId,
        renderContext,
      });
      const liveFiles = mergeSceneFiles(
        initialFiles,
        reconciled.addedFiles,
        reconciled.orphanedFileIds,
      );
      const projected = projectWithCurrentUndo(baseProject, {
        sceneId,
        elements: reconciled.elements,
        appState,
        files: persistentFilesForScene(scene, liveFiles, transientDarkPdfFileIdsRef.current),
        preserveDeleted: true,
      });
      if (!projected) return;
      assertImageEditFits(projected, pdfBytesRef.current, pendingPdfUndoRef.current);
      api.addFiles([...created.files, ...reconciled.addedFiles]);
      for (const fileId of reconciled.orphanedFileIds) delete api.getFiles()[fileId];
      api.setActiveTool({ type: "selection" });
      api.updateScene({
        elements: reconciled.elements,
        appState: replacementSelection([created.anchorId]),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      commitLiveScenePersistence(sceneId, true);
      flushAutosave(true);
      setClassroomTimeDialog(null);
      showClassroomTimeConfirmationToast(`${metadata.label || "Classroom time widget"} added.`);
    } catch (error) {
      if (!signal.aborted) setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [
    api,
    beginClassroomTimeAsyncOperation,
    applyClassroomTimeWidgetEdit,
    classroomTimeDialog,
    commitCurrentLiveScenePersistence,
    commitLiveScenePersistence,
    flushAutosave,
    prepareLiveClassroomTimeWidgetUpdate,
    showClassroomTimeConfirmationToast,
  ]);

  const createClassroomTimeCalendarEvent = useCallback(async (
    layer: "device" | "project",
    draft: ClassroomCalendarEventDraft,
  ): Promise<ClassroomCalendarEventCreateResult> => {
    try {
      const timestamp = new Date().toISOString();
      const event: ClassroomCalendarEventV1 = {
        schemaVersion: 1,
        id: createLocalId(),
        date: draft.date,
        title: draft.title.trim(),
        ...(draft.note?.trim() ? { note: draft.note.trim() } : {}),
        color: draft.color,
        allDay: draft.allDay,
        ...(!draft.allDay && draft.startTime ? { startTime: draft.startTime } : {}),
        ...(!draft.allDay && draft.endTime ? { endTime: draft.endTime } : {}),
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      if (layer === "device") {
        const result = await mutateDeviceClassroomCalendar((store) => (
          upsertClassroomCalendarEvent(store, event)
        ));
        if (result.status !== "persisted") {
          throw new Error("The device calendar event could not be saved durably.");
        }
        deviceClassroomCalendarRef.current = result.store;
        setDeviceClassroomCalendar(result.store);
        return { status: "created" };
      }
      const currentProject = projectRef.current;
      if (!currentProject) return { status: "failed", message: "No project is open." };
      const projectCalendar = upsertClassroomCalendarEvent(
        currentProject.projectCalendar ?? createClassroomCalendarStoreV1("project"),
        event,
      );
      const nextProject = {
        ...currentProject,
        projectCalendar,
        updatedAt: nowIso(),
      };
      assertProjectFitsContentBudget(nextProject, pdfBytesRef.current);
      stageProjectMutationForAutosave(nextProject);
      window.requestAnimationFrame(() => flushAutosave(true));
      const dialogMetadata = classroomTimeDialog?.metadata;
      const keepsAllProjectEvents = !!dialogMetadata
        && (dialogMetadata.kind === "calendar" || dialogMetadata.kind === "dashboard")
        && dialogMetadata.calendar.projectEventIds.length === 0;
      return keepsAllProjectEvents
        ? { status: "created" }
        : { status: "created", projectEventId: event.id };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setErrorMessage(message);
      return { status: "failed", message };
    }
  }, [classroomTimeDialog?.metadata, flushAutosave, stageProjectMutationForAutosave]);

  const restoreClassroomTimeWidgetDefaults = useCallback((kind: ClassroomTimeWidgetKind) => {
    const ownerId = classroomTimeDialog?.metadata.ownerId ?? createLocalId();
    return createClassroomTimeMetadataFromPreferences(
      kind,
      ownerId,
      DEFAULT_CLASSROOM_TIME_PREFERENCES as ClassroomTimePreferencesV1,
    );
  }, [classroomTimeDialog?.metadata.ownerId]);

  const saveClassroomTimeDefaults = useCallback((metadata: ClassroomTimeWidgetMetadataV1) => {
    void (async () => {
      try {
        const result = await persistClassroomTimePreferencePatch(
          classroomTimePreferencesRef.current,
          classroomTimePreferencePatchForMetadata(metadata),
        );
        classroomTimePreferencesRef.current = result.preferences;
        setClassroomTimePreferences(result.preferences);
        if (result.status !== "persisted" && result.status !== "memory-only") {
          setErrorMessage("Classroom time defaults could not be saved on this device.");
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, []);

  const setClassroomAlarmPreferences = useCallback((preferences: { muted: boolean; volume: number }) => {
    void (async () => {
      try {
        const result = await persistClassroomTimePreferencePatch(
          classroomTimePreferencesRef.current,
          { muted: preferences.muted, masterVolume: preferences.volume },
        );
        classroomTimePreferencesRef.current = result.preferences;
        setClassroomTimePreferences(result.preferences);
        if (result.status !== "persisted" && result.status !== "memory-only") {
          setErrorMessage("Alarm preferences could not be saved on this device.");
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, []);

  const testClassroomAlarm = useCallback((tone: ClassroomAlarmTone) => {
    void (async () => {
      try {
        const prepared = await prepareClassroomAlarmAudio();
        if (prepared.status !== "ready") {
          setErrorMessage("Your browser blocked alarm audio. Try Test alarm again after interacting with the page.");
          return;
        }
        const preferences = classroomTimePreferencesRef.current;
        const playback = await testClassroomAlarmTone(
          tone,
          preferences.masterVolume,
          preferences.muted,
        );
        if (playback.status === "blocked" || playback.status === "unavailable") {
          setErrorMessage("Alarm audio is unavailable in this browser.");
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, []);

  const controlSelectedClassroomTimeWidget = useCallback((
    command: ClassroomTimeOverlayCommand,
    target: ClassroomTimeOverlayTarget,
  ) => {
    const selection = presentationRef.current
      ? presentationClassroomTimeSelection
      : selectedClassroomTime;
    if (!selection) return;
    setClassroomTimeActiveTarget(target);
    // An extension replaces one precise alarm generation. A second click
    // must read the first one's published deadline after activation, without
    // invalidating its in-flight transaction. Reset, a scene change or any
    // other superseding operation retires the remaining clicks.
    const stillCurrent = (batch: PendingMinuteAdjustments) => {
      const fence = batch.fence;
      return pendingMinuteAdjustmentsRef.current === batch && fence
        && sceneOperationMountedRef.current && !switchingSceneRef.current
        && fence.project?.id === projectRef.current?.id
        && fence.activeSceneId === hydratedSceneIdRef.current
        && fence.hydrationGeneration === sceneHydrationGenerationRef.current
        && fence.operationGeneration === classroomTimeAsyncOperationGenerationRef.current;
    };
    const pending = pendingMinuteAdjustmentsRef.current;
    if (command === "add-minute" && pending?.anchorId === selection.anchorId
      && pending.target === target && stillCurrent(pending)) {
      pending.queued += 1;
      return;
    }
    const batch: PendingMinuteAdjustments | null = command === "add-minute"
      ? { anchorId: selection.anchorId, target, queued: 0, fence: null } : null;
    pendingMinuteAdjustmentsRef.current = batch;
    const execute = async () => {
      let operationFence: ClassroomTimeSchedulerPublicationFence | null = null;
      let stagedReceipt: ClassroomAlarmTransactionReceiptV1 | null = null;
      try {
        operationFence = beginClassroomTimeAsyncOperation();
        if (!operationFence) return;
        if (batch) batch.fence = operationFence;
        pendingClassroomTimeControlRef.current = operationFence;
        const alarmEnabled = (
          selection.metadata.kind === "timer"
          || selection.metadata.kind === "pomodoro"
          || selection.metadata.kind === "dashboard"
        ) && selection.metadata.alarm.enabled;
        if (command === "start") {
          let preparationStatus: "blocked" | "ready" | "unavailable" = "unavailable";
          try {
            preparationStatus = (await prepareClassroomAlarmAudio()).status;
          } catch {
            // The countdown is still useful without audio. The visible warning
            // below keeps the silent-alarm risk explicit before time is up.
          }
          if (alarmEnabled) {
            const preferences = classroomTimePreferencesRef.current;
            const warning = classroomAlarmStartWarning(
              preparationStatus,
              preferences.muted,
              preferences.masterVolume,
            );
            if (warning) setErrorMessage(warning);
          }
        }
        if (!isCurrentClassroomTimeAsyncOperation(operationFence, true)) return;
        if (!api) throw new Error("The classroom time widget is unavailable.");
        const currentProject = projectRef.current;
        const anchor = api.getSceneElements().find((element) => element.id === selection.anchorId);
        const liveMetadata = anchor ? classroomTimeWidgetMetadata(anchor) : null;
        if (!currentProject || !anchor || !liveMetadata || liveMetadata.ownerId !== selection.ownerId) {
          throw new Error("That classroom time widget is no longer available.");
        }
        const identity = {
          sourceProjectId: currentProject.id,
          ownerId: selection.ownerId,
          target,
        } as const;
        const wallNowMs = Date.now();
        const nowMs = command === "start" || command === "skip"
          ? nextClassroomAlarmGenerationStartMs(
              readClassroomAlarmRegistry(),
              identity,
              wallNowMs,
            )
          : wallNowMs;
        const metadata = applyClassroomTimeControl(
          liveMetadata,
          target,
          command,
          nowMs,
        );
        const descriptor = activeClassroomTimeAlarmDescriptors(
          currentProject.id,
          [replaceClassroomTimeMetadata(anchor, metadata)],
        ).find((candidate) => candidate.id === `${selection.ownerId}:${target}`);
        const previousRuntime = liveMetadata.kind === "timer" && target === "timer"
          ? liveMetadata.runtime
          : liveMetadata.kind === "pomodoro" && target === "pomodoro"
            ? liveMetadata.runtime
            : liveMetadata.kind === "dashboard" && target === "timer"
              ? liveMetadata.timerRuntime
              : liveMetadata.kind === "dashboard" && target === "pomodoro"
                ? liveMetadata.pomodoroRuntime
                : null;
        const mustCancel = command === "pause"
          || command === "reset"
          || (command === "skip" && !descriptor)
          || (command === "add-minute" && (
            previousRuntime?.status === "completed"
            || (previousRuntime?.status === "running"
              && previousRuntime.deadlineMs !== null && previousRuntime.deadlineMs <= nowMs)
          ));
        if (mustCancel) {
          const previousDescriptor = activeClassroomTimeAlarmDescriptors(
            currentProject.id,
            [anchor],
          ).find((candidate) => candidate.id === `${selection.ownerId}:${target}`);
          if (!await applyClassroomTimeWidgetEdit(
            operationFence,
            classroomAlarmCancellationExpectation(
              previousDescriptor ? [previousDescriptor] : [],
              [identity],
              completedClassroomTimeAlarmGenerationsForElements(
                currentProject.id,
                [anchor],
                nowMs,
              ),
              nowMs,
            ),
            () => prepareLiveClassroomTimeWidgetUpdate(selection.ownerId, metadata),
            nowMs,
          )) return;
        } else if (descriptor && command === "add-minute") {
          const previous = activeClassroomTimeAlarmDescriptors(currentProject.id, [anchor])
            .find((candidate) => candidate.id === descriptor.id);
          if (!previous) throw new Error("The original classroom alarm is no longer running.");
          const fence = operationFence;
          const adjustment = await extendPendingClassroomAlarm(
            classroomAlarmJobFromDescriptor(previous),
            classroomAlarmJobFromDescriptor(descriptor),
            nowMs,
            () => {
              if (!isCurrentClassroomTimeAsyncOperation(fence, true)) {
                throw new Error("This timer adjustment was superseded.");
              }
              const publish = prepareLiveClassroomTimeWidgetUpdate(selection.ownerId, metadata);
              // Runs inside the registry lock turn, immediately before the
              // extended deadline becomes pending.
              recordUnsavedClassroomAlarmGeneration(currentProject.id, metadata, descriptor);
              return publish;
            },
          );
          if (adjustment.status !== "persisted") {
            if (!isCurrentClassroomTimeAsyncOperation(fence, true)) return;
            throw new Error("Could not confirm the extra minute. Check the timer before relying on its alarm.");
          }
          setClassroomTimeAlarmNotice((current) => (
            classroomTimeAlarmNoticeAfterSupersedingJob(current, descriptor.id)
          ));
        } else if (descriptor) {
          const reservedJob = classroomAlarmJobFromDescriptor(descriptor);
          const reservation = await stageTrustedClassroomAlarmJobs(
            [reservedJob],
            nowMs,
          );
          if (reservation.status !== "persisted" || !reservation.receipt) {
            if (!isCurrentClassroomTimeAsyncOperation(operationFence, true)) return;
            throw new Error("The classroom alarm could not be scheduled on this device.");
          }
          stagedReceipt = reservation.receipt;
          trackPreparedClassroomAlarmReceipts([stagedReceipt]);
          if (!isCurrentClassroomTimeAsyncOperation(operationFence, true)) {
            if (!await rollbackPreparedClassroomAlarmReceipts([stagedReceipt])) {
              pausePublishedClassroomAlarmJobs(stagedReceipt.stagedJobs.map(pendingClassroomAlarmJob));
              throw new Error("A superseded classroom alarm could not be rolled back durably.");
            }
            return;
          }
        }
        if (!mustCancel && !(descriptor && command === "add-minute")) {
          const publish = prepareLiveClassroomTimeWidgetUpdate(selection.ownerId, metadata);
          publish();
        }
        setPresentationClassroomTimeSelection((remembered) => (
          updateRememberedPresentationClassroomTimeSelection(remembered, {
            ...selection,
            metadata,
          }, {
            projectId: projectRef.current?.id || null,
            sceneId: hydratedSceneIdRef.current,
          })
        ));
        if (stagedReceipt) {
          const publishedReceipt = stagedReceipt;
          if (!await activatePublishedClassroomAlarmReceipts([publishedReceipt])) {
            throw new Error("The timer was paused because its alarm could not be activated durably.");
          }
          setClassroomTimeAlarmNotice((current) => (
            classroomTimeAlarmNoticeAfterSupersedingJob(current, publishedReceipt.stagedJobs[0].id)
          ));
        }
        const identityKey = classroomAlarmIdentityKey(identity);
        const latestRegistry = tryReadClassroomAlarmRegistry();
        const latestProject = projectRef.current;
        if (!latestRegistry || !latestProject) {
          // A successful local UI update is not proof that this tab owns the
          // alarm identity. Keep any stale-tab autosave fence until a registry
          // read can verify that no remote generation supersedes this view.
          supersededClassroomAlarmIdentityKeysRef.current.add(identityKey);
          deferAlarmRead();
        } else if (newerClassroomAlarmIdentitiesInProject(
          latestProject,
          latestRegistry,
          Date.now(),
        ).some((candidate) => classroomAlarmIdentityKey(candidate) === identityKey)) {
          supersededClassroomAlarmIdentityKeysRef.current.add(identityKey);
        } else {
          supersededClassroomAlarmIdentityKeysRef.current.delete(identityKey);
        }
        if (supersededClassroomAlarmIdentityKeysRef.current.size === 0) {
          window.requestAnimationFrame(() => flushAutosave(true));
        }
        return true;
      } catch (error) {
        if (
          stagedReceipt
          && classroomTimeStagedTransactionIdsRef.current.has(stagedReceipt.transactionId)
        ) {
          const rolledBack = await rollbackPreparedClassroomAlarmReceipts([stagedReceipt]);
          if (!rolledBack) {
            pausePublishedClassroomAlarmJobs(
              stagedReceipt.stagedJobs.map(pendingClassroomAlarmJob),
            );
          }
        }
        setErrorMessage(error instanceof Error ? error.message : String(error));
      } finally {
        if (pendingClassroomTimeControlRef.current === operationFence) {
          pendingClassroomTimeControlRef.current = null;
        }
      }
    };
    void (async () => {
      try {
        while (await execute()) {
          if (!batch || !batch.queued || !stillCurrent(batch)) break;
          batch.queued -= 1;
        }
      } finally {
        if (pendingMinuteAdjustmentsRef.current === batch) pendingMinuteAdjustmentsRef.current = null;
      }
    })();
  }, [
    api,
    activatePublishedClassroomAlarmReceipts,
    beginClassroomTimeAsyncOperation,
    deferAlarmRead,
    flushAutosave,
    isCurrentClassroomTimeAsyncOperation,
    pausePublishedClassroomAlarmJobs,
    applyClassroomTimeWidgetEdit,
    prepareLiveClassroomTimeWidgetUpdate,
    presentationClassroomTimeSelection,
    recordUnsavedClassroomAlarmGeneration,
    rollbackPreparedClassroomAlarmReceipts,
    selectedClassroomTime,
    trackPreparedClassroomAlarmReceipts,
  ]);

  const customizeSelectedClassroomTimeWidget = useCallback(() => {
    if (!selectedClassroomTime) return;
    setClassroomTimeDialog({
      mode: "update",
      anchorId: selectedClassroomTime.anchorId,
      metadata: selectedClassroomTime.metadata,
    });
  }, [selectedClassroomTime]);

  const duplicateSelectedClassroomTimeWidget = useCallback(() => {
    if (!api || !selectedClassroomTime) return;
    try {
      const baseProject = commitCurrentLiveScenePersistence();
      const sceneId = hydratedSceneIdRef.current;
      const scene = sceneId ? baseProject?.scenes[sceneId] : undefined;
      if (!baseProject || !sceneId || !scene) return;
      if (countProjectClassroomTimeWidgets(baseProject) >= MAX_CLASSROOM_TIME_WIDGETS) {
        throw new Error(`A project can contain at most ${MAX_CLASSROOM_TIME_WIDGETS} classroom time widgets.`);
      }
      const liveElements = api.getSceneElements();
      const source = liveElements.filter((element) => (
        classroomTimeWidgetOwnerId(element) === selectedClassroomTime.ownerId
      ));
      if (!source.length) throw new Error("That classroom time widget is no longer available.");
      const forked = forkClassroomTimeWidgets(source, Date.now(), createLocalId);
      const duplicated = forked.elements.map((element) => ({
        ...element,
        x: element.x + 24,
        y: element.y + 24,
      })) as ExcalidrawElement[];
      const elements = [...api.getSceneElementsIncludingDeleted(), ...duplicated];
      const candidate = projectWithCurrentUndo(baseProject, {
        sceneId,
        elements,
        appState: api.getAppState(),
        files: persistentFilesForScene(scene, api.getFiles(), transientDarkPdfFileIdsRef.current),
        preserveDeleted: true,
      });
      if (!candidate) return;
      assertProjectFitsContentBudget(candidate, pdfBytesRef.current);
      const anchorId = duplicated.find((element) => classroomTimeWidgetMetadata(element) !== null)?.id;
      api.updateScene({
        elements,
        appState: anchorId ? replacementSelection([anchorId]) : undefined,
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      commitLiveScenePersistence(sceneId, true);
      flushAutosave(true);
      showClassroomTimeConfirmationToast("Classroom time widget duplicated.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [
    api,
    commitCurrentLiveScenePersistence,
    commitLiveScenePersistence,
    flushAutosave,
    selectedClassroomTime,
    showClassroomTimeConfirmationToast,
  ]);

  const removeSelectedClassroomTimeWidget = useCallback((action: "convert" | "delete") => {
    if (!api || !selectedClassroomTime) return;
    const ownerId = selectedClassroomTime.ownerId;
    const sceneId = hydratedSceneIdRef.current;
    const operationFence = beginClassroomTimeAsyncOperation();
    if (!sceneId || !operationFence) return;
    void (async () => {
      try {
        const currentProject = projectRef.current;
        if (!currentProject) return;
        const removalIdentities = (["timer", "pomodoro"] as const).map((target) => ({
          sourceProjectId: currentProject.id,
          ownerId,
          target,
        }));
        const applied = await applyClassroomTimeWidgetEdit(
          operationFence,
          classroomAlarmCancellationExpectation(
            projectClassroomTimeAlarmDescriptors(currentProject),
            removalIdentities,
            projectCompletedClassroomTimeAlarmGenerations(currentProject),
          ),
          () => {
          const now = Date.now();
          const baseProject = commitCurrentLiveScenePersistence();
          const scene = baseProject?.scenes[sceneId];
          if (!baseProject || hydratedSceneIdRef.current !== sceneId || !scene) {
            throw new Error("That classroom time widget is no longer available.");
          }
          const live = api.getSceneElementsIncludingDeleted();
          if (!live.some((element) => !element.isDeleted && classroomTimeWidgetOwnerId(element) === ownerId)) {
            throw new Error("That classroom time widget is no longer available.");
          }
          const elements = action === "convert"
            ? ungroupClassroomTimeWidget(live, ownerId, now, baseProject.projectCalendar, editorThemeRef.current)
            : live.map((element) => (
                !element.isDeleted && classroomTimeWidgetOwnerId(element) === ownerId
                  ? newElementWith(element, { isDeleted: true })
                  : element
              ));
          const candidate = projectWithCurrentUndo(baseProject, {
            sceneId,
            elements,
            appState: api.getAppState(),
            files: persistentFilesForScene(
              scene,
              api.getFiles(),
              transientDarkPdfFileIdsRef.current,
            ),
            preserveDeleted: true,
          });
          if (!candidate) throw new Error("That classroom time widget is no longer available.");
          assertProjectFitsContentBudget(candidate, pdfBytesRef.current);
          return () => {
            classroomTimeAlarmAuthorityFenceRef.current.push({
              sceneId,
              elementFingerprint: classroomTimeElementFingerprint(elements),
              fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
            });
            if (classroomTimeAlarmAuthorityFenceRef.current.length > 8) {
              classroomTimeAlarmAuthorityFenceRef.current.shift();
            }
            api.updateScene({ elements, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
            stageProjectMutationForAutosave(candidate);
            flushAutosave(true);
            setSelectedClassroomTime(null);
          };
          },
        );
        if (applied) showClassroomTimeConfirmationToast(action === "convert"
          ? "Widget converted to ordinary editable elements."
          : "Classroom time widget deleted. Use Undo to restore it.");
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, [
    api,
    beginClassroomTimeAsyncOperation,
    applyClassroomTimeWidgetEdit,
    commitCurrentLiveScenePersistence,
    flushAutosave,
    selectedClassroomTime,
    showClassroomTimeConfirmationToast,
    stageProjectMutationForAutosave,
  ]);

  const reconcileClassroomTimeAlarmRegistry = useCallback(async (currentProject: ClassroomProject) => {
    if (pendingAlarmReadRef.current || classroomTimeStagedTransactionIdsRef.current.size > 0) return;
    const registry = tryReadClassroomAlarmRegistry();
    if (!registry) {
      if (projectClassroomTimeAlarmDescriptors(currentProject).length) deferAlarmRead();
      return;
    }
    if (!classroomTimeAlarmReconciliationNeeded(currentProject, registry)) return;
    const nowMs = Date.now();
    const operationFence = beginClassroomTimeAsyncOperation();
    if (!operationFence || operationFence.project !== currentProject) return;
    let preparedReceipts: readonly ClassroomAlarmTransactionReceiptV1[] = [];
    let preparedProjectPublished = false;
    try {
      const prepared = await prepareClassroomAlarmPublication(currentProject, nowMs);
      if (prepared.availability === "unavailable") {
        trackPreparedClassroomAlarmReceipts(prepared.deferredReceipts);
        deferAlarmRead();
        return;
      }
      preparedReceipts = prepared.receipts;
      trackPreparedClassroomAlarmReceipts(prepared.receipts);
      if (!isCurrentClassroomTimeAsyncOperation(operationFence)) {
        if (!await rollbackPreparedClassroomAlarmReceipts(prepared.receipts)) {
          pausePublishedClassroomAlarmJobs(
            prepared.receipts.flatMap((receipt) => (
              receipt.stagedJobs.map(pendingClassroomAlarmJob)
            )),
          );
          setErrorMessage("A superseded classroom alarm recovery could not be rolled back durably.");
        }
        return;
      }
      if (prepared.project !== currentProject) {
        stageProjectMutationForAutosave(prepared.project);
        preparedProjectPublished = true;
        const sceneId = hydratedSceneIdRef.current;
        const scene = sceneId && prepared.project.activeSceneId === sceneId
          ? prepared.project.scenes[sceneId]
          : null;
        if (api && scene) {
          const display = materializeClassroomTimeSceneForDisplay(
            scene.elements as unknown as readonly ExcalidrawElement[],
            scene.files as unknown as BinaryFiles,
            prepared.project.projectCalendar,
            deviceClassroomCalendarRef.current,
            nowMs,
            createLocalId,
            editorThemeRef.current,
          );
          if (display.addedFiles.length) api.addFiles([...display.addedFiles]);
          for (const fileId of display.orphanedFileIds) delete api.getFiles()[fileId];
          api.updateScene({
            elements: display.elements,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
        window.requestAnimationFrame(() => flushAutosave(true));
      } else {
        // Reaffirm the already-published project/ref pair immediately before
        // making its exact recovered generation deliverable.
        projectRef.current = currentProject;
        preparedProjectPublished = true;
      }
      if (!await activatePublishedClassroomAlarmReceipts(prepared.receipts)) {
        setErrorMessage("A recovered classroom timer was paused because its alarm could not be activated durably.");
      } else if (prepared.pausedIdentities.length) {
        setErrorMessage("A classroom timer was paused because its prior alarm authority was no longer safe to resume.");
      }
      preparedReceipts = [];
    } catch (error) {
      if (preparedReceipts.length) {
        const rolledBack = await rollbackPreparedClassroomAlarmReceipts(preparedReceipts);
        if (!rolledBack || preparedProjectPublished) {
          pausePublishedClassroomAlarmJobs(preparedReceipts.flatMap((receipt) => (
            receipt.stagedJobs.map(pendingClassroomAlarmJob)
          )));
        }
      }
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [
    activatePublishedClassroomAlarmReceipts,
    api,
    beginClassroomTimeAsyncOperation,
    deferAlarmRead,
    flushAutosave,
    isCurrentClassroomTimeAsyncOperation,
    pausePublishedClassroomAlarmJobs,
    rollbackPreparedClassroomAlarmReceipts,
    stageProjectMutationForAutosave,
    trackPreparedClassroomAlarmReceipts,
  ]);

  useEffect(() => {
    if (project) void reconcileClassroomTimeAlarmRegistry(project);
  }, [project, reconcileClassroomTimeAlarmRegistry]);

  const deliverClassroomAlarmBatch = useCallback(async (
    jobs: readonly ClassroomAlarmJobV1[],
    publishNotice: boolean,
  ): Promise<"acknowledged" | "audio-blocked"> => {
    if (publishNotice) {
      setClassroomTimeAlarmNotice({
        jobs: [...jobs],
        jobIds: jobs.map((job) => job.id),
        message: classroomAlarmNoticeMessage(jobs),
        blocked: false,
        deliveryPending: true,
      });
    }
    const preferences = classroomTimePreferencesRef.current;
    try {
      const playback = await playClassroomAlarmTone(jobs[0]?.tone ?? "warm-chime", {
        masterVolume: preferences.masterVolume,
        muted: preferences.muted,
      });
      const acknowledged = playback.status === "played" || playback.status === "muted";
      return acknowledged ? "acknowledged" : "audio-blocked";
    } catch {
      return "audio-blocked";
    }
  }, []);

  const enableClassroomAlarmSound = useCallback(() => {
    void (async () => {
      try {
        const prepared = await prepareClassroomAlarmAudio();
        if (prepared.status !== "ready") {
          setErrorMessage("Your browser is still blocking alarm audio. Interact with the page, then try again.");
          return;
        }
        const result = await replayBlockedClassroomAlarmJobs(
          classroomTimeClaimantIdRef.current,
          Date.now(),
          (jobs) => deliverClassroomAlarmBatch(jobs, false),
        );
        if (result.deliveryResult === "acknowledged") {
          setClassroomTimeAlarmNotice((current) => current ? { ...current, blocked: false } : current);
        }
        if (result.persistenceStatus === "rolled-back" || result.persistenceStatus === "conflicted") {
          setErrorMessage("The alarm result could not be saved on this device.");
        }
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, [deliverClassroomAlarmBatch]);

  const dismissClassroomAlarmNotice = useCallback(() => {
    const notice = classroomTimeAlarmNoticeRef.current;
    if (!classroomTimeAlarmNoticeCanDismiss(notice)) return;
    void (async () => {
      try {
        if (notice.blocked) {
          const noticeIds = new Set(notice.jobIds);
          const blockedJobs = readClassroomAlarmRegistry().jobs.filter((job) => (
            noticeIds.has(job.id) && job.deliveryState === "blocked"
          ));
          if (blockedJobs.length) {
            const acknowledged = await acknowledgeBlockedClassroomAlarmJobs(
              blockedJobs,
              Date.now(),
            );
            if (acknowledged.status !== "persisted") {
              throw new Error("The dismissed alarm could not be acknowledged on this device.");
            }
          }
        }
        setClassroomTimeAlarmNotice((current) => current === notice ? null : current);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, []);

  const runClassroomTimeScheduler = useCallback(async (now: number) => {
    if (classroomTimeSchedulerRunningRef.current) return;
    classroomTimeSchedulerRunningRef.current = true;
    let stagedSchedulerReceipt: ClassroomAlarmTransactionReceiptV1 | null = null;
    if (classroomTimeOverlayNeedsTicksRef.current) setClassroomTimeNowMs(now);
    try {
      // A storage event can be followed by newer cancellations while reads
      // are blocked. Recheck the latest registry instead of replaying events.
      if (pendingAlarmReadRef.current && api && projectRef.current && !switchingSceneRef.current) {
        await verifyDeferredClassroomAlarms();
      }
      const alarmResult = await claimAndMarkDueClassroomAlarmJobs(
        classroomTimeClaimantIdRef.current,
        now,
        (jobs) => deliverClassroomAlarmBatch(jobs, true),
      );
      if (
        alarmResult.persistenceStatus === "rolled-back"
        || alarmResult.persistenceStatus === "conflicted"
      ) {
        setClassroomAlarmStorageWarning((current) => current ?? "visible");
      } else if (alarmResult.persistenceStatus === "persisted") {
        // Only a successful write ends the incident. A skipped claim or an
        // idle tick leaves the acknowledgement in place.
        setClassroomAlarmStorageWarning(null);
      }
      if (alarmResult.deliveryResult === "audio-blocked") {
        const deliveredIds = new Set(alarmResult.jobs.map((job) => job.id));
        const blockedJobs = readClassroomAlarmRegistry().jobs.filter((job) => (
          deliveredIds.has(job.id) && job.deliveryState === "blocked"
        ));
        setClassroomTimeAlarmNotice((current) => {
          if (!current || !current.jobIds.some((jobId) => deliveredIds.has(jobId))) return current;
          const currentIds = new Set(current.jobIds);
          const settledJobs = blockedJobs.filter((job) => currentIds.has(job.id));
          return {
            jobs: settledJobs.length ? settledJobs : current.jobs,
            jobIds: settledJobs.length ? settledJobs.map((job) => job.id) : current.jobIds,
            message: settledJobs.length ? classroomAlarmNoticeMessage(settledJobs) : current.message,
            blocked: true,
            deliveryPending: false,
          };
        });
      } else if (alarmResult.deliveryResult === "acknowledged") {
        const deliveredIds = new Set(alarmResult.jobs.map((job) => job.id));
        setClassroomTimeAlarmNotice((current) => (
          current?.jobIds.some((jobId) => deliveredIds.has(jobId))
            ? { ...current, blocked: false, deliveryPending: false }
            : current
        ));
      }

      const currentProject = projectRef.current;
      const schedulerIndex = classroomTimeSchedulerIndexRef.current;
      if (
        !currentProject
        || schedulerIndex.projectId !== currentProject.id
        || schedulerIndex.widgetCount === 0
      ) return;
      if (
        !api
        || switchingSceneRef.current
        || nativeImageExportOpenRef.current
        || classroomTimePointerActiveRef.current
        || classroomTimeGestureInProgress(api.getAppState())
      ) return;

      const activeSceneId = hydratedSceneIdRef.current;
      let nextProject = currentProject;
      let projectChanged = false;
      let activeUpdate: {
        elements: readonly ExcalidrawElement[];
        addedFiles: readonly BinaryFileData[];
        orphanedFileIds: readonly FileId[];
      } | null = null;
      const autoStartDescriptorsByIdentity = new Map<string, ClassroomTimeAlarmDescriptor>();
      const autoStartPredecessorsByIdentity = new Map<string, ClassroomTimeAlarmDescriptor>();

      const transitionSceneIds = [...schedulerIndex.scenes.values()]
        .filter((entry) => (
          entry.nextTransitionAtMs !== null
          && entry.nextTransitionAtMs <= now
        ))
        .map((entry) => entry.sceneId);
      for (const sceneId of transitionSceneIds) {
        const scene = currentProject.scenes[sceneId];
        if (!scene) continue;
        const isActive = scene.id === activeSceneId;
        const sourceElements = isActive
          ? api.getSceneElementsIncludingDeleted()
          : scene.elements as unknown as readonly ExcalidrawElement[];
        const previousAlarmDescriptors = activeClassroomTimeAlarmDescriptors(
          currentProject.id,
          sourceElements,
        );
        let runtimeChanged = false;
        const advancedElements = sourceElements.map((element) => {
          if (element.isDeleted) return element;
          const metadata = classroomTimeWidgetMetadata(element);
          if (!metadata) return element;
          if (previousAlarmDescriptors.some((descriptor) => (
            descriptor.ownerId === metadata.ownerId
            && supersededClassroomAlarmIdentityKeysRef.current.has(
              classroomAlarmIdentityKey(descriptor),
            )
          ))) return element;
          // Reads may recover partway through this tick. Wait for the next
          // verified snapshot before a Pomodoro can start a new alarm.
          if (pendingAlarmReadRef.current && previousAlarmDescriptors.some(
            (descriptor) => descriptor.ownerId === metadata.ownerId,
          )) return element;
          const advanced = advanceExpiredClassroomTimeWidget(metadata, now);
          if (advanced.metadata === metadata || serializedValuesEqual(advanced.metadata, metadata)) return element;
          runtimeChanged = true;
          return replaceClassroomTimeMetadata(element, advanced.metadata);
        });
        if (!runtimeChanged) continue;
        const sourceFiles = isActive ? api.getFiles() : scene.files as unknown as BinaryFiles;
        const renderContext = classroomTimeRenderContext(
          advancedElements,
          nextProject.projectCalendar,
          isActive
            ? deviceClassroomCalendarRef.current
            : EMPTY_DEVICE_CLASSROOM_CALENDAR,
          now,
          editorThemeRef.current,
        );
        const reconciled = reconcileClassroomTimeWidgets(advancedElements, {
          now,
          files: sourceFiles,
          createId: createLocalId,
          renderContext,
        });
        const nextAlarmDescriptors = activeClassroomTimeAlarmDescriptors(
          currentProject.id,
          reconciled.elements,
        );
        for (const descriptor of classroomTimeAlarmDescriptorsNeedingTrustedStart(
          previousAlarmDescriptors,
          nextAlarmDescriptors,
        )) {
          const key = classroomAlarmIdentityKey(descriptor);
          const existing = autoStartDescriptorsByIdentity.get(key);
          if (existing && !classroomAlarmJobMatchesDescriptor(
            classroomAlarmJobFromDescriptor(existing),
            descriptor,
          )) {
            throw new Error("A classroom alarm identity was advanced inconsistently across project scenes.");
          }
          autoStartDescriptorsByIdentity.set(key, descriptor);
          const predecessor = previousAlarmDescriptors.find((candidate) => (
            classroomAlarmIdentityKey(candidate) === key
          ));
          const existingPredecessor = autoStartPredecessorsByIdentity.get(key);
          if (predecessor && existingPredecessor && !classroomAlarmJobMatchesDescriptor(
            classroomAlarmJobFromDescriptor(existingPredecessor),
            predecessor,
          )) {
            throw new Error("A classroom alarm predecessor was advanced inconsistently across project scenes.");
          }
          if (predecessor) autoStartPredecessorsByIdentity.set(key, predecessor);
        }
        const files = mergeSceneFiles(
          sourceFiles,
          reconciled.addedFiles,
          reconciled.orphanedFileIds,
        );
        const pendingFiles = isActive
          ? persistentFilesForScene(scene, files, transientDarkPdfFileIdsRef.current)
          : files;
        const updatedProject = projectWithCurrentUndo(nextProject, {
          sceneId: scene.id,
          elements: reconciled.elements,
          appState: isActive ? api.getAppState() : scene.appState as unknown as AppState,
          files: pendingFiles,
          preserveDeleted: true,
        });
        if (!updatedProject) continue;
        nextProject = updatedProject;
        projectChanged = true;
        if (isActive) {
          activeUpdate = {
            elements: reconciled.elements,
            addedFiles: reconciled.addedFiles,
            orphanedFileIds: reconciled.orphanedFileIds,
          };
        }
      }

      if (projectChanged) {
        assertProjectFitsContentBudget(nextProject, pdfBytesRef.current);
        const autoStartDescriptors = [...autoStartDescriptorsByIdentity.values()];
        if (autoStartDescriptors.length) {
          const registryBeforeReservation = readClassroomAlarmRegistry();
          const blockedAutoStarts = autoStartDescriptors.filter((descriptor) => (
            registryBeforeReservation.jobs.some((job) => (
              classroomAlarmIdentityKey(job) === classroomAlarmIdentityKey(descriptor)
              && (job.deliveryState === "blocked" || job.deliveryState === "delivering")
            ))
          ));
          const blockedAutoStartKeys = new Set(
            blockedAutoStarts.map(classroomAlarmIdentityKey),
          );
          const reservableAutoStarts = autoStartDescriptors.filter((descriptor) => (
            !blockedAutoStartKeys.has(classroomAlarmIdentityKey(descriptor))
          ));
          const requestedJobs = reservableAutoStarts.map(classroomAlarmJobFromDescriptor);
          const previousJobs = requestedJobs.flatMap((job) => {
            const predecessor = autoStartPredecessorsByIdentity.get(
              classroomAlarmIdentityKey(job),
            );
            return predecessor ? [classroomAlarmJobFromDescriptor(predecessor)] : [];
          });
          let reservationFailure: unknown = null;
          if (requestedJobs.length) {
            const expectedFence: ClassroomTimeSchedulerPublicationFence = {
              project: currentProject,
              activeSceneId,
              hydrationGeneration: sceneHydrationGenerationRef.current,
              operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
              elementFingerprint: activeSceneId
                ? classroomTimeElementFingerprint(api.getSceneElementsIncludingDeleted())
                : null,
              fileFingerprint: activeSceneId
                ? classroomTimeFileFingerprint(api.getFiles())
                : null,
            };
            try {
              const reservation = await stageSchedulerClassroomAlarmJobs(
                requestedJobs,
                now,
                undefined,
                previousJobs,
              );
              if (reservation.status === "persisted" && reservation.receipt) {
                stagedSchedulerReceipt = reservation.receipt;
                trackPreparedClassroomAlarmReceipts([stagedSchedulerReceipt]);
              }
              else reservationFailure = new Error(`alarm storage returned ${reservation.status}`);
            } catch (error) {
              reservationFailure = error;
            }
            const currentActiveSceneId = hydratedSceneIdRef.current;
            const publicationIsCurrent = classroomTimeSchedulerPublicationFenceMatches(
              expectedFence,
              {
                project: projectRef.current,
                activeSceneId: currentActiveSceneId,
                hydrationGeneration: sceneHydrationGenerationRef.current,
                operationGeneration: classroomTimeAsyncOperationGenerationRef.current,
                elementFingerprint: currentActiveSceneId
                  ? classroomTimeElementFingerprint(api.getSceneElementsIncludingDeleted())
                  : null,
                fileFingerprint: currentActiveSceneId
                  ? classroomTimeFileFingerprint(api.getFiles())
                  : null,
              },
              switchingSceneRef.current
                || nativeImageExportOpenRef.current
                || classroomTimePointerActiveRef.current
                || classroomTimeGestureInProgress(api.getAppState()),
            );
            if (!publicationIsCurrent) {
              if (
                stagedSchedulerReceipt
                && !await rollbackPreparedClassroomAlarmReceipts([stagedSchedulerReceipt])
              ) {
                pausePublishedClassroomAlarmJobs(
                  stagedSchedulerReceipt.stagedJobs.map(pendingClassroomAlarmJob),
                );
                setErrorMessage("A superseded Pomodoro alarm could not be rolled back durably. Reload this board before relying on that timer.");
              }
              return;
            }
          }
          let phasePaused = false;
          if (reservableAutoStarts.length && !stagedSchedulerReceipt) {
            nextProject = finalizeClassroomTimeSchedulerAlarmReservation(
              nextProject,
              reservableAutoStarts,
              null,
              now,
            ).project;
            phasePaused = true;
            const detail = reservationFailure instanceof Error
              ? ` ${reservationFailure.message}`
              : "";
            setErrorMessage(`The next Pomodoro phase was paused because its alarm could not be reserved durably.${detail}`);
          }
          if (blockedAutoStarts.length) {
            const blocked = finalizeClassroomTimeSchedulerAlarmReservation(
              nextProject,
              blockedAutoStarts,
              registryBeforeReservation,
              now,
            );
            nextProject = blocked.project;
            phasePaused = true;
          }
          if (phasePaused) {
            assertProjectFitsContentBudget(nextProject, pdfBytesRef.current);
            if (activeUpdate && activeSceneId) {
              const activeScene = nextProject.scenes[activeSceneId];
              if (activeScene) {
                const materialized = materializeClassroomTimeSceneForDisplay(
                  activeScene.elements as unknown as readonly ExcalidrawElement[],
                  activeScene.files as unknown as BinaryFiles,
                  nextProject.projectCalendar,
                  deviceClassroomCalendarRef.current,
                  now,
                  createLocalId,
                  editorThemeRef.current,
                );
                const liveFiles = api.getFiles();
                activeUpdate = {
                  elements: materialized.elements,
                  addedFiles: Object.values(materialized.files).filter((file) => (
                    !serializedValuesEqual(liveFiles[file.id], file)
                  )),
                  orphanedFileIds: [...new Set([
                    ...activeUpdate.orphanedFileIds,
                    ...materialized.orphanedFileIds,
                  ])],
                };
              }
            }
          }
        }
        if (activeUpdate) {
          if (activeUpdate.addedFiles.length) api.addFiles([...activeUpdate.addedFiles]);
          for (const fileId of activeUpdate.orphanedFileIds) delete api.getFiles()[fileId];
          classroomTimeTickFenceRef.current.push({
            sceneId: activeSceneId ?? currentProject.activeSceneId,
            elementFingerprint: classroomTimeElementFingerprint(activeUpdate.elements),
            fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
          });
          if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
          api.updateScene({
            elements: activeUpdate.elements,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        }
        stageProjectMutationForAutosave(nextProject);
        window.requestAnimationFrame(() => flushAutosave(true));
        if (
          stagedSchedulerReceipt
          && !await activatePublishedClassroomAlarmReceipts([stagedSchedulerReceipt])
        ) {
          setErrorMessage("The next Pomodoro phase was paused because its staged alarm could not be activated durably.");
        }
        stagedSchedulerReceipt = null;
        return;
      }

      // Keep the confirmation snapshot stable while the teacher reads it or
      // recovery storage is busy. Only cosmetic clock/countdown drawing is
      // suspended: alarm delivery and real timer/Pomodoro state transitions
      // above still run, and those genuine changes invalidate confirmation.
      if (boardClearDialogOpenRef.current || !activeSceneId || !schedulerIndex.scenes.has(activeSceneId)) return;
      const liveElements = api.getSceneElementsIncludingDeleted();
      const renderContext = classroomTimeRenderContext(
        liveElements,
        currentProject.projectCalendar,
        deviceClassroomCalendarRef.current,
        now,
        editorThemeRef.current,
      );
      const ticked = tickClassroomTimeWidgets(liveElements, now, renderContext);
      if (ticked === liveElements) return;
      const files = api.getFiles();
      // A clock may redraw while a control waits for audio or the alarm lock.
      // Advance its expected content only from an intact pre-tick scene to this
      // exact renderer output. A real edit or a newer operation still wins.
      const pendingControl = pendingClassroomTimeControlRef.current;
      if (pendingControl && isCurrentClassroomTimeAsyncOperation(pendingControl, true)) {
        pendingControl.elementContentFingerprint = classroomTimeOperationSceneSignature(
          currentProject.scenes[activeSceneId],
          ticked,
          files,
          transientDarkPdfFileIdsRef.current,
        ).elementContentFingerprint;
      }
      classroomTimeTickFenceRef.current.push({
        sceneId: activeSceneId,
        elementFingerprint: classroomTimeElementFingerprint(ticked),
        fileFingerprint: classroomTimeFileFingerprint(files),
        expectedDisplayContentFingerprint: classroomTimeDisplayTickContentFingerprint(ticked),
      });
      if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
      api.updateScene({ elements: ticked, captureUpdate: CaptureUpdateAction.NEVER });
    } catch (error) {
      if (
        stagedSchedulerReceipt
        && classroomTimeStagedTransactionIdsRef.current.has(
          stagedSchedulerReceipt.transactionId,
        )
      ) {
        if (!await rollbackPreparedClassroomAlarmReceipts([stagedSchedulerReceipt])) {
          pausePublishedClassroomAlarmJobs(
            stagedSchedulerReceipt.stagedJobs.map(pendingClassroomAlarmJob),
          );
        }
      }
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      classroomTimeSchedulerRunningRef.current = false;
    }
  }, [
    activatePublishedClassroomAlarmReceipts,
    api,
    deliverClassroomAlarmBatch,
    flushAutosave,
    isCurrentClassroomTimeAsyncOperation,
    pausePublishedClassroomAlarmJobs,
    rollbackPreparedClassroomAlarmReceipts,
    stageProjectMutationForAutosave,
    trackPreparedClassroomAlarmReceipts,
    verifyDeferredClassroomAlarms,
  ]);

  useEffect(() => {
    let timeoutId: number | null = null;
    let cancelled = false;
    const schedule = () => {
      if (cancelled) return;
      const delay = Math.max(20, 1_000 - Date.now() % 1_000);
      timeoutId = window.setTimeout(() => {
        void runClassroomTimeScheduler(Date.now()).finally(schedule);
      }, delay);
    };
    const catchUp = () => {
      if (document.visibilityState !== "hidden") void runClassroomTimeScheduler(Date.now());
    };
    schedule();
    document.addEventListener("visibilitychange", catchUp);
    window.addEventListener("focus", catchUp);
    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", catchUp);
      window.removeEventListener("focus", catchUp);
    };
  }, [runClassroomTimeScheduler]);

  useEffect(() => {
    const releasePointer = () => { classroomTimePointerActiveRef.current = false; };
    window.addEventListener("pointerup", releasePointer, true);
    window.addEventListener("pointercancel", releasePointer, true);
    return () => {
      window.removeEventListener("pointerup", releasePointer, true);
      window.removeEventListener("pointercancel", releasePointer, true);
      if (classroomTimeClipboardRestoreTimerRef.current !== null) {
        window.clearTimeout(classroomTimeClipboardRestoreTimerRef.current);
      }
      classroomTimeTickFenceRef.current = [];
      classroomTimeAlarmAuthorityFenceRef.current = [];
    };
  }, []);

  const openGeoGon = useCallback(() => {
    focusAfterMathToolsRef.current = null;
    setMathToolEdit(null);
    setIsMathToolsOpen(false);
    setIsGeoGonOpen(true);
  }, []);

  const closeGeoGon = useCallback(() => {
    focusAfterMathToolsRef.current = "trigger";
    setIsGeoGonOpen(false);
  }, []);

  const prepareLasso = useCallback(() => {
    if (api) preparedLassoSelectionRef.current = lassoSelectionSnapshot(api.getAppState());
  }, [api]);

  const startLasso = useCallback(async () => {
    if (!api) return;
    const initialSelection = preparedLassoSelectionRef.current || lassoSelectionSnapshot(api.getAppState());
    preparedLassoSelectionRef.current = null;
    try {
      const { createLassoGeometrySnapshot } = await import("./lib/lasso/stable-element-adapter");
      setLassoGeometryFactory(() => createLassoGeometrySnapshot);
      setLassoInitialSelection(initialSelection);
      setMathInteraction(null);
      setIsMathToolsOpen(false);
      setMathToolEdit(null);
      focusAfterMathToolsRef.current = null;
      lassoActiveRef.current = true;
      setIsLassoActive(true);
      api.setActiveTool({ type: "custom", customType: CLASSROOM_LASSO_TOOL });
    } catch (error) {
      console.error("Lasso selection could not be started.", error);
      api.setToast({ message: "Lasso selection could not be started." });
    }
  }, [api]);

  const finishLasso = useCallback(() => {
    lassoActiveRef.current = false;
    setIsLassoActive(false);
  }, []);

  const startBucketFill = useCallback(() => {
    if (!api) return;
    lassoActiveRef.current = false;
    setIsLassoActive(false);
    setMathInteraction(null);
    setIsMathToolsOpen(false);
    setMathToolEdit(null);
    bucketFillActiveRef.current = true;
    setIsBucketFillActive(true);
    // Bucket fill is a repeatable mode. Lock the custom tool so Excalidraw's
    // shared pointer lifecycle (including pinch gestures) does not reset it to
    // selection after every pointer-up.
    api.setActiveTool({ type: "custom", customType: CLASSROOM_BUCKET_FILL_TOOL, locked: true });
    // The upstream planar-region implementation is intentionally code-split.
    void import("./lib/bucket-fill/apply");
  }, [api]);

  const finishBucketFill = useCallback(() => {
    bucketFillActiveRef.current = false;
    setIsBucketFillActive(false);
  }, []);

  const fillBucketRegion = useCallback(async (point: { x: number; y: number }) => {
    if (!api || !projectRef.current || switchingSceneRef.current) return;
    const operation = {
      projectId: projectRef.current.id,
      sceneId: projectRef.current.activeSceneId,
      hydrationGeneration: sceneHydrationGenerationRef.current,
    };
    try {
      const { applyBucketFill } = await import("./lib/bucket-fill/apply");
      const currentProject = projectRef.current;
      if (
        !bucketFillActiveRef.current
        || !currentProject
        || !sceneOperationIsCurrent(operation, {
          projectId: currentProject.id,
          sceneId: currentProject.activeSceneId,
          hydrationGeneration: sceneHydrationGenerationRef.current,
          cancelled: switchingSceneRef.current,
        })
      ) return;
      const result = applyBucketFill(api, point);
      if (result.status !== "failed") return;
      if (result.reason === "too_complex") {
        api.setToast({ message: "This region is too complex to fill." });
      } else if (result.reason !== "no_owner") {
        api.setToast({ message: "No closed region was found here." });
      }
    } catch (error) {
      console.error("Bucket fill could not be applied.", error);
      api.setToast({ message: "Bucket fill could not be applied." });
    }
  }, [api]);

  const startMathInteraction = useCallback((kind: MathInteractionKind) => {
    const sourceElementIds = kind === "transformation" && api
      ? api.getSceneElements().filter((element) => api.getAppState().selectedElementIds[element.id] && ["diamond", "ellipse", "image", "rectangle"].includes(element.type)).map((element) => element.id)
      : [];
    focusAfterMathToolsRef.current = null;
    setIsMathToolsOpen(false);
    if (kind === "transformation" && !sourceElementIds.length) {
      setErrorMessage("Select at least one rectangle, diamond, ellipse, or image before opening the transformation tool.");
      return;
    }
    setMathInteraction({
      kind,
      points: [],
      sourceElementIds,
      compassOptions: { fullCircle: true, arcExtentDegrees: 180, direction: "clockwise", centerMark: true },
      angleOptions: { reflex: false, precision: 1 },
      transformationOptions: { transformationType: "translate", translateX: 100, translateY: 0, angleDegrees: 90, scaleFactor: 2, mirrorLineAngleDegrees: 45 },
    });
    api?.setActiveTool({ type: "selection" });
  }, [api]);

  const captureMathInteractionPoint = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!mathInteraction || !api || event.button !== 0) return;
    if (!(event.target instanceof HTMLCanvasElement && event.target.matches(".excalidraw__canvas.interactive"))) return;
    if (mathInteraction.kind === "transformation") return;
    const requiredPoints = mathInteraction.kind === "compass" ? 2 : 3;
    if (mathInteraction.points.length >= requiredPoints) return;
    event.preventDefault();
    event.stopPropagation();
    const bounds = editorHostRef.current?.getBoundingClientRect();
    if (!bounds) return;
    const scene = viewportCoordsToSceneCoords({ clientX: event.clientX, clientY: event.clientY }, api.getAppState());
    const point: CapturedMathPoint = {
      scene,
      viewport: { x: event.clientX - bounds.left, y: event.clientY - bounds.top },
    };
    setMathInteraction((current) => current ? { ...current, points: [...current.points, point] } : current);
  }, [api, mathInteraction]);

  const insertMathTool = useCallback(async (requestedTool: GeneratedMathToolInsertion, commit?: MathToolCommit) => {
    if (!api || pendingMathRenderRef.current) return;
    const operation = beginSceneOperation();
    if (!operation) return;
    let generatedTool = requestedTool;
    try {
      if (!("pieces" in generatedTool) && generatedTool.metadata.kind === "unit-circle") {
        pendingMathRenderRef.current = operation;
        sceneOperationBusyRef.current.add(operation);
        setBusyMessage(UNIT_CIRCLE_BUSY_MESSAGE);
        const rendered = await createUnitCircleMathJaxAsset(
          generatedTool.metadata.labelMode,
          generatedTool.metadata.showCoordinates,
        );
        if (!isCurrentSceneOperation(operation)) return;
        generatedTool = { ...generatedTool, asset: rendered.asset };
      }
      if (!isCurrentSceneOperation(operation)) return;
      if (commit?.update) {
        const target = api.getSceneElements().find((element) => element.id === mathToolEdit?.targetId);
        const previous = sanitizeClassroomMathToolMetadata(target?.customData?.classroomMathTool);
        if (!mathToolEdit || !target || target.type !== "image" || target.locked || target.crop
          || target.fileId !== mathToolEdit.fileId || "pieces" in generatedTool || !previous
          || previous.kind !== mathToolEdit.initialConfiguration.kind || previous.kind !== generatedTool.metadata.kind) {
          throw new Error("The selected math tool has changed. Close Math tools and select it again.");
        }
        const fileId = createLocalId() as FileId;
        const file: BinaryFileData = {
          id: fileId,
          mimeType: "image/svg+xml",
          dataURL: generatedTool.asset.dataUrl as DataURL,
          created: Date.now(),
        };
        const updated = newElementWith(target, {
          ...resizedMathToolBounds(target, previous, generatedTool.asset),
          fileId,
          status: "saved",
          customData: {
            ...(target.customData || {}),
            classroomMathTool: generatedTool.metadata,
          },
        });
        const elements = api.getSceneElementsIncludingDeleted().map((element) => element.id === target.id ? updated : element);
        addCheckedImageFiles([file], elements);
        api.updateScene({
          elements,
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        focusAfterMathToolsRef.current = "editor";
        setMathToolEdit(null);
        setIsMathToolsOpen(false);
        api.setToast({ message: "Math tool updated." });
        return;
      }
      const appState = api.getAppState();
      const position = commit?.position;
      const scale = position && !("pieces" in generatedTool) && generatedTool.metadata.calibration === "logical-units"
        ? Math.min(1, position.width / appState.zoom.value / generatedTool.asset.width) : 1;
      const pieces = "pieces" in generatedTool
        ? generatedTool.pieces
        : [{ asset: generatedTool.asset, metadata: generatedTool.metadata, offsetX: 0, offsetY: 0 }];
      if (!pieces.length || pieces.length > 100) throw new Error("Math tool insertion has an invalid piece count.");
      if (!isCurrentSceneOperation(operation)) return;
      const center = viewportCoordsToSceneCoords(
        position ?? {
          clientX: appState.offsetLeft + appState.width / 2,
          clientY: appState.offsetTop + appState.height / 2,
        },
        appState,
      );
      const minX = Math.min(...pieces.map((piece) => piece.offsetX));
      const minY = Math.min(...pieces.map((piece) => piece.offsetY));
      const maxX = Math.max(...pieces.map((piece) => piece.offsetX + piece.asset.width));
      const maxY = Math.max(...pieces.map((piece) => piece.offsetY + piece.asset.height));
      const scenePosition = "pieces" in generatedTool ? undefined : generatedTool.scenePosition;
      const originX = scenePosition ? scenePosition.x : center.x - (minX + maxX) * scale / 2;
      const originY = scenePosition ? scenePosition.y : center.y - (minY + maxY) * scale / 2;
      const fileIdByDataUrl = new Map<string, FileId>();
      const files: BinaryFileData[] = [];
      const insertedElements = pieces.map((piece) => {
        let fileId = fileIdByDataUrl.get(piece.asset.dataUrl);
        if (!fileId) {
          fileId = createLocalId() as FileId;
          fileIdByDataUrl.set(piece.asset.dataUrl, fileId);
          files.push({
            id: fileId,
            mimeType: "image/svg+xml",
            dataURL: piece.asset.dataUrl as DataURL,
            created: Date.now(),
          });
        }
        const [element] = convertToExcalidrawElements(
          [{
            id: createLocalId(),
            type: "image",
            x: originX + piece.offsetX,
            y: originY + piece.offsetY,
            width: piece.asset.width * scale,
            height: piece.asset.height * scale,
            fileId,
            status: "saved",
            strokeColor: "transparent",
            backgroundColor: "transparent",
            customData: {
              classroomMathTool: {
                ...piece.metadata,
              },
            },
          }],
          { regenerateIds: false },
        );
        return element;
      });
      const elements = [...api.getSceneElementsIncludingDeleted(), ...insertedElements];
      addCheckedImageFiles(files, elements);
      api.setActiveTool({ type: "selection" });
      api.updateScene({
        elements,
        appState: replacementSelection(insertedElements.map((element) => element.id)),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      focusAfterMathToolsRef.current = "editor";
      setMathToolEdit(null);
      setIsMathToolsOpen(false);
      api.setToast({ message: generatedTool.toastMessage });
    } catch (error) {
      if (isCurrentSceneOperation(operation) && !isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (pendingMathRenderRef.current === operation) finishMathRender(operation);
      else finishSceneOperation(operation);
    }
  }, [addCheckedImageFiles, api, beginSceneOperation, finishMathRender, finishSceneOperation, isCurrentSceneOperation, mathToolEdit]);

  const randomizeSelectedProbabilityPieces = useCallback(async () => {
    if (!api || probabilityRandomizingRef.current) return;
    const operation = beginSceneOperation();
    if (!operation) return;
    probabilityOperationRef.current = operation;
    probabilityRandomizingRef.current = true;
    try {
      const appState = api.getAppState();
      const selectedElementIds = appState.selectedElementIds;
      const selectedPieces = api.getSceneElements().flatMap((element) => {
        if (element.type !== "image" || element.isDeleted || !selectedElementIds[element.id]) return [];
        const metadata = sanitizeClassroomMathToolMetadata(
          (element.customData as { classroomMathTool?: unknown } | undefined)?.classroomMathTool,
        );
        if (metadata?.kind !== "probability-piece" || (metadata.componentType !== "die" && metadata.componentType !== "coin" && metadata.componentType !== "spinner")) return [];
        const randomized = randomizeProbabilityPiece(metadata);
        const fileId = createLocalId() as FileId;
        return [{
          angle: element.angle,
          componentType: metadata.componentType,
          currentValue: metadata.faceOrValue,
          dataURL: randomized.asset.dataUrl as DataURL,
          fileId,
          height: element.height,
          id: element.id,
          metadata: randomized.metadata,
          originalAngle: element.angle,
          scaleX: element.scale[0],
          scaleY: element.scale[1],
          value: randomized.metadata.faceOrValue,
          width: element.width,
          x: element.x,
          y: element.y,
        }];
      });
      if (!selectedPieces.length) throw new Error("Select at least one die, coin, or spinner to randomize.");

      const spinners = selectedPieces.filter((piece) => piece.componentType === "spinner");
      const reducedMotion = prefersReducedMotion();
      if (spinners.length && !reducedMotion) {
        const hostBounds = editorHostRef.current?.getBoundingClientRect();
        if (!hostBounds) throw new Error("The spinner animation surface is unavailable.");
        const sceneState = api.getAppState();
        const sceneZoom = sceneState.zoom.value;
        setSpinnerPointerAnimations(spinners.map((spinner) => {
          const startPointerAngle = spinnerPointerAngle(spinner.currentValue);
          const targetPointerAngle = spinnerPointerAngle(spinner.value);
          return {
            angle: spinner.angle,
            endPointerAngle: spinnerPointerAnimationEndAngle(startPointerAngle, targetPointerAngle),
            height: spinner.height * sceneZoom,
            id: spinner.id,
            left: (spinner.x + sceneState.scrollX) * sceneZoom + sceneState.offsetLeft - hostBounds.left,
            scaleX: spinner.scaleX,
            scaleY: spinner.scaleY,
            startPointerAngle,
            top: (spinner.y + sceneState.scrollY) * sceneZoom + sceneState.offsetTop - hostBounds.top,
            width: spinner.width * sceneZoom,
          };
        }));
        setIsProbabilitySpinning(true);
        const completed = await waitForAbortableDelay(SPINNER_ANIMATION_DURATION_MS, operation.signal);
        if (!completed || !isCurrentSceneOperation(operation)) return;
      }

      if (!isCurrentSceneOperation(operation)) return;

      const files: BinaryFileData[] = selectedPieces.map((piece) => ({
        id: piece.fileId,
        mimeType: "image/svg+xml",
        dataURL: piece.dataURL,
        created: Date.now(),
      }));
      const pieceById = new Map(selectedPieces.map((piece) => [piece.id, piece]));
      const elements = api.getSceneElementsIncludingDeleted().map((element) => {
        const piece = pieceById.get(element.id);
        if (!piece || element.type !== "image") return element;
        return newElementWith(element, {
          angle: piece.originalAngle,
          fileId: piece.fileId,
          status: "saved",
          customData: {
            ...(element.customData || {}),
            classroomMathTool: piece.metadata,
          },
        });
      });
      addCheckedImageFiles(files, elements);
      api.updateScene({
        elements,
        appState: { selectedElementIds: api.getAppState().selectedElementIds },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      const dice = selectedPieces.filter((piece) => piece.componentType === "die");
      const coins = selectedPieces.filter((piece) => piece.componentType === "coin");
      const spinnerResults = selectedPieces.filter((piece) => piece.componentType === "spinner");
      const resultText = selectedPieces.map((piece) => piece.componentType === "coin" ? piece.value[0] : piece.value).join(", ");
      const countParts = [
        dice.length ? `${dice.length} ${dice.length === 1 ? "die" : "dice"}` : "",
        coins.length ? `${coins.length} ${coins.length === 1 ? "coin" : "coins"}` : "",
        spinnerResults.length ? `${spinnerResults.length} ${spinnerResults.length === 1 ? "spinner" : "spinners"}` : "",
      ].filter(Boolean);
      const actionText = countParts.length > 1
        ? `Randomized ${countParts.join(" and ")}`
        : dice.length
          ? `Rolled ${countParts[0]}`
          : coins.length
            ? `Flipped ${countParts[0]}`
            : `Spun ${countParts[0]}`;
      api.setToast({ message: `${actionText}: ${resultText}.` });
    } catch (error) {
      if (isCurrentSceneOperation(operation) && !isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (probabilityOperationRef.current === operation) {
        probabilityOperationRef.current = null;
        probabilityRandomizingRef.current = false;
        setIsProbabilitySpinning(false);
        setSpinnerPointerAnimations([]);
      }
      finishSceneOperation(operation);
    }
  }, [addCheckedImageFiles, api, beginSceneOperation, finishSceneOperation, isCurrentSceneOperation]);

  const commitMathInteraction = useCallback(() => {
    if (!mathInteraction || !api) return;
    try {
      if (mathInteraction.kind === "transformation") {
        const sourceElements = api.getSceneElements().filter((element) => mathInteraction.sourceElementIds.includes(element.id));
        if (!sourceElements.length) throw new Error("The selected source objects are no longer available.");
        const [minX, minY, maxX, maxY] = getCommonBounds(sourceElements);
        const centre = { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
        const transformed = sourceElements.map((element, index) => {
          const geometry = transformElementGeometry(element, centre, mathInteraction.transformationOptions);
          const updated = newElementWith(element, {
            x: geometry.x,
            y: geometry.y,
            width: geometry.width,
            height: geometry.height,
            angle: geometry.angle as ExcalidrawElement["angle"],
            customData: {
              ...(element.customData || {}),
              classroomMathTool: transformationMetadata(element.id, geometry.width, geometry.height, centre, mathInteraction.transformationOptions),
            },
          });
          return {
            ...updated,
            id: createLocalId(),
            groupIds: [],
            boundElements: null,
            version: 1,
            versionNonce: Date.now() + index,
            updated: Date.now(),
          } as ExcalidrawElement;
        });
        api.updateScene({
          elements: [...api.getSceneElementsIncludingDeleted(), ...transformed],
          appState: replacementSelection(transformed.map((element) => element.id)),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        api.setToast({ message: `${transformed.length} transformed cop${transformed.length === 1 ? "y" : "ies"} added.` });
        setMathInteraction(null);
        return;
      }
      const scenePoints = mathInteraction.points.map((point) => point.scene);
      if (mathInteraction.kind === "compass" && mathInteraction.compassOptions.fullCircle) {
        const generated = createCompassConstruction(scenePoints[0], scenePoints[1], mathInteraction.compassOptions);
        if (generated.metadata.kind !== "compass") throw new Error("Compass construction metadata is invalid.");
        const radius = generated.metadata.radiusSceneUnits;
        const groupId = createLocalId();
        const metadata = { ...generated.metadata, naturalWidth: radius * 2, naturalHeight: radius * 2 };
        const nativeShapes = [
          {
            id: createLocalId(), type: "ellipse" as const,
            x: generated.metadata.centerX - radius, y: generated.metadata.centerY - radius,
            width: radius * 2, height: radius * 2,
            strokeColor: generated.metadata.strokeColor, backgroundColor: "transparent",
            strokeWidth: 2 as const, roughness: 0 as const,
            groupIds: generated.metadata.centerMark ? [groupId] : [],
            customData: { classroomMathTool: metadata, classroomMathToolPart: "construction" },
          },
          ...(generated.metadata.centerMark ? [{
            id: createLocalId(), type: "ellipse" as const,
            x: generated.metadata.centerX - 4, y: generated.metadata.centerY - 4,
            width: 8, height: 8,
            strokeColor: generated.metadata.strokeColor, backgroundColor: generated.metadata.strokeColor,
            strokeWidth: 1 as const, roughness: 0 as const,
            groupIds: [groupId],
            customData: { classroomMathTool: metadata, classroomMathToolPart: "center-mark" },
          }] : []),
        ];
        const elements = convertToExcalidrawElements(nativeShapes, { regenerateIds: false });
        api.setActiveTool({ type: "selection" });
        api.updateScene({
          elements: [...api.getSceneElementsIncludingDeleted(), ...elements],
          appState: replacementSelection(elements.map((element) => element.id), generated.metadata.centerMark ? groupId : undefined),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        api.setToast({ message: "Editable compass circle added." });
        setMathInteraction(null);
        return;
      }
      const generated = mathInteraction.kind === "compass"
        ? createCompassConstruction(scenePoints[0], scenePoints[1], mathInteraction.compassOptions)
        : createAngleMeasurement(scenePoints[0], scenePoints[1], scenePoints[2], mathInteraction.angleOptions);
      insertMathTool(generated);
      setMathInteraction(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [api, insertMathTool, mathInteraction]);

  const insertEquation = useCallback((rendered: RenderedLatex) => {
    if (!api) return;
    try {
      const fileId = createLocalId() as FileId;
      const file: BinaryFileData = {
        id: fileId,
        mimeType: "image/svg+xml",
        dataURL: rendered.dataUrl as DataURL,
        created: Date.now(),
      };
      const elements = api.getSceneElementsIncludingDeleted();
      const target = equationEditor?.targetId
        ? elements.find((element) => !element.isDeleted && element.id === equationEditor.targetId)
        : undefined;
      const customData = {
        ...(target?.customData || {}),
        classroomLatex: {
          source: rendered.source,
          renderer: "mathjax",
          rendererVersion: "4.1.3",
        },
      };

      let equation: ExcalidrawElement;
      if (target?.type === "image") {
        const height = Math.max(24, target.height);
        const width = height * (rendered.width / rendered.height);
        equation = newElementWith(target, {
          x: target.x + (target.width - width) / 2,
          y: target.y + (target.height - height) / 2,
          width,
          height,
          fileId,
          status: "saved",
          customData,
        });
      } else {
        const appState = api.getAppState();
        const center = viewportCoordsToSceneCoords(
          {
            clientX: appState.offsetLeft + appState.width / 2,
            clientY: appState.offsetTop + appState.height / 2,
          },
          appState,
        );
        const equationId = createLocalId();
        [equation] = convertToExcalidrawElements(
          [{
            id: equationId,
            type: "image",
            x: center.x - rendered.width / 2,
            y: center.y - rendered.height / 2,
            width: rendered.width,
            height: rendered.height,
            fileId,
            status: "saved",
            strokeColor: "transparent",
            backgroundColor: "transparent",
            customData,
          }],
          { regenerateIds: false },
        );
      }

      const nextElements = target
        ? elements.map((element) => element.id === target.id ? equation : element)
        : [...elements, equation];
      addCheckedImageFiles([file], nextElements);
      api.updateScene({
        elements: nextElements,
        // An in-place edit keeps the existing selection, including any
        // selected group. Only a new equation replaces that selection.
        appState: target ? undefined : replacementSelection([equation.id]),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      api.setToast({ message: target ? "Equation updated." : "Equation added to the board." });
      setEquationEditor(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [addCheckedImageFiles, api, equationEditor]);

  const openMermaidEditor = useCallback(() => {
    const lesson = projectRef.current;
    if (!api || !lesson) return;
    const selectedIds = api.getAppState().selectedElementIds;
    const selectedDiagram = sceneInputBlockedRef.current ? undefined : api.getSceneElements().find(
      (element) => selectedIds[element.id] && mermaidDataForElement(element),
    );
    const data = mermaidDataForElement(selectedDiagram);
    setMermaidEditor({
      projectId: lesson.id,
      sceneId: lesson.activeSceneId,
      targetDiagramId: data?.diagramId || null,
      initialSource: data?.source || "",
    });
    setEquationEditor(null);
  }, [api]);

  const insertMermaid = useCallback((rendered: RenderedMermaid) => {
    // The keyboard can open the dialog while the new editor is restoring
    // its library. Never submit into the temporary scene or a different page.
    if (!api || !mermaidEditor || !rendered.elements.length
      || sceneInputBlockedRef.current || switchingSceneRef.current || api.getAppState().isLoading
      || projectRef.current?.id !== mermaidEditor.projectId
      || projectRef.current.activeSceneId !== mermaidEditor.sceneId
      || hydratedSceneIdRef.current !== mermaidEditor.sceneId) return;
    try {
      const existing = api.getSceneElementsIncludingDeleted();
      const targetDiagramId = mermaidEditor.targetDiagramId;
      const targetElements = targetDiagramId
        ? existing.filter((element) => !element.isDeleted && mermaidDataForElement(element)?.diagramId === targetDiagramId)
        : [];
      const diagramId = targetDiagramId || createLocalId();
      const [sourceMinX, sourceMinY, sourceMaxX, sourceMaxY] = getCommonBounds(rendered.elements);

      let centerX: number;
      let centerY: number;
      if (targetElements.length) {
        const [minX, minY, maxX, maxY] = getCommonBounds(targetElements);
        centerX = (minX + maxX) / 2;
        centerY = (minY + maxY) / 2;
      } else {
        const appState = api.getAppState();
        const center = viewportCoordsToSceneCoords(
          {
            clientX: appState.offsetLeft + appState.width / 2,
            clientY: appState.offsetTop + appState.height / 2,
          },
          appState,
        );
        centerX = center.x;
        centerY = center.y;
      }
      const offsetX = centerX - (sourceMinX + sourceMaxX) / 2;
      const offsetY = centerY - (sourceMinY + sourceMaxY) / 2;
      const diagramElements = rendered.elements.map((element) => newElementWith(element, {
        x: element.x + offsetX,
        y: element.y + offsetY,
        groupIds: element.groupIds.includes(diagramId)
          ? element.groupIds
          : [...element.groupIds, diagramId],
        customData: {
          ...(element.customData || {}),
          classroomMermaid: {
            diagramId,
            source: rendered.source,
            renderer: "mermaid-to-excalidraw",
            rendererVersion: "2.2.2",
          },
        },
      }));
      const replacedIds = new Set(targetElements.map((element) => element.id));
      const nextElements = [
        ...existing.filter((element) => !replacedIds.has(element.id)),
        ...diagramElements,
      ];
      api.updateScene({
        elements: nextElements,
        appState: replacementSelection(diagramElements.map((element) => element.id), diagramId),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      api.scrollToContent(diagramElements, {
        fitToViewport: true,
        viewportZoomFactor: 0.65,
        maxZoom: 1,
        animate: false,
      });
      api.setToast({ message: targetElements.length ? "Mermaid diagram updated." : "Mermaid diagram added to the board." });
      setMermaidEditor(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [api, mermaidEditor]);

  const openScene = useCallback((sceneId: string, frameId?: string) => {
    const targetProject = projectRef.current;
    if (!targetProject?.scenes[sceneId]) {
      api?.setToast({ message: "That board page is no longer available." });
      return;
    }
    pendingProjectSearchTargetRef.current = null;
    commitPendingScenePersistence();
    const currentSceneId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || projectRef.current?.activeSceneId;
    const isSceneChange = sceneId !== currentSceneId;
    const needsHydration = switchingSceneRef.current
      || hydratedSceneIdRef.current !== sceneId;
    if (isSceneChange) commitLiveScenePersistence(currentSceneId || "");
    if (
      isSceneChange
      && pendingSlideFrameActionRef.current?.sceneId !== sceneId
    ) pendingSlideFrameActionRef.current = null;
    if (
      isSceneChange
      && pendingSlideRotationActionRef.current?.sceneId !== sceneId
    ) pendingSlideRotationActionRef.current = null;
    if (frameId) pendingFrameIdRef.current = frameId;
    else if (isSceneChange) pendingFrameIdRef.current = null;
    if (isSceneChange) pendingCreatedFrameIdRef.current = null;
    if (needsHydration) beginSceneHydration();
    const selectScene = createSceneNavigationProjectUpdate(sceneId, activeClass?.projectId === targetProject.id);
    setProject((current) => {
      const next = selectScene(current);
      if (next === current || !next) return current;
      projectRef.current = next;
      activeSceneIdRef.current = sceneId;
      return next;
    });
    // activeSceneId may already name a scene whose imperative editor load is
    // still in flight. A monotonic revision guarantees the layout-effect
    // loader reruns for repeated B→B clicks and batched A→B→A intent.
    if (needsHydration) setProjectHydrationRevision((revision) => revision + 1);
    if (api && sceneId === currentSceneId && frameId) {
      focusSlide(api, frameId);
      pendingFrameIdRef.current = null;
    }
  }, [activeClass, api, beginSceneHydration, commitLiveScenePersistence, commitPendingScenePersistence]);

  const openSlide = useCallback((slide: ClassroomSlide) => {
    setActiveSlideId(slide.id);
    openScene(slide.sceneId, slide.frameId);
  }, [openScene]);

  const openSlideRotationDialog = useCallback((
    slide: ClassroomSlide,
    returnFocusTarget: HTMLButtonElement | null,
  ) => {
    pendingSlideRotationActionRef.current = null;
    slideRotationReturnFocusRef.current = returnFocusTarget;
    setSlideRotationTargetId(slide.id);
    openSlide(slide);
  }, [openSlide]);

  const cancelSlideRotation = useCallback(() => {
    pendingSlideRotationActionRef.current = null;
    setSlideRotationTargetId(null);
  }, []);

  const applySlideRotation = useCallback((degrees: number) => {
    const currentProject = commitPendingScenePersistence() || projectRef.current;
    const slide = currentProject?.slideOrder.find(
      (candidate) => candidate.id === slideRotationTargetId,
    );
    setSlideRotationTargetId(null);
    if (!slide) {
      api?.setToast({ message: "That slide is no longer available." });
      return;
    }

    const action: PendingSlideRotationAction = {
      degrees,
      frameId: slide.frameId,
      sceneId: slide.sceneId,
      slideId: slide.id,
      title: slide.title,
    };
    pendingSlideRotationActionRef.current = action;
    setActiveSlideId(slide.id);

    if (currentProject?.activeSceneId !== slide.sceneId) {
      openScene(slide.sceneId, slide.frameId);
      return;
    }
    if (runSlideRotationAction(action)) {
      pendingSlideRotationActionRef.current = null;
      return;
    }

    // A very fast submit can land during the two-paint scene hydration fence.
    // Keep the action pending and retry briefly even if the normal hydration
    // callback has just completed between the readiness check and this turn.
    const retryWhenStable = (remainingFrames: number) => {
      if (pendingSlideRotationActionRef.current !== action) return;
      if (runSlideRotationAction(action)) {
        pendingSlideRotationActionRef.current = null;
        return;
      }
      if (remainingFrames > 0) {
        window.requestAnimationFrame(() => retryWhenStable(remainingFrames - 1));
        return;
      }
      pendingSlideRotationActionRef.current = null;
      api?.setToast({ message: "The slide was still loading. Try Rotate slide again." });
    };
    window.requestAnimationFrame(() => retryWhenStable(4));
  }, [api, commitPendingScenePersistence, openScene, runSlideRotationAction, slideRotationTargetId]);

  const hideSlideRail = useCallback(() => {
    setIsSlideRailVisible(false);
    window.requestAnimationFrame(() => slideRailShowButtonRef.current?.focus());
  }, []);

  const showSlideRail = useCallback(() => {
    setIsSlideRailVisible(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const rail = shellRef.current?.querySelector<HTMLElement>("#slide-rail");
        const focusTarget = rail?.querySelector<HTMLButtonElement>(
          '.slide-thumbnail[aria-current="page"]',
        ) || rail?.querySelector<HTMLButtonElement>(".slide-add-button");
        focusTarget?.focus({ preventScroll: true });
      });
    });
  }, []);

  const openSlideFromRail = useCallback((slide: ClassroomSlide) => {
    openSlide(slide);
    if (window.matchMedia("(max-width: 640px)").matches) hideSlideRail();
  }, [hideSlideRail, openSlide]);

  const hidePdfRail = useCallback(() => {
    setIsPdfRailVisible(false);
    window.requestAnimationFrame(() => {
      const focusTarget = pdfRailShowButtonRef.current
        || shellRef.current?.querySelector<HTMLButtonElement>(".pdf-rail-show");
      focusTarget?.focus();
    });
  }, []);

  const showPdfRail = useCallback(() => {
    setIsPdfRailVisible(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const rail = shellRef.current?.querySelector<HTMLElement>("#pdf-page-rail");
        const focusTarget = rail?.querySelector<HTMLButtonElement>(
          '.pdf-page-open[aria-current="page"]',
        ) || rail?.querySelector<HTMLButtonElement>(".pdf-page-open");
        focusTarget?.focus({ preventScroll: true });
      });
    });
  }, []);

  const rememberCurrentPdfZoom = useCallback(() => {
    if (!api || !currentSceneRef.current?.pdfPage) return;
    pdfSharedZoomRef.current = normalizeSharedPdfZoom(api.getAppState().zoom.value);
  }, [api]);

  const openPdfPageFromRail = useCallback((sceneId: string) => {
    rememberCurrentPdfZoom();
    openScene(sceneId);
    if (window.matchMedia("(max-width: 640px)").matches) hidePdfRail();
  }, [hidePdfRail, openScene, rememberCurrentPdfZoom]);

  const activateProjectSearchResult = useCallback((result: ProjectSearchResult) => {
    if (!api) return;
    const latestProject = commitPendingScenePersistence();
    if (!latestProject?.scenes[result.sceneId]) {
      api.setToast({ message: "That search result is no longer in this project." });
      return;
    }
    if (result.scope === "slide" && featurePreferencesRef.current.slides) {
      setWorkspaceMode("slides");
      setIsSlideRailVisible(true);
      setActiveSlideId(result.slideId || null);
    } else if (result.scope === "pdf" && featurePreferencesRef.current.pdf) {
      setWorkspaceMode("pdf");
      setActiveSlideId(null);
    } else {
      setWorkspaceMode("board");
      setActiveSlideId(result.scope === "slide" ? result.slideId || null : null);
    }
    const target = { sceneId: result.sceneId, elementId: result.elementId };
    if (result.sceneId === activeSceneIdRef.current) {
      focusProjectSearchTarget(target);
    } else {
      openScene(result.sceneId);
      pendingProjectSearchTargetRef.current = target;
    }
  }, [api, commitPendingScenePersistence, focusProjectSearchTarget, openScene]);

  const setPresentationIndex = useCallback((index: number, allowMorph = true) => {
    // Presentation navigation is also a scene-switch boundary. Commit the
    // live editor state synchronously so a rapid edit on one slide cannot be
    // replaced by the next slide before the normal debounce runs.
    const currentProject = commitPendingScenePersistence();
    if (!currentProject?.slideOrder[index]) return;
    const slide = currentProject.slideOrder[index];
    if (!currentProject.scenes[slide.sceneId]) {
      api?.setToast({ message: "That slide page is no longer available." });
      return;
    }
    const reducedMotion = prefersReducedMotion();
    pendingPresentationTransitionRef.current = {
      frameId: slide.frameId,
      animate: allowMorph && currentProject.slideMorphEnabled === true && !reducedMotion,
      durationMs: normalizeSlideMorphDurationMs(currentProject.slideMorphDurationMs),
    };
    setPresentation((current) => ({
      kind: "slides",
      index,
      tool: current?.tool || "laser",
      inkColour: current?.inkColour || DEFAULT_PRESENTATION_INK_COLOUR,
      inkWidth: current?.inkWidth || DEFAULT_PRESENTATION_INK_WIDTH,
    }));
    setActiveSlideId(slide.id);
    const currentSceneId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || projectRef.current?.activeSceneId;
    const isSceneChange = slide.sceneId !== currentSceneId;
    const needsHydration = switchingSceneRef.current
      || hydratedSceneIdRef.current !== slide.sceneId;
    if (isSceneChange) {
      // A delayed presentation-ink promotion (or any other Excalidraw
      // onChange) can still be pending when navigation starts. Capture the
      // live outgoing scene before hydration invalidates its RAF generation.
      commitLiveScenePersistence(currentSceneId || "");
      pendingFrameIdRef.current = null;
      pendingCreatedFrameIdRef.current = null;
      if (pendingSlideFrameActionRef.current?.sceneId !== slide.sceneId) {
        pendingSlideFrameActionRef.current = null;
      }
    }
    if (needsHydration) beginSceneHydration();
    setProject((current) => {
      if (!current || current.activeSceneId === slide.sceneId) return current;
      const next = { ...current, activeSceneId: slide.sceneId };
      projectRef.current = next;
      activeSceneIdRef.current = slide.sceneId;
      return next;
    });
    if (needsHydration) setProjectHydrationRevision((revision) => revision + 1);
  }, [api, beginSceneHydration, commitLiveScenePersistence, commitPendingScenePersistence]);

  const setPdfPresentationIndex = useCallback((index: number) => {
    rememberCurrentPdfZoom();
    const currentProject = commitPendingScenePersistence();
    const page = currentProject ? orderedPdfScenes(currentProject)[index] : null;
    if (!currentProject || !page?.pdfPage) {
      api?.setToast({ message: "That PDF page is no longer available." });
      return;
    }
    pendingPresentationTransitionRef.current = null;
    setPresentation((current) => ({
      kind: "pdf",
      index,
      tool: current?.tool || "laser",
      inkColour: current?.inkColour || DEFAULT_PRESENTATION_INK_COLOUR,
      inkWidth: current?.inkWidth || DEFAULT_PRESENTATION_INK_WIDTH,
    }));
    setActiveSlideId(null);
    const currentSceneId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || currentProject.activeSceneId;
    if (page.id !== currentSceneId) openScene(page.id);
  }, [api, commitPendingScenePersistence, openScene, rememberCurrentPdfZoom]);

  const startPresentation = useCallback(async (returnFocusTarget?: HTMLElement | null) => {
    if (!project || !api || (workspaceMode !== "slides" && workspaceMode !== "pdf")) return;
    const isPdfPresentation = workspaceMode === "pdf";
    const pdfPresentationPages = isPdfPresentation ? orderedPdfScenes(project) : [];
    if (!isPdfPresentation && !project.slideOrder.length) {
      api.setToast({ message: "Add a slide first; each frame becomes a slide." });
      return;
    }
    if (isPdfPresentation && !pdfPresentationPages.length) {
      api.setToast({ message: "Open a PDF first; each PDF page can be presented." });
      return;
    }
    if (presentationFocusRestoreFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationFocusRestoreFrameRef.current);
      presentationFocusRestoreFrameRef.current = null;
    }
    presentationReturnFocusRef.current = returnFocusTarget
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    presentationReturnFocusWasTriggerRef.current = (
      presentationReturnFocusRef.current === presentationTriggerRef.current
      || presentationReturnFocusRef.current?.matches(".present-button") === true
    );
    presentationInkGenerationRef.current += 1;
    presentationInkStartElementIdsRef.current = null;
    if (presentationInkFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationInkFrameRef.current);
      presentationInkFrameRef.current = null;
    }
    const index = Math.max(0, isPdfPresentation
      ? pdfPresentationPages.findIndex((page) => page.id === project.activeSceneId)
      : project.slideOrder.findIndex((slide) => slide.id === activeSlideId));
    const previousPresentation = presentationRef.current;
    const previousOpenSidebar = api.getAppState().openSidebar;
    api.setToast(null);
    api.updateScene({
      appState: { openSidebar: null },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    pendingProjectSearchTargetRef.current = null;
    libraryOpenRef.current = false;
    setIsLibraryOpen(false);
    setIsProjectFindOpen(false);
    api.updateFrameRendering(isPdfPresentation
      ? { enabled: false, outline: false, name: false, clip: false }
      : { enabled: true, outline: false, name: false, clip: true });
    api.setActiveTool({ type: "laser" });
    const selectedPresentationCandidate = selectedClassroomTime && hydratedSceneIdRef.current
      ? {
          ...selectedClassroomTime,
          projectId: project.id,
          sceneId: hydratedSceneIdRef.current,
        }
      : null;
    const rememberedClassroomTimeSelection = presentationClassroomTimeSelectionForLiveScene(
      selectedPresentationCandidate,
      api.getSceneElements(),
      {
        activeSceneId: project.activeSceneId,
        hydratedSceneId: hydratedSceneIdRef.current,
        projectId: project.id,
        switching: switchingSceneRef.current,
      },
    );
    try {
      if (isPdfPresentation) setPdfPresentationIndex(index);
      else setPresentationIndex(index, false);
      setPresentationClassroomTimeSelection(rememberedClassroomTimeSelection);
    } catch (error) {
      // A host with a broken reduced-motion API (or another synchronous
      // presentation setup failure) must not leave the canvas clipped and in
      // laser mode while React still thinks presentation is closed.
      pendingPresentationTransitionRef.current = null;
      setPresentation(previousPresentation);
      api.updateScene({
        appState: { openSidebar: previousOpenSidebar },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
      api.updateFrameRendering({
        enabled: slideFramesVisibleRef.current,
        outline: true,
        name: true,
        clip: false,
      });
      api.setActiveTool({ type: "selection" });
      setAreSlideFramesVisible(slideFramesVisibleRef.current);
      setPresentationClassroomTimeSelection(null);
      presentationReturnFocusRef.current = null;
      presentationReturnFocusWasTriggerRef.current = false;
      api.setToast({ message: "Presentation mode could not be started." });
      if (error) console.error("Presentation mode could not be started.", error);
      return;
    }
    const shell = shellRef.current;
    if (!shell) return;
    const intent = { kind: "presentation" as const, entered: false };
    fullscreenIntentRef.current = intent;
    try {
      await shell.requestFullscreen();
      intent.entered = document.fullscreenElement === shell;
      // Presentation state can stop while requestFullscreen() is unresolved.
      // Exit a late orphan, but preserve fullscreen when a newer presentation
      // or an explicit manual request now owns the same shell.
      if (fullscreenIntentRef.current === null && document.fullscreenElement === shell) {
        await document.exitFullscreen();
      }
    } catch {
      if (fullscreenIntentRef.current === intent && document.fullscreenElement !== shell) {
        fullscreenIntentRef.current = null;
      }
      // Fullscreen can be browser-blocked; presentation still works in-window.
    }
  }, [activeSlideId, api, project, selectedClassroomTime, setPdfPresentationIndex, setPresentationIndex, workspaceMode]);

  const presentationSlide = presentation?.kind === "slides" && project
    ? project.slideOrder[presentation.index]
    : null;
  const presentationPdfScene = presentation?.kind === "pdf" && project
    ? orderedPdfScenes(project)[presentation.index]
    : null;

  useEffect(() => {
    if (
      !api
      || !presentationSlide
      || presentationSlide.sceneId !== project?.activeSceneId
    ) return;

    let refreshFrame = 0;
    let focusFrame = 0;
    const transition = pendingPresentationTransitionRef.current?.frameId === presentationSlide.frameId
      ? pendingPresentationTransitionRef.current
      : null;
    const fitSlide = (animate = false) => {
      window.cancelAnimationFrame(refreshFrame);
      window.cancelAnimationFrame(focusFrame);
      refreshFrame = window.requestAnimationFrame(() => {
        api.updateFrameRendering({ enabled: true, outline: false, name: false, clip: true });
        api.refresh();
        focusFrame = window.requestAnimationFrame(() => {
          focusSlide(api, presentationSlide.frameId, animate, animate ? (transition?.durationMs || DEFAULT_SLIDE_MORPH_DURATION_MS) : 0);
          if (pendingPresentationTransitionRef.current?.frameId === presentationSlide.frameId) {
            pendingPresentationTransitionRef.current = null;
          }
        });
      });
    };
    const handleResize = () => fitSlide(false);
    fitSlide(transition?.animate === true);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.cancelAnimationFrame(refreshFrame);
      window.cancelAnimationFrame(focusFrame);
    };
  }, [api, isFullscreen, presentationSlide?.frameId, presentationSlide?.sceneId, project?.activeSceneId]);

  const stopPresentation = useCallback(() => {
    if (fullscreenIntentRef.current?.kind === "presentation") {
      fullscreenIntentRef.current = null;
    }
    pendingPresentationTransitionRef.current = null;
    presentationInkGenerationRef.current += 1;
    presentationInkStartElementIdsRef.current = null;
    if (presentationInkFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationInkFrameRef.current);
      presentationInkFrameRef.current = null;
    }
    const returnFocusTarget = presentationReturnFocusRef.current;
    const returnFocusWasTrigger = presentationReturnFocusWasTriggerRef.current;
    const stoppedPresentationKind = presentationRef.current?.kind;
    presentationReturnFocusRef.current = null;
    presentationReturnFocusWasTriggerRef.current = false;
    presentationRef.current = null;
    setPresentation(null);
    setPresentationClassroomTimeSelection(null);
    api?.updateFrameRendering({
      enabled: slideFramesVisibleRef.current,
      outline: true,
      name: true,
      clip: false,
    });
    setAreSlideFramesVisible(slideFramesVisibleRef.current);
    api?.setActiveTool({ type: "selection" });
    if (document.fullscreenElement === shellRef.current) {
      void document.exitFullscreen().catch(() => undefined);
    }
    if (returnFocusTarget) {
      if (presentationFocusRestoreFrameRef.current !== null) {
        window.cancelAnimationFrame(presentationFocusRestoreFrameRef.current);
      }
      presentationFocusRestoreFrameRef.current = window.requestAnimationFrame(() => {
        presentationFocusRestoreFrameRef.current = null;
        if (presentationRef.current) return;
        const connectedReturnTarget = returnFocusTarget.isConnected
          && returnFocusTarget.getClientRects().length > 0
          ? returnFocusTarget
          : null;
        const replacementTrigger = returnFocusWasTrigger
          && stoppedPresentationKind === workspaceModeRef.current
          ? presentationTriggerRef.current?.getClientRects().length
            ? presentationTriggerRef.current
            : shellRef.current?.querySelector<HTMLButtonElement>(".present-button") || null
          : null;
        const focusTarget = connectedReturnTarget
          || replacementTrigger
          || editorHostRef.current?.querySelector<HTMLElement>(".excalidraw");
        focusTarget?.focus({ preventScroll: true });
      });
    }
  }, [api]);

  stopPresentationRef.current = stopPresentation;

  useEffect(() => () => {
    if (presentationFocusRestoreFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationFocusRestoreFrameRef.current);
    }
  }, []);

  useEffect(() => {
    if (!presentation) return;
    if (
      (presentation.kind === "slides" && (workspaceMode !== "slides" || !presentationSlide))
      || (presentation.kind === "pdf" && (workspaceMode !== "pdf" || !presentationPdfScene))
    ) stopPresentation();
  }, [presentation, presentationPdfScene, presentationSlide, stopPresentation, workspaceMode]);

  useEffect(() => {
    if (!presentation) return;
    let presentationEnteredFullscreen = document.fullscreenElement === shellRef.current;
    const stopWhenPresentationFullscreenEnds = () => {
      if (document.fullscreenElement === shellRef.current) {
        presentationEnteredFullscreen = true;
      } else if (presentationEnteredFullscreen) {
        presentationEnteredFullscreen = false;
        stopPresentation();
      }
    };
    document.addEventListener("fullscreenchange", stopWhenPresentationFullscreenEnds);
    return () => document.removeEventListener("fullscreenchange", stopWhenPresentationFullscreenEnds);
  }, [presentation, stopPresentation]);

  useEffect(() => {
    if (!featurePreferences.obsCaptureArea || !api || presentation) return;
    nativeImageExportRequestGenerationRef.current += 1;
    if (nativeImageExportOpenRef.current) finishNativeImageExport();
    pendingProjectSearchTargetRef.current = null;
    resetTransientPointerTools();
    if (slideFrameDrawingActiveRef.current) stopSlideFrameDrawing();
    setExportOpen(false);
    setPendingVisualPdfFallback(null);
    setPendingPdfAnnotationClear(null);
    pendingSlideRotationActionRef.current = null;
    setSlideRotationTargetId(null);
    setEquationEditor(null);
    setMermaidEditor(null);
    setIsMathToolsOpen(false);
    setIsGeoGonOpen(false);
    setMathToolEdit(null);
    setMathInteraction(null);
    setIsScreenshotCaptureActive(false);
    setIsProjectFindOpen(false);
    setIsSizePositionOpen(false);
    setIsLibraryOpen(false);
    libraryOpenRef.current = false;
    const appState = api.getAppState();
    api.updateScene({
      appState: {
        editingFrame: null,
        editingGroupId: null,
        openDialog: null,
        openSidebar: null,
        selectedElementIds: {},
        selectedGroupIds: {},
        stats: { ...appState.stats, open: false },
      },
      captureUpdate: CaptureUpdateAction.NEVER,
    });
    const refreshFrame = window.requestAnimationFrame(() => {
      api.refresh();
      editorHostRef.current?.querySelector<HTMLElement>(".excalidraw")?.focus();
    });
    return () => window.cancelAnimationFrame(refreshFrame);
  }, [
    api,
    featurePreferences.obsCaptureArea,
    finishNativeImageExport,
    presentation,
    resetTransientPointerTools,
    stopSlideFrameDrawing,
  ]);

  useEffect(() => {
    if (!featurePreferences.obsCaptureArea || !api) return;
    let focusFrame = 0;
    const refreshFrame = window.requestAnimationFrame(() => {
      api.refresh();
      if (workspaceMode !== "slides" || !activeSlideId) return;
      const slide = project?.slideOrder.find((candidate) => candidate.id === activeSlideId);
      if (!project || !slide || slide.sceneId !== project.activeSceneId) return;
      focusFrame = window.requestAnimationFrame(() => focusSlide(api, slide.frameId, false));
    });
    return () => {
      window.cancelAnimationFrame(refreshFrame);
      window.cancelAnimationFrame(focusFrame);
    };
  }, [
    activeSlideId,
    api,
    featurePreferences.obsCaptureArea,
    isFullscreen,
    project?.activeSceneId,
    project?.slideOrder,
    workspaceMode,
  ]);

  const toggleFullscreen = useCallback(async () => {
    const shell = shellRef.current;
    let requestIntent: { kind: "manual"; entered: boolean } | null = null;
    try {
      if (document.fullscreenElement) {
        fullscreenIntentRef.current = null;
        await document.exitFullscreen();
      } else if (shell) {
        const intent = { kind: "manual" as const, entered: false };
        requestIntent = intent;
        fullscreenIntentRef.current = intent;
        await shell.requestFullscreen();
        intent.entered = document.fullscreenElement === shell;
        // A newer owner supersedes this request. Only clean up if every
        // fullscreen intent was canceled while the browser request was
        // pending.
        if (fullscreenIntentRef.current === null && document.fullscreenElement === shell) {
          await document.exitFullscreen();
        }
      }
    } catch {
      if (
        requestIntent
        && fullscreenIntentRef.current === requestIntent
        && document.fullscreenElement !== shell
      ) {
        fullscreenIntentRef.current = null;
      }
      api?.setToast({ message: "Fullscreen mode is unavailable in this browser." });
    }
  }, [api]);

  const exitCleanFullscreen = useCallback(async () => {
    isCleanFullscreenRef.current = false;
    setIsCleanFullscreen(false);
    if (fullscreenIntentRef.current?.kind === "clean") {
      fullscreenIntentRef.current = null;
    }
    if (document.fullscreenElement === shellRef.current) {
      try {
        await document.exitFullscreen();
      } catch {
        // The browser can finish a native Escape before this promise runs.
      }
    }
    window.requestAnimationFrame(() => api?.refresh());
  }, [api]);

  const enterCleanFullscreen = useCallback(async () => {
    const shell = shellRef.current;
    if (!shell || presentationRef.current || hasVisibleModalSurface()) return;

    isCleanFullscreenRef.current = true;
    setIsCleanFullscreen(true);
    pendingProjectSearchTargetRef.current = null;
    resetTransientPointerTools();
    setExportOpen(false);
    setIsProjectFindOpen(false);
    setIsSizePositionOpen(false);
    setIsLibraryOpen(false);
    libraryOpenRef.current = false;
    const appState = api?.getAppState();
    if (api && appState) {
      api.updateScene({
        appState: {
          editingFrame: null,
          editingGroupId: null,
          openDialog: null,
          openSidebar: null,
          selectedElementIds: {},
          selectedGroupIds: {},
          stats: { ...appState.stats, open: false },
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
    window.requestAnimationFrame(() => api?.refresh());

    const intent = { kind: "clean" as const, entered: false };
    fullscreenIntentRef.current = intent;
    if (document.fullscreenElement === shell) {
      intent.entered = true;
      return;
    }
    try {
      await shell.requestFullscreen();
      intent.entered = document.fullscreenElement === shell;
      if (fullscreenIntentRef.current === null && document.fullscreenElement === shell) {
        await document.exitFullscreen();
      }
    } catch {
      if (fullscreenIntentRef.current === intent) fullscreenIntentRef.current = null;
      // Keep the chrome-free in-window mode available when native fullscreen
      // is blocked. The same shortcut or Escape still restores the workspace.
    }
  }, [api, resetTransientPointerTools]);

  const toggleCleanFullscreen = useCallback(() => {
    if (isCleanFullscreenRef.current) {
      void exitCleanFullscreen();
    } else {
      void enterCleanFullscreen();
    }
  }, [enterCleanFullscreen, exitCleanFullscreen]);

  useEffect(() => {
    if (!isCleanFullscreen) return;
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (isEditableKeyboardTarget(event.target)) return;
      event.preventDefault();
      void exitCleanFullscreen();
    };
    window.addEventListener("keydown", exitOnEscape, true);
    return () => window.removeEventListener("keydown", exitOnEscape, true);
  }, [exitCleanFullscreen, isCleanFullscreen]);

  useLayoutEffect(() => {
    if (!api) return;
    const frame = window.requestAnimationFrame(() => api.refresh());
    return () => window.cancelAnimationFrame(frame);
  }, [api, isCleanFullscreen]);

  useEffect(() => {
    const handleAppShortcut = (event: KeyboardEvent) => {
      if (event.repeat || (!event.ctrlKey && !event.metaKey)) return;
      const key = event.key.toLowerCase();
      const cleanFullscreenShortcut = event.shiftKey && !event.altKey && event.key === "Enter";
      const saveShortcut = !event.shiftKey && !event.altKey && key === "s";
      const openShortcut = !event.shiftKey && !event.altKey && key === "o";
      const presentationShortcut = event.altKey && !event.shiftKey && event.key === "Enter";
      if (!cleanFullscreenShortcut && !saveShortcut && !openShortcut && !presentationShortcut) return;
      if (isEditableKeyboardTarget(event.target)) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      if (hasVisibleModalSurface()) return;

      if (cleanFullscreenShortcut) {
        toggleCleanFullscreen();
      } else if (saveShortcut) {
        void saveProjectFile();
      } else if (openShortcut) {
        inputRef.current?.click();
      } else if (
        presentationShortcut
        && (workspaceMode === "slides" || workspaceMode === "pdf")
        && !presentationRef.current
      ) {
        if (isCleanFullscreenRef.current) {
          void exitCleanFullscreen().then(() => startPresentation());
        } else {
          void startPresentation();
        }
      }
    };
    window.addEventListener("keydown", handleAppShortcut, true);
    return () => window.removeEventListener("keydown", handleAppShortcut, true);
  }, [exitCleanFullscreen, saveProjectFile, startPresentation, toggleCleanFullscreen, workspaceMode]);

  const clickEditorControl = useCallback((selector: string) => {
    const control = editorHostRef.current?.querySelector<HTMLButtonElement>(selector);
    if (control && !control.disabled) control.click();
  }, []);

  const setPresentationTool = useCallback((tool: PresentationTool) => {
    presentationInkGenerationRef.current += 1;
    presentationInkStartElementIdsRef.current = null;
    if (presentationInkFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationInkFrameRef.current);
      presentationInkFrameRef.current = null;
    }
    setPresentation((current) => current ? { ...current, tool } : current);
    if (!api) return;
    if (tool === "freedraw") {
      activatePresentationInk(
        api,
        presentation?.inkColour || DEFAULT_PRESENTATION_INK_COLOUR,
        presentation?.inkWidth || DEFAULT_PRESENTATION_INK_WIDTH,
      );
    } else {
      api.setActiveTool({ type: tool });
    }
  }, [api, presentation?.inkColour, presentation?.inkWidth]);

  const setPresentationInkColour = useCallback((inkColour: PresentationInkColour) => {
    setPresentation((current) => current ? { ...current, tool: "freedraw", inkColour } : current);
    if (api) activatePresentationInk(api, inkColour, presentation?.inkWidth || DEFAULT_PRESENTATION_INK_WIDTH);
  }, [api, presentation?.inkWidth]);

  const setPresentationInkWidth = useCallback((inkWidth: PresentationInkWidth) => {
    setPresentation((current) => current ? { ...current, tool: "freedraw", inkWidth } : current);
    if (api) activatePresentationInk(api, presentation?.inkColour || DEFAULT_PRESENTATION_INK_COLOUR, inkWidth);
  }, [api, presentation?.inkColour]);

  useEffect(() => {
    if (!api || !presentation) return;
    if (presentation.tool === "freedraw") {
      activatePresentationInk(api, presentation.inkColour, presentation.inkWidth);
    } else {
      api.setActiveTool({ type: presentation.tool });
    }
  }, [api, presentation?.inkColour, presentation?.inkWidth, presentation?.tool, project?.activeSceneId, zoom]);

  const syncPresentationInkOnPointerDown = useCallback(() => {
    if (!api || presentation?.tool !== "freedraw") return;
    const sceneId = activeSceneIdRef.current;
    if (!presentationInkPointerDownIsCurrent(
      sceneId,
      hydratedSceneIdRef.current,
      switchingSceneRef.current,
    )) return;
    if (!sceneId) return;
    if (presentationInkFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationInkFrameRef.current);
      presentationInkFrameRef.current = null;
    }
    presentationInkGenerationRef.current += 1;
    presentationInkStartElementIdsRef.current = {
      elementIds: new Set(api.getSceneElements().map((element) => element.id)),
      sceneId,
      generation: presentationInkGenerationRef.current,
    };
    activatePresentationInk(api, presentation.inkColour, presentation.inkWidth);
  }, [api, presentation?.inkColour, presentation?.inkWidth, presentation?.tool]);

  const finishPresentationInkStroke = useCallback(() => {
    const stroke = presentationInkStartElementIdsRef.current;
    presentationInkStartElementIdsRef.current = null;
    if (!api || !stroke || presentation?.tool !== "freedraw") return;
    if (presentationInkFrameRef.current !== null) {
      window.cancelAnimationFrame(presentationInkFrameRef.current);
    }
    const frameGeneration = presentationInkGenerationRef.current;
    presentationInkFrameRef.current = window.requestAnimationFrame(() => {
      presentationInkFrameRef.current = null;
      if (
        frameGeneration !== presentationInkGenerationRef.current
        || !presentationInkStrokeIsCurrent(stroke, {
          sceneId: activeSceneIdRef.current,
          generation: presentationInkGenerationRef.current,
          tool: presentationRef.current?.tool || null,
        })
      ) return;
      const elements = api.getSceneElementsIncludingDeleted();
      const promoted = promoteNewPresentationInk(elements, stroke.elementIds);
      if (promoted === elements) return;
      api.updateScene({
        elements: promoted,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    });
  }, [api, presentation]);

  const currentScene = project ? project.scenes[project.activeSceneId] : null;
  currentSceneRef.current = currentScene;
  useEffect(() => {
    retireActiveDarkPdfDisplayFile();
    darkPdfPreviewGenerationRef.current += 1;
    darkPdfPreviewCacheRef.current.clear();
    darkPdfThumbnailCacheRef.current.clear();
    darkPdfDisplayFileIdsRef.current.clear();
    darkPdfPreviewErrorsRef.current.clear();
    // The editor retains one stable display-only file for this mounted
    // session. It is excluded from persistence and replaced in place below.
    suspendDarkPdfDisplayRef.current = false;
    setDarkPdfPreviewUrls({});
  }, [project?.id, projectHydrationRevision, retireActiveDarkPdfDisplayFile]);

  useEffect(() => {
    const scene = currentScene;
    if (!scene?.pdfPage) {
      retireActiveDarkPdfDisplayFile();
      darkPdfDisplayFileIdsRef.current.clear();
      darkPdfPreviewCacheRef.current.clear();
      return;
    }
    if (!api) return;
    if (!darkPdfDisplaySceneIsCurrent(
      scene.id,
      activeSceneIdRef.current,
      hydratedSceneIdRef.current,
      switchingSceneRef.current,
    )) return;
    const generation = ++darkPdfPreviewGenerationRef.current;
    const hydrationGeneration = sceneHydrationGenerationRef.current;
    // Swapping the display raster replaces the entire scene. Deleted records
    // still own files and are checked by an active PDF annotation Undo.
    const liveElements = api.getSceneElementsIncludingDeleted();
    const darkTreatment = editorTheme === "dark" && pdfPreferences.darkPdfPreview;
    const sharpen = pdfPreferences.sharperActivePdfPage;
    // Always return to the immutable canonical background before starting a
    // replacement render. This prevents the previous page/theme/quality from
    // remaining visible while its successor is still in flight.
    retireActiveDarkPdfDisplayFile();
    darkPdfDisplayFileIdsRef.current.clear();
    const lightElements = canonicalizePdfBackground(
      scene,
      liveElements as unknown as readonly Record<string, unknown>[],
    ) as unknown as readonly ExcalidrawElement[];
    if (lightElements !== liveElements) {
      api.updateScene({
        elements: lightElements,
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
    if ((!darkTreatment && !sharpen) || suspendDarkPdfDisplayRef.current) {
      darkPdfPreviewCacheRef.current.clear();
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    darkPdfRenderControllersRef.current.add(controller);
    void getActivePdfDisplayFile(scene, {
      darkTreatment,
      sharpen,
      theme: editorTheme,
    }, controller.signal).then((file) => {
      if (
        cancelled
        || generation !== darkPdfPreviewGenerationRef.current
        || hydrationGeneration !== sceneHydrationGenerationRef.current
        || editorThemeRef.current !== editorTheme
        || pdfPreferencesRef.current.darkPdfPreview !== pdfPreferences.darkPdfPreview
        || pdfPreferencesRef.current.sharperActivePdfPage !== sharpen
        || suspendDarkPdfDisplayRef.current
        || nativeImageExportOpenRef.current
        || !darkPdfDisplaySceneIsCurrent(
          scene.id,
          activeSceneIdRef.current,
          hydratedSceneIdRef.current,
          switchingSceneRef.current,
        )
      ) return;
      if (!file) return;
      darkPdfPreviewErrorsRef.current.delete(scene.id);
      darkPdfDisplayFileIdsRef.current.clear();
      darkPdfDisplayFileIdsRef.current.set(scene.id, file.id);
      const currentElements = api.getSceneElementsIncludingDeleted();
      const darkElements = canonicalizePdfBackground(
        scene,
        currentElements as unknown as readonly Record<string, unknown>[],
        file.id,
      ) as unknown as readonly ExcalidrawElement[];
      if (darkElements !== currentElements) {
        api.updateScene({
          elements: darkElements,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
      // Excalidraw's public addFiles API deliberately merges and its decoded
      // image cache is keyed by file ID. The pinned component exposes its live
      // file record through getFiles(), so remove the one transient ID only
      // after the current background references it; addFiles can then replace
      // the bytes and invalidate the matching decoded image/shape cache.
      delete api.getFiles()[darkPdfActiveFileIdRef.current];
      api.addFiles([file]);
    }).catch(() => {
      if (
        cancelled
        || controller.signal.aborted
        || generation !== darkPdfPreviewGenerationRef.current
        || hydrationGeneration !== sceneHydrationGenerationRef.current
        || !darkPdfDisplaySceneIsCurrent(
          scene.id,
          activeSceneIdRef.current,
          hydratedSceneIdRef.current,
          switchingSceneRef.current,
        )
        || (darkTreatment && darkPdfPreviewErrorsRef.current.has(scene.id))
      ) return;
      darkPdfDisplayFileIdsRef.current.clear();
      retireActiveDarkPdfDisplayFile();
      const currentElements = api.getSceneElementsIncludingDeleted();
      const lightElements = canonicalizePdfBackground(
        scene,
        currentElements as unknown as readonly Record<string, unknown>[],
      ) as unknown as readonly ExcalidrawElement[];
      if (lightElements !== currentElements) {
        api.updateScene({
          elements: lightElements,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
      }
      if (darkTreatment) {
        darkPdfPreviewErrorsRef.current.add(scene.id);
        api.setToast({ message: "This PDF page could not be shown in dark mode." });
      }
    }).finally(() => {
      darkPdfRenderControllersRef.current.delete(controller);
    });
    return () => {
      cancelled = true;
      controller.abort();
      darkPdfRenderControllersRef.current.delete(controller);
    };
  }, [
    api,
    currentScene?.id,
    currentScene?.pdfPage?.backgroundElementId,
    currentScene?.pdfPage?.documentId,
    currentScene?.pdfPage?.height,
    currentScene?.pdfPage?.pageIndex,
    currentScene?.pdfPage?.rotation,
    currentScene?.pdfPage?.viewRotation,
    currentScene?.pdfPage?.width,
    darkPdfDisplayRevision,
    editorTheme,
    getActivePdfDisplayFile,
    pdfPreferences.darkPdfPreview,
    pdfPreferences.sharperActivePdfPage,
    projectHydrationRevision,
    retireActiveDarkPdfDisplayFile,
  ]);
  // Page membership/order and source metadata keep their object identities
  // during ordinary scene edits. Retain a structural snapshot so drawing on
  // one page does not re-sort every PDF page or walk every element array.
  const stablePdfScenes = useMemo(() => project
    ? orderedPdfScenes(project)
    : [], [
    project?.id,
    project?.pdfDocuments,
    project?.pdfPageOrder,
    projectHydrationRevision,
  ]);
  const pdfSceneIndexById = useMemo(() => new Map(
    stablePdfScenes.map((scene, index) => [scene.id, index]),
  ), [stablePdfScenes]);
  // Resolve the stable order through the latest immutable scene map. This is
  // only O(page count), while PdfPageRail's WeakMaps ensure that unchanged
  // pages do not rescan their element arrays. Keeping every page current also
  // preserves its annotation badge after the user navigates away from it.
  const pdfScenes = useMemo(() => {
    if (!project) return [];
    return stablePdfScenes.map((scene) => project.scenes[scene.id] || scene);
  }, [project?.scenes, stablePdfScenes]);
  const pdfThumbnailIdentity = useMemo(() => JSON.stringify(
    pdfScenes.map((scene) => darkPdfThumbnailCacheKey(project, scene)),
  ), [pdfScenes, project?.pdfDocuments]);
  const darkPdfThumbnailSceneIds = useMemo(() => darkPdfThumbnailRenderSceneIds(
    stablePdfScenes.map((scene) => scene.id),
    project?.activeSceneId,
    MAX_DARK_PDF_THUMBNAILS,
  ), [stablePdfScenes, project?.activeSceneId]);
  const darkPdfThumbnailTargetIdentity = darkPdfThumbnailSceneIds.join("\u0000");
  useEffect(() => {
    const validSceneIds = new Set(stablePdfScenes.map((scene) => scene.id));
    const validCacheKeys = new Set(
      pdfScenes
        .map((scene) => darkPdfThumbnailCacheKey(project, scene))
        .filter((key): key is string => !!key),
    );
    pruneDarkPdfThumbnails(darkPdfThumbnailCacheRef.current, validCacheKeys);
    const retainedCachedSceneIds = retainedDarkPdfThumbnailSceneIds(
      darkPdfThumbnailCacheRef.current,
    );
    setDarkPdfPreviewUrls((current) => {
      const entries = Object.entries(current).filter(([sceneId]) => (
        validSceneIds.has(sceneId) && retainedCachedSceneIds.has(sceneId)
      ));
      if (entries.length === Object.keys(current).length) return current;
      return Object.fromEntries(entries);
    });
    if (
      editorTheme !== "dark"
      || !pdfPreferences.darkPdfPreview
      || stablePdfScenes.length === 0
    ) {
      darkPdfThumbnailCacheRef.current.clear();
      setDarkPdfPreviewUrls({});
      return;
    }
    let cancelled = false;
    let nextIndex = 0;
    const scenesById = new Map(pdfScenes.map((scene) => [scene.id, scene]));
    const thumbnailScenes = darkPdfThumbnailSceneIds
      .map((sceneId) => scenesById.get(sceneId))
      .filter((scene): scene is SerializedScene => !!scene);
    const projectId = project?.id;
    const controller = new AbortController();
    const renderNextThumbnail = async () => {
      while (!cancelled && nextIndex < thumbnailScenes.length) {
        const scene = thumbnailScenes[nextIndex];
        nextIndex += 1;
        for (let attempt = 0; attempt < 2 && !cancelled; attempt += 1) {
          try {
            const dataURL = await getDarkPdfThumbnailUrl(scene, controller.signal);
            if (
              cancelled
              || controller.signal.aborted
              || editorThemeRef.current !== "dark"
              || !pdfPreferencesRef.current.darkPdfPreview
              || projectRef.current?.id !== projectId
            ) break;
            const retainedSceneIds = retainedDarkPdfThumbnailSceneIds(
              darkPdfThumbnailCacheRef.current,
            );
            setDarkPdfPreviewUrls((current) => {
              const next = Object.fromEntries(
                Object.entries(current).filter(([sceneId]) => retainedSceneIds.has(sceneId)),
              );
              if (retainedSceneIds.has(scene.id)) next[scene.id] = dataURL;
              return next;
            });
            break;
          } catch {
            if (controller.signal.aborted) break;
            // Retry once for transient PDF.js/worker failures. The active-page
            // renderer owns user-facing errors; the rail then falls back to
            // its canonical light thumbnail if both attempts fail.
          }
        }
      }
    };
    // Keep large classroom PDFs responsive while progressively darkening all
    // thumbnails in the active rail window. Each thumbnail is capped at 256px
    // on its longest edge. This controller is intentionally local: scene
    // hydration aborts the full-page renderer, but a thumbnail is keyed to its
    // immutable source scene and remains valid across rapid page switches.
    void Promise.all([renderNextThumbnail(), renderNextThumbnail()]);
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [
    editorTheme,
    pdfPreferences.darkPdfPreview,
    darkPdfThumbnailTargetIdentity,
    getDarkPdfThumbnailUrl,
    pdfThumbnailIdentity,
    project?.activeSceneId,
    project?.id,
    projectHydrationRevision,
  ]);
  const pageIndex = currentScene?.pdfPage
    ? pdfSceneIndexById.get(currentScene.id) ?? -1
    : -1;
  const activeSlideIndex = project?.slideOrder.findIndex((slide) => slide.id === activeSlideId) ?? -1;

  const persistScreenshots = useCallback((update: ScreenshotItemsUpdate) => {
    // Capture/delete actions can be initiated faster than IndexedDB writes
    // complete. Serialize them and resolve updater functions against the
    // latest successfully committed list so one operation cannot overwrite a
    // later user's capture. Callers still receive the rejection and surface a
    // recovery message when storage fails.
    const queued = screenshotPersistenceQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const items = typeof update === "function"
          ? [...update(screenshotsRef.current)]
          : [...update];
        await saveScreenshotLibrary(items);
        screenshotsRef.current = items;
        if (sceneOperationMountedRef.current) setScreenshots(items);
      });
    screenshotPersistenceQueueRef.current = queued;
    return queued;
  }, []);

  const startScreenshotCapture = useCallback(() => {
    if (!api || isScreenshotBusy || isScreenshotLibraryLoading) return;
    lastLibraryTabRef.current = SCREENSHOT_SIDEBAR_TAB;
    setMathInteraction(null);
    lassoActiveRef.current = false;
    setIsLassoActive(false);
    api.toggleSidebar({ name: "default", force: false });
    libraryOpenRef.current = false;
    setIsLibraryOpen(false);
    setExportOpen(false);
    setIsScreenshotCaptureActive(true);
  }, [api, isScreenshotBusy, isScreenshotLibraryLoading]);

  const cancelScreenshotCapture = useCallback(() => {
    setIsScreenshotCaptureActive(false);
    api?.setToast({ message: "Area capture cancelled." });
  }, [api]);

  const finishScreenshotCapture = useCallback((rect: ViewportCaptureRect) => {
    const editorBounds = editorHostRef.current?.getBoundingClientRect();
    if (!api || !editorBounds) return cancelScreenshotCapture();
    const operation = beginSceneOperation();
    if (!operation) return cancelScreenshotCapture();
    sceneOperationBusyRef.current.add(operation);
    const screenshotBusyOwner = ++screenshotBusyOwnerRef.current;
    setIsScreenshotCaptureActive(false);
    setIsScreenshotBusy(true);
    setBusyMessage("Capturing area…");

    const sceneBounds = viewportCaptureRectToSceneBounds(
      rect,
      { x: editorBounds.left, y: editorBounds.top },
      api.getAppState(),
    );
    const scene = currentSceneRef.current;
    const liveElements = api.getSceneElements();
    const elements = scene
      ? canonicalizePdfBackground(
        scene,
        liveElements as unknown as readonly Record<string, unknown>[],
      ) as unknown as readonly ExcalidrawElement[]
      : liveElements;
    const files = scene
      ? cloneBinaryFiles(persistentFilesForScene(scene, api.getFiles(), transientDarkPdfFileIdsRef.current))
      : cloneBinaryFiles(api.getFiles());
    const rendered = exportScreenshotArea(api, sceneBounds, { elements, files });
    // ClipboardItem accepts a promised Blob, so the privileged write begins
    // synchronously inside the pointer-up gesture while rendering continues.
    const clipboardWrite = beginPngClipboardWrite(rendered.then((capture) => capture.blob));

    void (async () => {
      try {
        const capture = await rendered;
        if (!isCurrentSceneOperation(operation)) return;
        const item: StoredScreenshot = {
          id: createLocalId(),
          createdAt: Date.now(),
          blob: capture.blob,
          width: capture.width,
          height: capture.height,
          sceneWidth: capture.sceneWidth,
          sceneHeight: capture.sceneHeight,
        };
        await persistScreenshots((current) => addScreenshotToLibrary(current, item));
        if (isCurrentSceneOperation(operation)) {
          api.setToast({ message: clipboardCaptureToast(await clipboardWrite) });
        }
      } catch (error) {
        if (isCurrentSceneOperation(operation) && !isAbortLikeError(error)) {
          setErrorMessage(`Area screenshot failed: ${error instanceof Error ? error.message : String(error)}`);
        }
      } finally {
        if (
          screenshotBusyOwnerRef.current === screenshotBusyOwner
          && sceneOperationBusyRef.current.delete(operation)
        ) {
          if (sceneOperationBusyRef.current.size === 0) setBusyMessage(null);
          setIsScreenshotBusy(false);
        }
        finishSceneOperation(operation);
      }
    })();
  }, [api, beginSceneOperation, cancelScreenshotCapture, finishSceneOperation, isCurrentSceneOperation, persistScreenshots]);

  const insertScreenshot = useCallback(async (
    item: StoredScreenshot,
    viewportPoint?: { clientX: number; clientY: number },
  ) => {
    if (!api) return;
    const operation = beginSceneOperation();
    if (!operation) return;
    try {
      const dataURL = await pngBlobToDataUrl(item.blob);
      if (!isCurrentSceneOperation(operation)) return;
      const appState = api.getAppState();
      const activeScene = currentSceneRef.current;
      let center: { x: number; y: number };
      if (viewportPoint) {
        center = viewportCoordsToSceneCoords(viewportPoint, appState);
      } else if (activeScene?.pdfPage) {
        const display = getPdfPageDisplayGeometry(activeScene.pdfPage);
        const background = api.getSceneElements().find(
          (element) => element.id === activeScene.pdfPage?.backgroundElementId,
        );
        center = background
          ? { x: background.x + background.width / 2, y: background.y + background.height / 2 }
          : { x: display.width / 2, y: display.height / 2 };
      } else {
        center = viewportCoordsToSceneCoords({
          clientX: appState.offsetLeft + appState.width / 2,
          clientY: appState.offsetTop + appState.height / 2,
        }, appState);
      }

      const fileId = createLocalId() as FileId;
      const imageId = createLocalId();
      const file: BinaryFileData = {
        id: fileId,
        mimeType: "image/png",
        dataURL,
        created: Date.now(),
      };
      const [image] = convertToExcalidrawElements([{
        id: imageId,
        type: "image",
        x: center.x - item.sceneWidth / 2,
        y: center.y - item.sceneHeight / 2,
        width: item.sceneWidth,
        height: item.sceneHeight,
        fileId,
        status: "saved",
        strokeColor: "transparent",
        backgroundColor: "transparent",
      }], { regenerateIds: false });
      if (!isCurrentSceneOperation(operation)) return;
      const elements = [...api.getSceneElementsIncludingDeleted(), image];
      addCheckedImageFiles([file], elements);
      api.setActiveTool({ type: "selection" });
      api.updateScene({
        elements,
        appState: replacementSelection([image.id]),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      api.setToast({ message: viewportPoint ? "Screenshot placed on the canvas." : "Screenshot inserted at the center." });
    } catch (error) {
      if (isCurrentSceneOperation(operation) && !isAbortLikeError(error)) {
        setErrorMessage(`Screenshot could not be inserted: ${error instanceof Error ? error.message : String(error)}`);
      }
    } finally {
      finishSceneOperation(operation);
    }
  }, [addCheckedImageFiles, api, beginSceneOperation, finishSceneOperation, isCurrentSceneOperation]);

  const copyScreenshot = useCallback((item: StoredScreenshot) => {
    const write = beginPngClipboardWrite(Promise.resolve(item.blob));
    void write.then((result) => {
      api?.setToast({
        message: result === "success"
          ? "Screenshot copied to the clipboard."
          : result === "denied"
            ? "Clipboard permission was denied."
            : result === "unsupported"
              ? "Image clipboard access is unavailable in this browser."
              : "The screenshot could not be copied.",
      });
    });
  }, [api]);

  const downloadScreenshot = useCallback((item: StoredScreenshot) => {
    downloadBlob(item.blob, screenshotDownloadName(item.createdAt));
  }, []);

  const deleteScreenshot = useCallback((item: StoredScreenshot) => {
    const screenshotBusyOwner = ++screenshotBusyOwnerRef.current;
    setIsScreenshotBusy(true);
    void persistScreenshots((current) => current.filter((candidate) => candidate.id !== item.id))
      .then(() => api?.setToast({ message: "Screenshot deleted." }))
      .catch((error) => {
        if (sceneOperationMountedRef.current) {
          setErrorMessage(`Screenshot could not be deleted: ${error instanceof Error ? error.message : String(error)}`);
        }
      })
      .finally(() => {
        if (screenshotBusyOwnerRef.current === screenshotBusyOwner) setIsScreenshotBusy(false);
      });
  }, [api, persistScreenshots]);

  const insertDroppedLocalImage = useCallback(async (
    file: File,
    viewportPoint: { clientX: number; clientY: number },
    imageMimeHint?: LocalDropImageMime,
    customData?: Record<string, unknown>,
    calculatorDrop?: { signal: AbortSignal; isCurrent(): boolean; viewportSize: { width: number; height: number } },
  ): Promise<boolean> => {
    if (!api) return false;
    const operation = beginSceneOperation();
    if (!operation) return false;
    const cancelCalculatorDrop = () => operation.controller.abort();
    calculatorDrop?.signal.addEventListener("abort", cancelCalculatorDrop, { once: true });
    try {
      if (calculatorDrop && (calculatorDrop.signal.aborted || !calculatorDrop.isCurrent())) return false;
      // The wrapper owns every file drop from the first read through insert.
      const imageMime = imageMimeHint || await guessLocalDropImageMime(file);
      if (!imageMime) {
        throw new Error("PatterDraw supports PNG, JPEG, GIF, WebP, and safe SVG images.");
      }
      const canonicalFile = canonicalLocalDropImageFile(file, imageMime);
      const info = await inspectLocalImageBlob(canonicalFile, operation.signal);
      let persistedBlob: Blob = file;
      let persistedMime = info.mimeType;
      let width = info.width;
      let height = info.height;
      const edgeScale = Math.min(1, MAX_EXCALIDRAW_CLIPBOARD_IMAGE_EDGE / width, MAX_EXCALIDRAW_CLIPBOARD_IMAGE_EDGE / height);
      if (info.mimeType === "image/svg+xml") {
        width *= edgeScale;
        height *= edgeScale;
        persistedBlob = await stripExcalidrawSvgSceneMetadata(canonicalFile, operation.signal);
      } else {
        // Decode even small photos before publishing. Use the oriented
        // dimensions for both the saved file and its canvas placement.
        const prepared = await rasterizeLocalImageForInsertion(
          canonicalFile, width * edgeScale, height * edgeScale, operation.signal, info,
        );
        persistedBlob = prepared.blob;
        width = prepared.width;
        height = prepared.height;
        if (persistedBlob.type === "image/png") {
          const limited = await downsamplePngToByteLimit(
            persistedBlob, width, height,
            (source, w, h) => rasterizeLocalPngForInsertion(source, w, h, operation.signal),
          );
          persistedBlob = limited.blob;
          width = limited.width;
          height = limited.height;
          persistedMime = "image/png";
        } else if (persistedBlob.type !== info.mimeType || persistedBlob.size > MAX_EXCALIDRAW_CLIPBOARD_IMAGE_BYTES) {
          throw new Error("The image could not be resized within the 4 MB limit.");
        }
      }
      const persistedFile = new File([persistedBlob], canonicalFile.name, {
        type: persistedMime,
        lastModified: canonicalFile.lastModified,
      });
      const fileIdValue = await generateSafeLocalImageFileId(persistedFile, operation.signal);
      const dataURL = await getDataURL(persistedBlob);
      if (!isCurrentSceneOperation(operation) || (calculatorDrop && (calculatorDrop.signal.aborted || !calculatorDrop.isCurrent()))) return false;
      const appState = api.getAppState();
      const center = viewportCoordsToSceneCoords(viewportPoint, appState);
      // Preserve the captured LCD's visible size at any board zoom. The PNG
      // retains its high-resolution pixels; only scene geometry is scaled.
      const sceneWidth = calculatorDrop ? calculatorDrop.viewportSize.width / appState.zoom.value : width;
      const sceneHeight = calculatorDrop ? calculatorDrop.viewportSize.height / appState.zoom.value : height;
      const fileId = fileIdValue as FileId;
      const imageId = createLocalId();
      const binaryFile: BinaryFileData = {
        id: fileId,
        mimeType: persistedMime,
        dataURL,
        created: Date.now(),
      };
      const [image] = convertToExcalidrawElements([{
        id: imageId,
        type: "image",
        x: center.x - sceneWidth / 2,
        y: center.y - sceneHeight / 2,
        width: sceneWidth,
        height: sceneHeight,
        fileId,
        status: "saved",
        strokeColor: "transparent",
        backgroundColor: "transparent",
        ...(customData ? { customData } : {}),
      }], { regenerateIds: false });
      const elements = [...api.getSceneElementsIncludingDeleted(), image];
      addCheckedImageFiles([binaryFile], elements);
      api.setActiveTool({ type: "selection" });
      api.updateScene({
        elements,
        appState: replacementSelection([image.id]),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
      return true;
    } catch (error) {
      if (isCurrentSceneOperation(operation) && !isAbortLikeError(error)) {
        setErrorMessage(`Image could not be inserted: ${error instanceof Error ? error.message : String(error)}`);
      }
      return false;
    } finally {
      calculatorDrop?.signal.removeEventListener("abort", cancelCalculatorDrop);
      finishSceneOperation(operation);
    }
  }, [addCheckedImageFiles, api, beginSceneOperation, finishSceneOperation, isCurrentSceneOperation]);

  const beginCalculatorScreenDrag = useCallback((): CalculatorScreenDragSession | null => {
    if (!api || !featurePreferencesRef.current.mathTools) return null;
    const operation = beginSceneOperation();
    if (!operation) return null;
    const canDrop = (point: { clientX: number; clientY: number }) => {
      if (!isCurrentSceneOperation(operation)) return false;
      const target = document.elementFromPoint(point.clientX, point.clientY);
      return target instanceof HTMLCanvasElement
        && target.matches("canvas.excalidraw__canvas.interactive")
        && Boolean(editorHostRef.current?.contains(target));
    };
    return {
      signal: operation.signal,
      canDrop,
      cancel: () => { operation.controller.abort(); finishSceneOperation(operation); },
      drop: (image, point, signal) => {
        if (!canDrop(point) || signal.aborted) return Promise.resolve(false);
        return insertDroppedLocalImage(new File([image.blob], "calculator-screen.png", { type: "image/png" }),
          point, "image/png", undefined, {
            signal, isCurrent: () => isCurrentSceneOperation(operation),
            viewportSize: { width: image.width, height: image.height },
          });
      },
    };
  }, [api, beginSceneOperation, finishSceneOperation, insertDroppedLocalImage, isCurrentSceneOperation]);

  const insertGeoGonSvg = useCallback(async (rawSvg: string): Promise<boolean> => {
    const svg = geoGonSvgFromClipboardText(rawSvg);
    if (!svg || !api) {
      setErrorMessage("GeoGon returned a vector image that PatterDraw could not verify.");
      return false;
    }
    setErrorMessage(null);
    const appState = api.getAppState();
    const inserted = await insertDroppedLocalImage(
      new File([svg], "3DGeoGon-diagram.svg", { type: "image/svg+xml" }),
      {
        clientX: appState.offsetLeft + appState.width / 2,
        clientY: appState.offsetTop + appState.height / 2,
      },
      "image/svg+xml",
      { classroomGeoGon: { transfer: "svg", version: 1 } },
    );
    if (inserted) {
      focusAfterMathToolsRef.current = "editor";
      setIsGeoGonOpen(false);
      api.setToast({ message: "3D GeoGon diagram inserted." });
    }
    return inserted;
  }, [api, insertDroppedLocalImage]);

  const importDroppedLibrary = useCallback(async (file: File) => {
    if (!api) return;
    const operation = beginSceneOperation();
    if (!operation) return;
    setErrorMessage(null);
    try {
      const safe = await loadSafeLibraryFromBlob(file);
      if (!isCurrentSceneOperation(operation)) return;
      await api.updateLibrary({
        libraryItems: safe,
        merge: true,
        openLibraryMenu: true,
      });
    } catch (error) {
      if (!isCurrentSceneOperation(operation)) return;
      setErrorMessage(`Personal library could not be imported: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      finishSceneOperation(operation);
    }
  }, [api, beginSceneOperation, finishSceneOperation, isCurrentSceneOperation]);

  const projectDropGenerationRef = useRef(0);
  const handleEditorDropCapture = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    const dataTransferTypes = Array.from(event.dataTransfer.types);
    const hasScreenshotDragType = dataTransferTypes.includes(SCREENSHOT_DRAG_MIME);
    const file = event.dataTransfer.files?.[0];
    const allowNativeLibraryDrop = shouldAllowNativePersonalLibraryCanvasDrop(
      nativePersonalLibraryDragRef.current,
      dataTransferTypes,
      !!file,
    );
    nativePersonalLibraryDragRef.current = false;
    if (allowNativeLibraryDrop) return;
    if (hasScreenshotDragType) {
      const screenshotId = event.dataTransfer.getData(SCREENSHOT_DRAG_MIME);
      const screenshot = screenshotsRef.current.find((item) => item.id === screenshotId);
      if (screenshot) {
        event.preventDefault();
        event.stopPropagation();
        event.dataTransfer.dropEffect = "copy";
        if (!(event.target instanceof Element && event.target.closest(".default-sidebar"))) {
          void insertScreenshot(screenshot, { clientX: event.clientX, clientY: event.clientY });
        }
        return;
      }
    }
    // A screenshot-library drag normally carries only its custom ID and is
    // handled by the bubbling handler below. If files are also present, keep
    // this capture boundary authoritative so Excalidraw cannot inspect a
    // scene-bearing image before the wrapper preflights it.
    if (!file) {
      const libraryPayload = event.dataTransfer.getData(EXCALIDRAW_LIBRARY_MIME);
      if (!libraryPayload) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = "copy";
      const libraryFile = new File(
        [libraryPayload],
        "dropped-library.excalidrawlib",
        { type: EXCALIDRAW_LIBRARY_MIME },
      );
      void importDroppedLibrary(libraryFile);
      return;
    }

    // Even a declared JPEG or WebP goes through the scene guard. Native
    // file normalization otherwise awaits a read before capturing the page.
    const name = file.name.toLowerCase();
    const isLibrary = name.endsWith(".excalidrawlib")
      || file.type === EXCALIDRAW_LIBRARY_MIME;
    const isProjectFile = name.endsWith(".patterdraw")
      || name.endsWith(".canvasclassroom")
      || name.endsWith(".excalidraw")
      || name.endsWith(".pdf")
      || file.type === "application/vnd.excalidraw+json"
      || file.type === "application/pdf";
    const isUnownedJson = name.endsWith(".json") || file.type === "application/json";
    const viewportPoint = { clientX: event.clientX, clientY: event.clientY };
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = "copy";
    // Sniffing is already asynchronous. Bind the drop to its original class
    // and page before reading even the first bytes of the file.
    const operation = beginSceneOperation();
    if (!operation) return;
    const fileGeneration = fileOpenGenerationRef.current;
    const projectDrop = isProjectFile ? ++projectDropGenerationRef.current : null;
    const current = () => isCurrentSceneOperation(operation)
      && fileGeneration === fileOpenGenerationRef.current
      && (projectDrop === null || projectDrop === projectDropGenerationRef.current);
    void (async () => {
      let imageMime: LocalDropImageMime | null = null;
      try {
        imageMime = await guessLocalDropImageMime(file);
      } catch {
        // Keep the drop owned by the wrapper even if a hostile/invalid File
        // cannot be sniffed. Known project/library routes still get their
        // normal parser below; unknown data receives a safe rejection.
      }
      if (!current()) return;
      if (imageMime) {
        await insertDroppedLocalImage(file, {
          ...viewportPoint,
        }, imageMime);
      } else if (isLibrary) {
        await importDroppedLibrary(file);
      } else if (isProjectFile) {
        await handleFile(file);
      } else if (isUnownedJson) {
        api?.setToast({ message: "Use Open for a supported PatterDraw or Excalidraw project file." });
      } else if (hasScreenshotDragType || file.type.trim() === "" || file.type.toLowerCase().startsWith("image/")) {
        api?.setToast({ message: "PatterDraw supports PNG, JPEG, GIF, WebP, and safe SVG images." });
      } else {
        api?.setToast({ message: "This file type cannot be placed on the canvas." });
      }
    })().catch((error) => {
      if (current()) api?.setToast({ message: error instanceof Error ? error.message : String(error) });
    }).finally(() => finishSceneOperation(operation));
  }, [api, beginSceneOperation, finishSceneOperation, handleFile, importDroppedLibrary, insertDroppedLocalImage, insertScreenshot, isCurrentSceneOperation]);

  const handleEditorDragStartCapture = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    nativePersonalLibraryDragRef.current = !!target?.closest(
      ".layer-ui__library .library-unit__dragger",
    );
  }, []);

  const handleEditorDragEndCapture = useCallback(() => {
    nativePersonalLibraryDragRef.current = false;
  }, []);

  const screenshotIdFromTransfer = useCallback((transfer: DataTransfer): string | null => {
    const types = Array.from(transfer.types);
    const hasCustomType = types.includes(SCREENSHOT_DRAG_MIME);
    const candidate = hasCustomType
      ? transfer.getData(SCREENSHOT_DRAG_MIME)
      : types.includes("text/plain")
        ? transfer.getData("text/plain")
        : "";
    if (!candidate) return null;
    return screenshotsRef.current.some((item) => item.id === candidate) ? candidate : null;
  }, []);

  const handleScreenshotDragOver = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    if (!screenshotIdFromTransfer(event.dataTransfer)) return;
    if (event.target instanceof Element && event.target.closest(".default-sidebar")) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }, [screenshotIdFromTransfer]);

  const handleScreenshotDrop = useCallback((event: ReactDragEvent<HTMLDivElement>) => {
    const screenshotId = screenshotIdFromTransfer(event.dataTransfer);
    if (!screenshotId) return;
    if (event.target instanceof Element && event.target.closest(".default-sidebar")) return;
    event.preventDefault();
    event.stopPropagation();
    const item = screenshotsRef.current.find((candidate) => candidate.id === screenshotId);
    if (item) void insertScreenshot(item, { clientX: event.clientX, clientY: event.clientY });
  }, [insertScreenshot, screenshotIdFromTransfer]);

  useEffect(() => {
    if (workspaceMode !== "pdf" || presentation || pageIndex < 0) return;
    const navigatePdfWithArrowKeys = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented
        || event.altKey
        || event.ctrlKey
        || event.metaKey
        || hasVisibleModalSurface()
        || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
      ) return;
      if (isEditableKeyboardTarget(event.target)) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest(
        'button, [role="dialog"], [role="menu"], [role="listbox"], [role="separator"], .busy-overlay',
      )) return;
      const nextIndex = pageIndex + (event.key === "ArrowLeft" ? -1 : 1);
      const nextPage = pdfScenes[nextIndex];
      if (!nextPage) return;
      event.preventDefault();
      rememberCurrentPdfZoom();
      openScene(nextPage.id);
    };
    window.addEventListener("keydown", navigatePdfWithArrowKeys, true);
    return () => window.removeEventListener("keydown", navigatePdfWithArrowKeys, true);
  }, [openScene, pageIndex, pdfScenes, presentation, rememberCurrentPdfZoom, workspaceMode]);

  useEffect(() => {
    if (!api || workspaceMode !== "pdf" || !currentScene?.pdfPage) return;
    let refreshFrame = 0;
    let centerFrame = 0;
    const centerPage = () => {
      window.cancelAnimationFrame(refreshFrame);
      window.cancelAnimationFrame(centerFrame);
      refreshFrame = window.requestAnimationFrame(() => {
        api.refresh();
        centerFrame = window.requestAnimationFrame(() => {
          const background = api.getSceneElements().find(
            (element) => element.id === currentScene.pdfPage?.backgroundElementId,
          );
          if (!background) return;
          const rememberedZoom = pdfSharedZoomRef.current;
          if (rememberedZoom === null) {
            api.scrollToContent(background, { animate: false });
            pdfSharedZoomRef.current = normalizeSharedPdfZoom(api.getAppState().zoom.value);
            return;
          }
          const appState = api.getAppState();
          const viewport = centeredPdfViewport(
            background,
            appState.width,
            appState.height,
            rememberedZoom,
          );
          api.updateScene({
            appState: {
              scrollX: viewport.scrollX,
              scrollY: viewport.scrollY,
              zoom: { value: viewport.zoom as AppState["zoom"]["value"] },
            },
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        });
      });
    };
    centerPage();
    const observedHost = editorHostRef.current;
    const resizeObserver = typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver(centerPage);
    if (observedHost) resizeObserver?.observe(observedHost);
    window.addEventListener("resize", centerPage);
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", centerPage);
      window.cancelAnimationFrame(refreshFrame);
      window.cancelAnimationFrame(centerFrame);
    };
  }, [
    api,
    currentScene?.id,
    currentScene?.pdfPage?.backgroundElementId,
    currentScene?.pdfPage?.viewRotation,
    isNavigationVisible,
    isPdfRailVisible,
    pdfRailWidth,
    workspaceMode,
  ]);

  const changeWorkspaceMode = useCallback((mode: WorkspaceMode) => {
    pendingProjectSearchTargetRef.current = null;
    if (mode !== "slides") {
      pendingSlideFrameActionRef.current = null;
      pendingSlideRotationActionRef.current = null;
      setSlideRotationTargetId(null);
    }
    if (mode === "slides") {
      setIsSlideRailVisible(true);
      setActiveSlideId((current) => {
        if (project?.slideOrder.some((slide) => slide.id === current)) return current;
        return project?.slideOrder.find((slide) => slide.sceneId === project.activeSceneId)?.id
          || project?.slideOrder[0]?.id
          || null;
      });
    }
    if (mode !== "pdf") {
      if (mode === "board") api?.setActiveTool({ type: "selection" });
      if (!project) {
        setWorkspaceMode(mode);
        return;
      }
      // Board mode may be entered directly from a PDF-only project. Capture
      // the outgoing live scene before creating the replacement blank board;
      // its debounced onChange may still be waiting in Excalidraw.
      const currentProject = commitLiveScenePersistence(
        hydratedSceneIdRef.current
          || activeSceneIdRef.current
          || projectRef.current?.activeSceneId
          || project.activeSceneId,
      ) || project;
      setWorkspaceMode(mode);
      const targetSceneId = boardSceneId(currentProject);
      if (targetSceneId === currentProject.activeSceneId) return;
      if (targetSceneId) {
        openScene(targetSceneId);
        return;
      }
      const blank = createBlankProject();
      const scene = blank.scenes[blank.activeSceneId];
      pendingFrameIdRef.current = null;
      pendingCreatedFrameIdRef.current = null;
      beginSceneHydration();
      const nextProject = {
        ...currentProject,
        updatedAt: nowIso(),
        activeSceneId: scene.id,
        scenes: { ...currentProject.scenes, [scene.id]: scene },
      };
      projectRef.current = nextProject;
      activeSceneIdRef.current = nextProject.activeSceneId;
      setProject(nextProject);
      return;
    }
    if (!project || !pdfScenes.length) return;
    setWorkspaceMode("pdf");
    if (!currentScene?.pdfPage) {
      const lastPage = activeClass?.projectId === project.id
        ? pdfScenes.find((scene) => scene.id === project.lastPdfSceneId) : undefined;
      openScene((lastPage ?? pdfScenes[0]).id);
    }
  }, [
    activeClass,
    api,
    beginSceneHydration,
    commitLiveScenePersistence,
    currentScene?.pdfPage,
    openScene,
    pdfScenes,
    project,
  ]);

  useEffect(() => {
    if (presentation && !featurePreferences.slides) stopPresentation();
    const hiddenActiveMode = (workspaceMode === "slides" && !featurePreferences.slides)
      || (workspaceMode === "pdf" && !featurePreferences.pdf);
    if (hiddenActiveMode) changeWorkspaceMode("board");
  }, [
    changeWorkspaceMode,
    featurePreferences.pdf,
    featurePreferences.slides,
    presentation,
    stopPresentation,
    workspaceMode,
  ]);

  const beginSlideFrameAction = useCallback((action: SlideFrameAction) => {
    if (!api || !project) return;
    setIsSlideRailVisible(true);
    // A PDF-only project needs a new blank board before a slide can be
    // created. Capture the current PDF scene synchronously so its latest
    // annotation is part of the project before the scene map changes.
    const currentProject = commitLiveScenePersistence(
      hydratedSceneIdRef.current
        || activeSceneIdRef.current
        || projectRef.current?.activeSceneId
        || project.activeSceneId,
    ) || project;
    const targetSceneId = boardSceneId(currentProject);

    if (!targetSceneId) {
      setWorkspaceMode("slides");
      const blank = createBlankProject();
      const scene = blank.scenes[blank.activeSceneId];
      pendingFrameIdRef.current = null;
      pendingCreatedFrameIdRef.current = null;
      pendingSlideFrameActionRef.current = { action, sceneId: scene.id };
      beginSceneHydration();
      const nextProject = {
        ...currentProject,
        updatedAt: nowIso(),
        activeSceneId: scene.id,
        scenes: { ...currentProject.scenes, [scene.id]: scene },
      };
      projectRef.current = nextProject;
      activeSceneIdRef.current = nextProject.activeSceneId;
      setProject(nextProject);
      return;
    }
    setWorkspaceMode("slides");
    if (targetSceneId !== currentProject.activeSceneId) {
      pendingSlideFrameActionRef.current = { action, sceneId: targetSceneId };
      openScene(targetSceneId);
      return;
    }
    if (switchingSceneRef.current) {
      const pendingAction = { action, sceneId: targetSceneId };
      pendingSlideFrameActionRef.current = pendingAction;
      if (
        sceneHydrationOuterFrameRef.current === null
        && sceneHydrationInnerFrameRef.current === null
      ) {
        const runWhenStable = (remainingFrames: number) => {
          if (pendingSlideFrameActionRef.current !== pendingAction) return;
          if (
            activeSceneIdRef.current !== targetSceneId
            || !featurePreferencesRef.current.slides
          ) {
            pendingSlideFrameActionRef.current = null;
            return;
          }
          if (switchingSceneRef.current && remainingFrames > 0) {
            window.requestAnimationFrame(() => runWhenStable(remainingFrames - 1));
            return;
          }
          pendingSlideFrameActionRef.current = null;
          if (!switchingSceneRef.current) runSlideFrameAction(action);
        };
        window.requestAnimationFrame(() => runWhenStable(3));
      }
      return;
    }
    runSlideFrameAction(action);
  }, [
    api,
    beginSceneHydration,
    commitLiveScenePersistence,
    openScene,
    project,
    runSlideFrameAction,
  ]);

  const addSlide = useCallback(() => {
    if (!project) return;
    beginSlideFrameAction({
      kind: "add",
      frameId: createLocalId(),
      title: `Slide ${project.slideOrder.length + 1}`,
    });
  }, [beginSlideFrameAction, project]);

  const toggleSlideFrameDrawing = useCallback(() => {
    if (!api || !project) return;
    if (slideFrameDrawingActiveRef.current) {
      slideFrameDrawingActiveRef.current = false;
      setIsSlideFrameDrawingActive(false);
      pendingSlideFrameActionRef.current = null;
      slideFrameGestureRef.current = null;
      if (frameDragPreviewRef.current) frameDragPreviewRef.current.hidden = true;
      api.setActiveTool({ type: "selection" });
      api.updateFrameRendering({ enabled: true, outline: true, name: true, clip: false });
      return;
    }
    slideFrameDrawingActiveRef.current = true;
    setIsSlideFrameDrawingActive(true);
    beginSlideFrameAction({ kind: "draw" });
  }, [api, beginSlideFrameAction, project]);

  const toggleSlideQuickDraw = useCallback(() => {
    const current = projectRef.current;
    if (!current) return;
    const enabled = current.slideQuickDrawEnabled !== true;
    const next = {
      ...current,
      updatedAt: nowIso(),
      slideQuickDrawEnabled: enabled,
    };
    slideQuickDrawEnabledRef.current = enabled;
    projectRef.current = next;
    setProject(next);
    if (!enabled && slideFrameDrawingActiveRef.current) stopSlideFrameDrawing();
  }, [stopSlideFrameDrawing]);

  const toggleSlideFrames = useCallback(() => {
    if (!api) return;
    const visible = !api.getAppState().frameRendering.enabled;
    slideFramesVisibleRef.current = visible;
    api.updateFrameRendering({ enabled: visible, clip: false });
    if (!visible) {
      api.updateScene({
        appState: {
          selectedElementIds: {},
          selectedGroupIds: {},
          editingFrame: null,
        },
        captureUpdate: CaptureUpdateAction.NEVER,
      });
    }
    setAreSlideFramesVisible(visible);
    setProject((current) => current ? {
      ...current,
      updatedAt: nowIso(),
      slideFramesVisible: visible,
    } : current);
  }, [api]);

  const setSlideFrameAspectRatio = useCallback((aspectRatio: SlideFrameAspectRatio) => {
    slideFrameAspectRatioRef.current = aspectRatio;
    setProject((current) => current ? {
      ...current,
      updatedAt: nowIso(),
      slideFrameAspectRatio: aspectRatio,
      slideWidescreenFrames: undefined,
    } : current);
    if (slideFrameDrawingActiveRef.current && api) activateSlideFrameTool(api, aspectRatio);
  }, [api]);

  const toggleSlideMorph = useCallback(() => {
    setProject((current) => current ? {
      ...current,
      updatedAt: nowIso(),
      slideMorphEnabled: current.slideMorphEnabled !== true,
    } : current);
  }, []);

  const setSlideMorphDuration = useCallback((durationMs: number) => {
    setProject((current) => current ? {
      ...current,
      updatedAt: nowIso(),
      slideMorphDurationMs: normalizeSlideMorphDurationMs(durationMs),
    } : current);
  }, []);

  const deleteSlide = useCallback((slide: ClassroomSlide) => {
    if (!api || !project) return;
    if (!window.confirm(`Delete ${slide.title}? The frame will be removed, but its board content will stay.`)) return;

    // A keyboard/programmatic activation can reach this callback before the
    // global pointerup/keyup autosave boundary. Commit first because the frame
    // is deleted from stored scene data below while its content must survive.
    const currentProject = commitLiveScenePersistence(slide.sceneId);
    if (!currentProject) return;

    const slideIndex = currentProject.slideOrder.findIndex((candidate) => candidate.id === slide.id);
    const remainingSlides = removeSlide(currentProject.slideOrder, slide.id);
    const nextSlide = remainingSlides[Math.min(slideIndex, remainingSlides.length - 1)] || null;
    const deletingActiveSlide = activeSlideId === slide.id;
    const isActiveScene = slide.sceneId === activeSceneIdRef.current;
    const ownsSuppression = isActiveScene && !switchingSceneRef.current;
    const suppressionGeneration = sceneHydrationGenerationRef.current;

    if (isActiveScene) {
      if (ownsSuppression) switchingSceneRef.current = true;
      const activeSceneElements = syncSlideFrameNames(
        deleteSlideBoundary(api.getSceneElements(), slide.frameId),
        remainingSlides,
      );
      api.updateScene({
        elements: activeSceneElements,
        ...(deletingActiveSlide ? {
          appState: {
            selectedElementIds: {},
            selectedGroupIds: {},
            editingFrame: null,
          },
        } : {}),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    }

    setProject((current) => {
      if (!current?.scenes[slide.sceneId]) return current;
      const scenes = Object.fromEntries(Object.entries(current.scenes).map(([sceneId, scene]) => {
        const source = scene.elements as unknown as readonly ExcalidrawElement[];
        const withoutBoundary = sceneId === slide.sceneId
          ? deleteSlideBoundary(source, slide.frameId)
          : source;
        const elements = syncSlideFrameNames(withoutBoundary, remainingSlides);
        return [sceneId, { ...scene, elements: elements as unknown as readonly Record<string, unknown>[] }];
      }));
      return {
        ...current,
        updatedAt: nowIso(),
        scenes,
        slideOrder: remainingSlides,
      };
    });
    if (deletingActiveSlide) setActiveSlideId(nextSlide?.id || null);
    api.setToast({ message: "Slide deleted. Its content is still on the board." });
    window.requestAnimationFrame(() => {
      if (ownsSuppression) {
        if (sceneHydrationGenerationRef.current !== suppressionGeneration) return;
        switchingSceneRef.current = false;
      }
      if (deletingActiveSlide && nextSlide) {
        openSlide(nextSlide);
        return;
      }
    });
  }, [activeSlideId, api, commitLiveScenePersistence, openSlide, project]);

  const reorderSlides = useCallback((slideId: string, targetId: string) => {
    const currentProject = projectRef.current;
    if (!currentProject) return;
    const slideOrder = moveSlide(currentProject.slideOrder, slideId, targetId);
    const updatedAt = nowIso();
    const projectWithSlideOrder = (source: ClassroomProject): ClassroomProject => {
      const scenes = Object.fromEntries(Object.entries(source.scenes).map(([sceneId, scene]) => {
        const elements = syncSlideFrameNames(
          scene.elements as unknown as readonly ExcalidrawElement[],
          slideOrder,
        );
        return [sceneId, { ...scene, elements: elements as unknown as readonly Record<string, unknown>[] }];
      }));
      return { ...source, updatedAt, scenes, slideOrder };
    };
    projectRef.current = projectWithSlideOrder(currentProject);
    const activeSceneId = activeSceneIdRef.current;
    if (api && activeSceneId) {
      const currentElements = api.getSceneElements();
      const namedElements = syncSlideFrameNames(currentElements, slideOrder);
      if (namedElements !== currentElements) {
        api.updateScene({ elements: namedElements, captureUpdate: CaptureUpdateAction.NEVER });
      }
    }
    setProject((current) => {
      if (!current) return current;
      const next = projectWithSlideOrder(current);
      projectRef.current = next;
      return next;
    });
  }, [api]);

  const reorderPdfPage = useCallback((movingId: string, targetId: string, edge: PdfPageDropEdge) => {
    setProject((current) => current ? {
      ...current,
      updatedAt: nowIso(),
      pdfPageOrder: movePdfPage(reconcilePdfPageOrder(current), movingId, targetId, edge),
    } : current);
  }, []);

  const shiftPdfPagePosition = useCallback((sceneId: string, direction: -1 | 1) => {
    setProject((current) => current ? {
      ...current,
      updatedAt: nowIso(),
      pdfPageOrder: shiftPdfPage(reconcilePdfPageOrder(current), sceneId, direction),
    } : current);
  }, []);

  const requestPdfAnnotationClear = useCallback((sceneId: string) => {
    try {
      abortSceneOperations(true);
      cancelFileOpenOperations(true);
      const currentProject = commitLiveScenePersistence(sceneId, true);
      const scene = currentProject?.scenes[sceneId];
      if (!currentProject || !scene?.pdfPage) {
        throw new Error("The selected PDF page no longer exists.");
      }
      const summaries = pdfAnnotationScopeSummaries(currentProject, sceneId);
      setErrorMessage(null);
      setPendingPdfAnnotationClear({
        projectId: currentProject.id,
        sceneId,
        summaries,
        sourceName: scene.pdfPage.sourceName
          || currentProject.pdfDocuments[scene.pdfPage.documentId]?.name,
      });
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [abortSceneOperations, cancelFileOpenOperations, commitLiveScenePersistence]);

  const closePdfAnnotationClearDialog = useCallback(() => {
    setPendingPdfAnnotationClear(null);
  }, []);

  const confirmPdfAnnotationClear = useCallback((scope: PdfAnnotationClearScope) => {
    const pending = pendingPdfAnnotationClear;
    if (!pending) return;
    void (async () => {
      try {
      abortSceneOperations(true);
      cancelFileOpenOperations(true);
      const currentProject = commitLiveScenePersistence(pending.sceneId, true);
      if (!currentProject || currentProject.id !== pending.projectId) {
        throw new Error("The PDF document changed before annotations could be cleared.");
      }
      const operationFence = beginClassroomTimeAsyncOperation();
      if (!operationFence) return;
      const freshSummaries = pdfAnnotationScopeSummaries(currentProject, pending.sceneId);
      if (!pdfAnnotationSummaryMatches(pending.summaries[scope], freshSummaries[scope])) {
        const scene = currentProject.scenes[pending.sceneId];
        setPendingPdfAnnotationClear({
          ...pending,
          summaries: freshSummaries,
          sourceName: scene?.pdfPage?.sourceName
            || (scene?.pdfPage
              ? currentProject.pdfDocuments[scene.pdfPage.documentId]?.name
              : pending.sourceName),
        });
        setErrorMessage("Annotations changed while this dialog was open. Review the updated counts, then confirm again.");
        return;
      }
      setErrorMessage(null);
      const now = Date.now();
      const cleared = clearPdfAnnotations(currentProject, pending.sceneId, scope, {
        now,
        updatedAt: nowIso(),
      });
      const cancelledAlarmIdentities = removedClassroomTimeAlarmIdentities(
        currentProject,
        cleared.project,
      );
      const cancellationExpectation = removedClassroomTimeAlarmCancellationExpectation(
        currentProject,
        cleared.project,
      );
      let cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null = null;
      if (cancelledAlarmIdentities.length) {
        const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
          cancellationExpectation.jobs,
          cancellationExpectation.completedGenerations,
          cancellationExpectation.absentIdentities,
          now,
        );
        if (cancellation.status !== "persisted" || !cancellation.receipt) {
          throw new Error("Annotations could not be cleared because their alarms could not be cancelled durably.");
        }
        cancellationReceipt = cancellation.receipt;
      }
      if (!isCurrentClassroomTimeAsyncOperation(operationFence)) {
        if (cancelledAlarmIdentities.length) pauseUnauthorizedLiveClassroomTimeWidgets();
        setErrorMessage("Annotations changed while alarm cancellation was pending. Nothing was cleared; review the page and try again.");
        return;
      }
      // Replace an older reversible action only after every validation and
      // the new atomic clear have succeeded. A stale confirmation or failed
      // clear attempt must not consume the still-valid prior Undo.
      finalizePendingPdfUndo();
      const activeSceneId = activeSceneIdRef.current || cleared.project.activeSceneId;
      const activeScene = cleared.project.scenes[activeSceneId];
      const activeSceneWasCleared = cleared.transaction.affectedPageIds.includes(activeSceneId);
      const token = ++pdfUndoTokenRef.current;

      pendingProjectSearchTargetRef.current = null;
      projectRef.current = cleared.project;
      activeSceneIdRef.current = cleared.project.activeSceneId;
      pendingPdfUndoRef.current = {
        kind: "clear-annotations",
        token,
        transaction: cleared.transaction,
        cancelledAlarmIdentities,
        cancellationReceipt,
      };
      pdfUndoTimerRef.current = window.setTimeout(() => {
        if (pendingPdfUndoRef.current?.token === token) {
          finalizePendingPdfUndo();
        }
      }, Math.max(0, cleared.transaction.expiresAt - Date.now()));
      setPdfUndoToast({
        kind: "clear-annotations",
        token,
        annotationCount: cleared.summary.annotationCount,
        affectedPageCount: cleared.summary.affectedPageCount,
        expiresAt: cleared.transaction.expiresAt,
      });
      setPendingPdfAnnotationClear(null);
      setProject(cleared.project);
      if (activeSceneWasCleared && activeScene) loadSceneIntoEditor(activeScene);
      } catch (error) {
        setPendingPdfAnnotationClear(null);
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, [
    abortSceneOperations,
    beginClassroomTimeAsyncOperation,
    cancelFileOpenOperations,
    commitLiveScenePersistence,
    finalizePendingPdfUndo,
    isCurrentClassroomTimeAsyncOperation,
    loadSceneIntoEditor,
    pauseUnauthorizedLiveClassroomTimeWidgets,
    pendingPdfAnnotationClear,
  ]);

  const undoPendingPdfAction = useCallback(() => {
    const pending = pendingPdfUndoRef.current;
    if (!pending) return;
    const now = Date.now();
    if (now >= pending.transaction.expiresAt) {
      finalizePendingPdfUndo();
      return;
    }
    void (async () => {
      let undoPublished = false;
      let stagedUndoAlarmReceipt: ClassroomAlarmTransactionReceiptV1 | null = null;
      const rollbackStagedUndoAlarm = async (
        receipt: ClassroomAlarmTransactionReceiptV1,
      ) => {
        try {
          return await rollbackPreparedClassroomAlarmReceipts(
            [receipt],
            (_transactionReceipt, refreshedCancellationReceipt) => {
              if (
                pendingPdfUndoRef.current === pending
                && Date.now() < pending.transaction.expiresAt
              ) {
                pendingPdfUndoRef.current = {
                  ...pending,
                  cancellationReceipt: refreshedCancellationReceipt,
                };
              }
            },
          );
        } finally {
          if (stagedUndoAlarmReceipt?.transactionId === receipt.transactionId) {
            stagedUndoAlarmReceipt = null;
          }
        }
      };
      try {
      abortSceneOperations(true);
      cancelFileOpenOperations(true);
      const activeSceneId = activeSceneIdRef.current
        || projectRef.current?.activeSceneId
        || "";
      const currentProject = commitLiveScenePersistence(activeSceneId, true);
      if (!currentProject) throw new Error("The current project is unavailable.");
      const operationFence = beginClassroomTimeAsyncOperation();
      if (!operationFence) return;
      const undoIsCurrent = () => (
        pendingPdfUndoRef.current === pending
        && Date.now() < pending.transaction.expiresAt
        && isCurrentClassroomTimeAsyncOperation(operationFence)
      );
      if (pending.kind === "delete-page" || pending.kind === "delete-pages") {
        const isBatchDelete = pending.kind === "delete-pages";
        const restored = isBatchDelete
          ? undoPdfPageBatchDelete(
            currentProject,
            pdfBytesRef.current,
            pending.transaction,
            { now, updatedAt: nowIso() },
          )
          : undoPdfPageDelete(
            currentProject,
            pdfBytesRef.current,
            pending.transaction,
            { now, updatedAt: nowIso() },
          );
        if (getProjectContentSize(restored.project, restored.pdfBytes).totalBytes > MAX_PROJECT_BYTES) {
          setErrorMessage(
            `The deleted ${isBatchDelete ? "pages" : "page"} could not be restored because the project is now too large to save safely. Remove recently added content and try Undo again before it expires.`,
          );
          return;
        }
        measureLocalProjectRasterUsage(restored.project);
        const cancelledAlarmJobs = pending.cancellationReceipt?.cancelledJobs ?? [];
        if (cancelledAlarmJobs.length && pending.cancellationReceipt) {
          const alarmRestore = await stageCancelledClassroomAlarmReceipt(
            pending.cancellationReceipt,
            now,
          );
          if (alarmRestore.status !== "persisted" || !alarmRestore.receipt) {
            finalizePendingPdfUndo();
            setErrorMessage(`The deleted ${isBatchDelete ? "pages" : "page"} could not be restored because their alarms could not be restored durably.`);
            return;
          }
          stagedUndoAlarmReceipt = alarmRestore.receipt;
          trackPreparedClassroomAlarmReceipts([stagedUndoAlarmReceipt]);
        }
        if (!undoIsCurrent()) {
          if (stagedUndoAlarmReceipt) {
            if (!await rollbackStagedUndoAlarm(stagedUndoAlarmReceipt)) {
              finalizePendingPdfUndo();
              setErrorMessage("The deleted-page Undo expired because its staged alarm could not be rolled back durably.");
            }
          }
          return;
        }
        const restoredJobKeys = new Set(cancelledAlarmJobs.map((job) => (
          `${job.sourceProjectId}:${job.ownerId}:${job.target}`
        )));
        const restoredProject = pauseClassroomAlarmIdentitiesInProject(
          restored.project,
          pending.cancelledAlarmIdentities.filter((identity) => !restoredJobKeys.has(
            `${identity.sourceProjectId}:${identity.ownerId}:${identity.target}`,
          )),
          now,
        );
        const activeSceneWillChange = restoredProject.activeSceneId !== currentProject.activeSceneId;
        finalizePendingPdfUndo();
        setErrorMessage(null);
        pendingProjectSearchTargetRef.current = null;
        if (activeSceneWillChange) beginSceneHydration();
        pdfBytesRef.current = restored.pdfBytes;
        projectRef.current = restoredProject;
        activeSceneIdRef.current = restoredProject.activeSceneId;
        setPdfBytes(restored.pdfBytes);
        setProject(restoredProject);
        setWorkspaceMode("pdf");
        undoPublished = true;
        if (
          stagedUndoAlarmReceipt
          && !await activatePublishedClassroomAlarmReceipts([stagedUndoAlarmReceipt])
        ) {
          setErrorMessage(`The ${isBatchDelete ? "pages were" : "page was"} restored, but their classroom timers were paused because alarm activation failed.`);
        }
        stagedUndoAlarmReceipt = null;
        return;
      }
      const restored = undoPdfAnnotationClear(currentProject, pending.transaction, {
        now,
        updatedAt: nowIso(),
      });
      const activeSceneWasRestored = restored.affectedPageIds.includes(activeSceneId);

      if (!pdfAnnotationUndoFitsContentBudget(restored.project, pdfBytesRef.current)) {
        setErrorMessage(
          "Annotations could not be restored because the project is now too large to save safely. Remove recently added content and try Undo again before it expires.",
        );
        return;
      }
      measureLocalProjectRasterUsage(restored.project);

      const cancelledAlarmJobs = pending.cancellationReceipt?.cancelledJobs ?? [];
      if (cancelledAlarmJobs.length && pending.cancellationReceipt) {
        const alarmRestore = await stageCancelledClassroomAlarmReceipt(
          pending.cancellationReceipt,
          now,
        );
        if (alarmRestore.status !== "persisted" || !alarmRestore.receipt) {
          finalizePendingPdfUndo();
          setErrorMessage("Annotations could not be restored because their alarms could not be restored durably.");
          return;
        }
        stagedUndoAlarmReceipt = alarmRestore.receipt;
        trackPreparedClassroomAlarmReceipts([stagedUndoAlarmReceipt]);
      }
      if (!undoIsCurrent()) {
        if (stagedUndoAlarmReceipt) {
          if (!await rollbackStagedUndoAlarm(stagedUndoAlarmReceipt)) {
            finalizePendingPdfUndo();
            setErrorMessage("Annotation Undo expired because its staged alarm could not be rolled back durably.");
          }
        }
        return;
      }
      const restoredJobKeys = new Set(cancelledAlarmJobs.map((job) => (
        `${job.sourceProjectId}:${job.ownerId}:${job.target}`
      )));
      const restoredProject = pauseClassroomAlarmIdentitiesInProject(
        restored.project,
        pending.cancelledAlarmIdentities.filter((identity) => !restoredJobKeys.has(
          `${identity.sourceProjectId}:${identity.ownerId}:${identity.target}`,
        )),
        now,
      );
      const activeScene = restoredProject.scenes[activeSceneId];

      finalizePendingPdfUndo();
      setErrorMessage(null);
      pendingProjectSearchTargetRef.current = null;
      projectRef.current = restoredProject;
      activeSceneIdRef.current = restoredProject.activeSceneId;
      setProject(restoredProject);
      if (activeSceneWasRestored && activeScene) loadSceneIntoEditor(activeScene);
      undoPublished = true;
      if (
        stagedUndoAlarmReceipt
        && !await activatePublishedClassroomAlarmReceipts([stagedUndoAlarmReceipt])
      ) {
        setErrorMessage("Annotations were restored, but their classroom timers were paused because alarm activation failed.");
      }
      stagedUndoAlarmReceipt = null;
      } catch (error) {
        if (!undoPublished && stagedUndoAlarmReceipt) {
          if (!await rollbackStagedUndoAlarm(stagedUndoAlarmReceipt)) {
            finalizePendingPdfUndo();
          }
        }
        if (undoPublished && pendingPdfUndoRef.current === pending) finalizePendingPdfUndo();
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, [
    abortSceneOperations,
    activatePublishedClassroomAlarmReceipts,
    beginClassroomTimeAsyncOperation,
    beginSceneHydration,
    cancelFileOpenOperations,
    commitLiveScenePersistence,
    finalizePendingPdfUndo,
    isCurrentClassroomTimeAsyncOperation,
    loadSceneIntoEditor,
    rollbackPreparedClassroomAlarmReceipts,
    trackPreparedClassroomAlarmReceipts,
  ]);

  useEffect(() => {
    if (!pendingPdfAnnotationClear) return;
    if (
      project?.id === pendingPdfAnnotationClear.projectId
      && project.activeSceneId === pendingPdfAnnotationClear.sceneId
    ) return;
    setPendingPdfAnnotationClear(null);
  }, [pendingPdfAnnotationClear, project?.activeSceneId, project?.id]);

  const duplicatePdfPageAction = useCallback((sceneId: string) => {
    void (async () => {
      try {
      abortSceneOperations(true);
      cancelFileOpenOperations(true);
      const currentProject = commitLiveScenePersistence(sceneId, true);
      if (!currentProject?.scenes[sceneId]?.pdfPage) {
        throw new Error("The selected PDF page no longer exists.");
      }
      const duplicated = duplicatePdfPage(
        currentProject,
        pdfBytesRef.current,
        sceneId,
        {
          updatedAt: nowIso(),
          validateCandidate: (candidate, candidatePdfBytes) => {
            assertPdfAdditionPreservesPendingUndo(
              candidate,
              candidatePdfBytes,
              pendingPdfUndoRef.current,
            );
          },
        },
      );
      await inspectLocalProjectRasterUsage(duplicated.project, {
        rasterBudget: getBrowserPdfRasterBudget(),
      });
      await assertPdfAdditionPreservesPendingUndoRaster(
        duplicated.project,
        duplicated.pdfBytes,
        pendingPdfUndoRef.current,
      );
      const latestProject = commitLiveScenePersistence(sceneId, true);
      if (latestProject !== currentProject) {
        throw new Error("The PDF page changed while it was being duplicated. Review the page and try again.");
      }
      beginSceneHydration();
      pendingFrameIdRef.current = null;
      pendingProjectSearchTargetRef.current = null;
      pendingCreatedFrameIdRef.current = null;
      pendingSlideFrameActionRef.current = null;
      projectRef.current = duplicated.project;
      activeSceneIdRef.current = duplicated.project.activeSceneId;
      setProject(duplicated.project);
      setWorkspaceMode("pdf");
      setErrorMessage(null);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, [
    abortSceneOperations,
    beginSceneHydration,
    cancelFileOpenOperations,
    commitLiveScenePersistence,
  ]);

  const rotatePdfPageAction = useCallback((
    sceneId: string,
    direction: PdfPageRotationDirection,
  ) => {
    try {
      abortSceneOperations(true);
      cancelFileOpenOperations(true);
      const currentProject = commitLiveScenePersistence(sceneId, true);
      const scene = currentProject?.scenes[sceneId];
      if (!currentProject || !scene?.pdfPage) {
        throw new Error("The selected PDF page no longer exists.");
      }
      const rotatedScene = rotatePdfSceneQuarterTurn(scene, direction);
      const rotatedProject: ClassroomProject = {
        ...currentProject,
        updatedAt: nowIso(),
        scenes: { ...currentProject.scenes, [sceneId]: rotatedScene },
      };
      assertProjectFitsContentBudget(rotatedProject, pdfBytesRef.current);
      // Rotation is destructive wrapper state. Replace an older reversible
      // action only after the complete rotated candidate has passed safety.
      finalizePendingPdfUndo();
      pendingProjectSearchTargetRef.current = null;
      projectRef.current = rotatedProject;
      activeSceneIdRef.current = rotatedProject.activeSceneId;
      setProject(rotatedProject);
      if (rotatedProject.activeSceneId === sceneId) loadSceneIntoEditor(rotatedScene);
      setWorkspaceMode("pdf");
      setErrorMessage(null);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    }
  }, [
    abortSceneOperations,
    cancelFileOpenOperations,
    commitLiveScenePersistence,
    finalizePendingPdfUndo,
    loadSceneIntoEditor,
  ]);

  const deletePdfPage = useCallback((sceneId: string) => {
    const initialProject = projectRef.current;
    if (!initialProject) return;
    const initialScene = initialProject.scenes[sceneId];
    if (!initialScene?.pdfPage) return;
    const initialOrder = reconcilePdfPageOrder(initialProject);
    const initialPageIndex = initialOrder.indexOf(sceneId);
    if (initialPageIndex < 0) return;
    if (!window.confirm(
      `Delete output page ${initialPageIndex + 1}? This removes the page and its annotations from the project. You can undo for ten seconds.`,
    )) return;
    void (async () => {
      try {
      abortSceneOperations(true);
      cancelFileOpenOperations(true);
      // Capture the newest live stroke and retained tombstones before the
      // scene leaves the project map and becomes the memory-only undo record.
      const currentProject = commitLiveScenePersistence(sceneId, true);
      if (!currentProject) throw new Error("The current project is unavailable.");
      const operationFence = beginClassroomTimeAsyncOperation();
      if (!operationFence) return;
      const deleted = deletePdfPageReversibly(
        currentProject,
        pdfBytesRef.current,
        sceneId,
        { updatedAt: nowIso() },
      );
      const cancelledAlarmIdentities = removedClassroomTimeAlarmIdentities(
        currentProject,
        deleted.project,
      );
      const cancellationExpectation = removedClassroomTimeAlarmCancellationExpectation(
        currentProject,
        deleted.project,
      );
      let cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null = null;
      if (cancelledAlarmIdentities.length) {
        const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
          cancellationExpectation.jobs,
          cancellationExpectation.completedGenerations,
          cancellationExpectation.absentIdentities,
          Date.now(),
        );
        if (cancellation.status !== "persisted" || !cancellation.receipt) {
          throw new Error("The page could not be deleted because its alarms could not be cancelled durably.");
        }
        cancellationReceipt = cancellation.receipt;
      }
      if (!isCurrentClassroomTimeAsyncOperation(operationFence)) {
        if (cancelledAlarmIdentities.length) pauseUnauthorizedLiveClassroomTimeWidgets();
        setErrorMessage("The page changed while alarm cancellation was pending. Nothing was deleted; review the page and try again.");
        return;
      }
      // Failed validation or a cancelled confirmation must not consume the
      // previous Undo. Replace it only after the deletion candidate exists.
      finalizePendingPdfUndo();
      const token = ++pdfUndoTokenRef.current;
      pendingPdfUndoRef.current = {
        kind: "delete-page",
        token,
        transaction: deleted.transaction,
        cancelledAlarmIdentities,
        cancellationReceipt,
      };
      pdfUndoTimerRef.current = window.setTimeout(() => {
        if (pendingPdfUndoRef.current?.token === token) finalizePendingPdfUndo();
      }, Math.max(0, deleted.transaction.expiresAt - Date.now()));
      setPdfUndoToast({
        kind: "delete-page",
        token,
        deletedPageNumber: deleted.deletedPageNumber,
        expiresAt: deleted.transaction.expiresAt,
      });

      if (deleted.project.activeSceneId !== currentProject.activeSceneId) beginSceneHydration();
      pendingFrameIdRef.current = null;
      pendingProjectSearchTargetRef.current = null;
      pendingCreatedFrameIdRef.current = null;
      pendingSlideFrameActionRef.current = null;
      pdfBytesRef.current = deleted.pdfBytes;
      projectRef.current = deleted.project;
      activeSceneIdRef.current = deleted.project.activeSceneId;
      setPdfBytes(deleted.pdfBytes);
      setProject(deleted.project);
      setWorkspaceMode(reconcilePdfPageOrder(deleted.project).length ? "pdf" : "board");
      setErrorMessage(null);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
  }, [
    abortSceneOperations,
    beginSceneHydration,
    beginClassroomTimeAsyncOperation,
    cancelFileOpenOperations,
    commitLiveScenePersistence,
    finalizePendingPdfUndo,
    isCurrentClassroomTimeAsyncOperation,
    pauseUnauthorizedLiveClassroomTimeWidgets,
  ]);

  const deletePdfPages = useCallback((sceneIds: readonly string[]): boolean => {
    const initialProject = projectRef.current;
    const selected = new Set(sceneIds);
    if (
      !initialProject
      || selected.size === 0
      || selected.size !== sceneIds.length
      || sceneIds.some((sceneId) => !initialProject.scenes[sceneId]?.pdfPage)
    ) return false;
    const selectedInOutputOrder = reconcilePdfPageOrder(initialProject)
      .filter((sceneId) => selected.has(sceneId));
    if (selectedInOutputOrder.length !== selected.size) return false;
    if (!window.confirm(
      `Remove ${selected.size} selected PDF ${selected.size === 1 ? "page" : "pages"}? This also removes their annotations. You can undo the whole removal for ten seconds.`,
    )) return false;

    void (async () => {
      try {
        abortSceneOperations(true);
        cancelFileOpenOperations(true);
        const activeSceneId = activeSceneIdRef.current
          || projectRef.current?.activeSceneId
          || "";
        const currentProject = commitLiveScenePersistence(activeSceneId, true);
        if (!currentProject) throw new Error("The current project is unavailable.");
        const operationFence = beginClassroomTimeAsyncOperation();
        if (!operationFence) return;
        const deleted = deletePdfPagesReversibly(
          currentProject,
          pdfBytesRef.current,
          selectedInOutputOrder,
          { updatedAt: nowIso() },
        );
        const cancelledAlarmIdentities = removedClassroomTimeAlarmIdentities(
          currentProject,
          deleted.project,
        );
        const cancellationExpectation = removedClassroomTimeAlarmCancellationExpectation(
          currentProject,
          deleted.project,
        );
        let cancellationReceipt: ClassroomAlarmCancellationReceiptV1 | null = null;
        if (cancelledAlarmIdentities.length) {
          const cancellation = await cancelExpectedClassroomAlarmGenerationsWithReceipt(
            cancellationExpectation.jobs,
            cancellationExpectation.completedGenerations,
            cancellationExpectation.absentIdentities,
            Date.now(),
          );
          if (cancellation.status !== "persisted" || !cancellation.receipt) {
            throw new Error("The pages could not be removed because their alarms could not be cancelled durably.");
          }
          cancellationReceipt = cancellation.receipt;
        }
        if (!isCurrentClassroomTimeAsyncOperation(operationFence)) {
          if (cancelledAlarmIdentities.length) pauseUnauthorizedLiveClassroomTimeWidgets();
          setErrorMessage("The pages changed while alarm cancellation was pending. Nothing was removed; review the pages and try again.");
          return;
        }

        finalizePendingPdfUndo();
        const token = ++pdfUndoTokenRef.current;
        pendingPdfUndoRef.current = {
          kind: "delete-pages",
          token,
          transaction: deleted.transaction,
          cancelledAlarmIdentities,
          cancellationReceipt,
        };
        pdfUndoTimerRef.current = window.setTimeout(() => {
          if (pendingPdfUndoRef.current?.token === token) finalizePendingPdfUndo();
        }, Math.max(0, deleted.transaction.expiresAt - Date.now()));
        setPdfUndoToast({
          kind: "delete-pages",
          token,
          deletedPageNumbers: deleted.deletedPageNumbers,
          expiresAt: deleted.transaction.expiresAt,
        });

        if (deleted.project.activeSceneId !== currentProject.activeSceneId) beginSceneHydration();
        pendingFrameIdRef.current = null;
        pendingProjectSearchTargetRef.current = null;
        pendingCreatedFrameIdRef.current = null;
        pendingSlideFrameActionRef.current = null;
        pdfBytesRef.current = deleted.pdfBytes;
        projectRef.current = deleted.project;
        activeSceneIdRef.current = deleted.project.activeSceneId;
        setPdfBytes(deleted.pdfBytes);
        setProject(deleted.project);
        setWorkspaceMode(reconcilePdfPageOrder(deleted.project).length ? "pdf" : "board");
        setErrorMessage(null);
      } catch (error) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    })();
    return true;
  }, [
    abortSceneOperations,
    beginSceneHydration,
    beginClassroomTimeAsyncOperation,
    cancelFileOpenOperations,
    commitLiveScenePersistence,
    finalizePendingPdfUndo,
    isCurrentClassroomTimeAsyncOperation,
    pauseUnauthorizedLiveClassroomTimeWidgets,
  ]);

  const addPdfPage = useCallback(async () => {
    const workspace = currentScene?.pdfPage;
    if (!workspace || !project) return;
    const insertAfterId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || projectRef.current?.activeSceneId
      || project.activeSceneId;
    const sourceProjectId = projectRef.current?.id || project.id;
    const sourceSceneId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || projectRef.current?.activeSceneId
      || project.activeSceneId;
    const sourceHydrationGeneration = sceneHydrationGenerationRef.current;
    const operation = beginFileOpenOperation();
    const isCurrentFileOperation = () => isCurrentFileOpenOperation(operation);
    const isCurrentOperation = () => (
      isCurrentFileOperation()
      && projectRef.current?.id === sourceProjectId
      && activeSceneIdRef.current === sourceSceneId
      && sceneHydrationGenerationRef.current === sourceHydrationGeneration
    );
    busyCancelRef.current = () => {
      if (fileOpenGenerationRef.current !== operation.generation) return;
      fileOpenAbortControllerRef.current?.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
    };
    setBusyCanCancel(true);
    setErrorMessage(null);
    setBusyMessage("Adding a blank PDF page…");
    try {
      const sourceProject = projectRef.current;
      if (!sourceProject) return;
      assertProjectCanAcceptPdfPages(sourceProject, 1);
      const rasterBudget = getBrowserPdfRasterBudget();
      const sourceRasterUsage = await inspectLocalProjectRasterUsage(sourceProject, {
        rasterBudget,
        signal: operation.signal,
      });
      if (!isCurrentOperation()) return;
      const remainingRaster = remainingLocalProjectRasterCapacity(
        sourceRasterUsage,
        rasterBudget,
      );
      if (remainingRaster.pixels < 1 || remainingRaster.encodedBytes < 1) {
        throw new Error("This project has no remaining image capacity for another PDF page.");
      }
      const [{ importPdf }, { createBlankPdfFile }] = await Promise.all([
        import("./lib/pdf/import-pdf"),
        import("./lib/pdf/create-blank-page"),
      ]);
      const display = getPdfPageDisplayGeometry(workspace);
      const blankPdf = await createBlankPdfFile(display.width, display.height);
      if (!isCurrentOperation()) return;
      const sourceSize = assertProjectCanAcceptAdditionalBytes(
        sourceProject,
        pdfBytesRef.current,
        blankPdf.size,
      );
      const maxEncodedBytesPerDocument = Math.min(
        remainingRaster.encodedBytes,
        Math.max(
          0,
          Math.floor((MAX_PROJECT_BYTES - sourceSize.totalBytes - blankPdf.size) * 3 / 4),
        ),
      );
      const imported = await importPdf(blankPdf, {
        maxEncodedBytesPerDocument,
        maxPages: remainingProjectPdfPageCapacity(sourceProject),
        maxRasterPixelsForImport: remainingRaster.pixels,
        onProgress: (progress) => {
          if (isCurrentOperation()) setBusyMessage(pdfOperationProgressMessage(progress));
        },
        rasterBudget,
        signal: operation.signal,
      });
      if (!isCurrentOperation()) return;
      const importedScene = imported.scenes[0];
      const scene = {
        ...importedScene,
        name: "Blank page",
        pdfPage: importedScene.pdfPage
          ? { ...importedScene.pdfPage, sourceName: "Blank page" }
          : undefined,
      };
      const source = { ...imported.source, name: "Blank page" };
      const current = commitLiveScenePersistence(sourceSceneId);
      if (!current || !isCurrentOperation()) return;
      const baseManifestHash = autosaveManifestHash(current);
      const basePdfBytes = pdfBytesRef.current;
      if (!baseManifestHash) {
        throw new Error("The current board could not be fingerprinted safely.");
      }
      assertProjectCanAcceptPdfPages(current, 1);
      const currentRasterUsage = current === sourceProject
        ? sourceRasterUsage
        : await inspectLocalProjectRasterUsage(current, {
          rasterBudget,
          signal: operation.signal,
        });
      if (!isCurrentOperation()) return;
      addLocalProjectRasterUsage(currentRasterUsage, imported.rasterUsage, rasterBudget);
      const order = reconcilePdfPageOrder(current);
      const currentIndex = order.indexOf(insertAfterId);
      const insertAt = currentIndex < 0 ? order.length : currentIndex + 1;
      const nextPdfBytes = { ...basePdfBytes, [source.id]: imported.bytes };
      const nextProject: ClassroomProject = {
        ...current,
        updatedAt: nowIso(),
        activeSceneId: scene.id,
        scenes: { ...current.scenes, [scene.id]: scene },
        pdfPageOrder: [...order.slice(0, insertAt), scene.id, ...order.slice(insertAt)],
        pdfDocuments: { ...current.pdfDocuments, [source.id]: source },
      };
      assertProjectFitsContentBudget(nextProject, nextPdfBytes);
      assertPdfAdditionPreservesPendingUndo(
        nextProject,
        nextPdfBytes,
        pendingPdfUndoRef.current,
      );
      await assertPdfAdditionPreservesPendingUndoRaster(
        nextProject,
        nextPdfBytes,
        pendingPdfUndoRef.current,
        Date.now(),
        operation.signal,
      );
      if (!isCurrentOperation()) return;
      const storageAdmission = getPdfStorageAdmissionRequirement(
        current,
        basePdfBytes,
        nextProject,
        nextPdfBytes,
        { persistedContentBytes: autosaveContentBytesRef.current },
      );
      await assessAdditionalStorage(storageAdmission.requiredBytes, operation.signal);
      if (!isCurrentOperation()) return;
      // Creating the source PDF and raster preview remains cancellable. The
      // atomic IndexedDB save below is the durable commit boundary, so do not
      // offer cancellation once it begins.
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage("Saving the blank PDF page locally…");
      await persistPdfCandidateBeforePublication(nextProject, nextPdfBytes, {
        isBaseCurrent: () => (
          pdfBytesRef.current === basePdfBytes
          && autosaveManifestHash(projectRef.current ?? undefined) === baseManifestHash
        ),
        publish: () => {
          setErrorMessage(null);
          beginSceneHydration();
          pendingFrameIdRef.current = null;
          pendingProjectSearchTargetRef.current = null;
          pendingCreatedFrameIdRef.current = null;
          pendingSlideFrameActionRef.current = null;
          pendingSlideRotationActionRef.current = null;
          setSlideRotationTargetId(null);
          pdfBytesRef.current = nextPdfBytes;
          projectRef.current = nextProject;
          activeSceneIdRef.current = nextProject.activeSceneId;
          setPdfBytes(nextPdfBytes);
          setProject(nextProject);
          setWorkspaceMode("pdf");
        },
        signal: operation.signal,
      });
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error) && !(error instanceof AutosaveConflictError)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
      }
    }
  }, [
    assessAdditionalStorage,
    beginFileOpenOperation,
    beginSceneHydration,
    commitLiveScenePersistence,
    currentScene?.pdfPage,
    isCurrentFileOpenOperation,
    persistPdfCandidateBeforePublication,
    project,
  ]);

  const openPdfInsertFilePicker = useCallback(() => {
    const currentProject = projectRef.current;
    const selectedPageId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || currentProject?.activeSceneId;
    if (!currentProject || !selectedPageId || !currentProject.scenes[selectedPageId]?.pdfPage) {
      setErrorMessage("Select a PDF page before inserting more PDF pages.");
      return;
    }
    if (remainingProjectPdfPageCapacity(currentProject) < 1) {
      setErrorMessage("This project has reached its page and scene limit.");
      return;
    }
    setErrorMessage(null);
    pdfInsertInputRef.current?.click();
  }, []);

  const inspectPdfInsertFiles = useCallback(async (files: readonly File[]) => {
    if (!files.length) return;
    const sourceProject = projectRef.current;
    const selectedPageId = hydratedSceneIdRef.current
      || activeSceneIdRef.current
      || sourceProject?.activeSceneId;
    if (!sourceProject || !selectedPageId || !sourceProject.scenes[selectedPageId]?.pdfPage) {
      setErrorMessage("Select a PDF page before inserting more PDF pages.");
      return;
    }
    try {
      // Every selected file must contribute at least one page. This cheap
      // lower-bound gate prevents an impossible oversized file list from
      // triggering hundreds of sequential PDF parser starts.
      assertProjectCanAcceptPdfPages(sourceProject, files.length);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
      return;
    }
    const sourceProjectId = sourceProject.id;
    const sourceHydrationGeneration = sceneHydrationGenerationRef.current;
    const operation = beginFileOpenOperation();
    const isCurrentOperation = () => (
      isCurrentFileOpenOperation(operation)
      && projectRef.current?.id === sourceProjectId
      && activeSceneIdRef.current === selectedPageId
      && sceneHydrationGenerationRef.current === sourceHydrationGeneration
    );
    busyCancelRef.current = () => {
      if (fileOpenGenerationRef.current !== operation.generation) return;
      fileOpenAbortControllerRef.current?.abort();
      busyCancelRef.current = null;
      setBusyCanCancel(false);
      setBusyMessage(null);
    };
    setBusyCanCancel(true);
    setBusyMessage(`Inspecting ${files[0].name}…`);
    setErrorMessage(null);
    try {
      const { inspectPdfFile } = await import("./lib/pdf/import-pdf");
      const inspected: PendingPdfInsertFile[] = [];
      const knownSources = new Map(
        Object.values(sourceProject.pdfDocuments)
          .filter((source) => !!source.sha256)
          .map((source) => [source.sha256 as string, source]),
      );
      let additionalSourceBytes = 0;
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        const inspection = await inspectPdfFile(file, {
          documentPosition: index + 1,
          documentTotal: files.length,
          onProgress: (progress) => {
            if (isCurrentOperation()) setBusyMessage(pdfOperationProgressMessage(progress));
          },
          signal: operation.signal,
        });
        if (!isCurrentOperation()) return;
        const existing = knownSources.get(inspection.sha256);
        if (existing) {
          if (existing.byteLength !== file.size || existing.pageCount !== inspection.pageCount) {
            throw new Error(`The stored PDF source does not match ${file.name}.`);
          }
        } else {
          additionalSourceBytes += file.size;
          if (!Number.isSafeInteger(additionalSourceBytes)) {
            throw new Error("The selected PDF files are too large to insert safely.");
          }
          // Stop inspecting the batch as soon as its unique immutable source
          // bytes cannot fit. Parsing every remaining file would be expensive
          // work for a transaction that is already impossible to commit.
          assertProjectCanAcceptAdditionalBytes(
            sourceProject,
            pdfBytesRef.current,
            additionalSourceBytes,
          );
          knownSources.set(inspection.sha256, {
            id: "pending",
            name: file.name,
            mimeType: "application/pdf",
            byteLength: file.size,
            sha256: inspection.sha256,
            pageCount: inspection.pageCount,
            archivePath: "documents/pending.pdf",
          });
        }
        inspected.push({
          file,
          id: createLocalId(),
          name: file.name,
          pageCount: inspection.pageCount,
          rangeText: defaultPdfPageRange(inspection.pageCount),
          sha256: inspection.sha256,
        });
      }
      if (!isCurrentOperation()) return;
      setPendingPdfInsert({
        files: inspected,
        projectId: sourceProjectId,
        selectedPageId,
        hydrationGeneration: sourceHydrationGeneration,
      });
      setPdfInsertProgress(null);
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        setErrorMessage(error instanceof Error ? error.message : String(error));
      }
    } finally {
      if (fileOpenGenerationRef.current === operation.generation) {
        busyCancelRef.current = null;
        setBusyCanCancel(false);
        setBusyMessage(null);
      }
    }
  }, [beginFileOpenOperation, isCurrentFileOpenOperation]);

  const closePdfInsertDialog = useCallback(() => {
    if (pdfInsertProcessing) return;
    setPendingPdfInsert(null);
    setPdfInsertProgress(null);
    setPdfInsertCancelling(false);
    setPdfInsertCommitStarted(false);
  }, [pdfInsertProcessing]);

  const cancelPdfInsertion = useCallback(() => {
    if (pdfInsertCommitStarted) return;
    const generation = pdfInsertOperationGenerationRef.current;
    if (generation === null || fileOpenGenerationRef.current !== generation) return;
    setPdfInsertCancelling(true);
    fileOpenAbortControllerRef.current?.abort();
  }, [pdfInsertCommitStarted]);

  useEffect(() => {
    if (!pendingPdfInsert) return;
    if (
      project?.id === pendingPdfInsert.projectId
      && project.activeSceneId === pendingPdfInsert.selectedPageId
      && sceneHydrationGenerationRef.current === pendingPdfInsert.hydrationGeneration
    ) return;
    const generation = pdfInsertOperationGenerationRef.current;
    if (generation !== null && fileOpenGenerationRef.current === generation) {
      fileOpenAbortControllerRef.current?.abort();
    }
    pdfInsertOperationGenerationRef.current = null;
    setPendingPdfInsert(null);
    setPdfInsertProcessing(false);
    setPdfInsertCancelling(false);
    setPdfInsertCommitStarted(false);
    setPdfInsertProgress(null);
  }, [pendingPdfInsert, project?.activeSceneId, project?.id, projectHydrationRevision]);

  const submitPdfInsertion = useCallback(async (
    submission: PdfInsertSubmission,
    pendingOverride?: PendingPdfInsert,
  ) => {
    const pending = pendingOverride ?? pendingPdfInsert;
    if (!pending || pdfInsertProcessing) return;
    const operation = beginFileOpenOperation();
    pdfInsertOperationGenerationRef.current = operation.generation;
    const isCurrentOperation = () => (
      isCurrentFileOpenOperation(operation)
      && projectRef.current?.id === pending.projectId
      && activeSceneIdRef.current === pending.selectedPageId
      && sceneHydrationGenerationRef.current === pending.hydrationGeneration
    );
    setPdfInsertProcessing(true);
    setPdfInsertCancelling(false);
    setPdfInsertCommitStarted(false);
    setPdfInsertProgress(null);
    setErrorMessage(null);
    try {
      const sourceProject = commitLiveScenePersistence(pending.selectedPageId);
      if (!sourceProject || !isCurrentOperation()) return;
      const sourceManifestHash = autosaveManifestHash(sourceProject);
      const sourcePdfBytes = pdfBytesRef.current;
      if (!sourceManifestHash) throw new Error("The current board could not be fingerprinted safely.");
      const filesById = new Map(pending.files.map((file) => [file.id, file]));
      const selections = submission.selections.map((selection) => {
        const source = filesById.get(selection.id);
        if (!source) throw new Error("A selected PDF is no longer available.");
        return {
          file: source.file,
          pageCount: source.pageCount,
          sha256: source.sha256,
          sourceName: source.name,
          sourceInstanceId: source.id,
          sourcePageIndices: selection.pageIndices,
        };
      });
      const existingSourceHashes = new Set(
        Object.values(sourceProject.pdfDocuments)
          .map((source) => source.sha256)
          .filter((sha256): sha256 is string => Boolean(sha256)),
      );
      const countedSourceHashes = new Set(existingSourceHashes);
      let requiredSourceBytes = 0;
      for (const selection of selections) {
        if (countedSourceHashes.has(selection.sha256)) continue;
        countedSourceHashes.add(selection.sha256);
        requiredSourceBytes += selection.file.size;
        if (!Number.isSafeInteger(requiredSourceBytes)) {
          throw new Error("The selected PDF files are too large to insert safely.");
        }
      }
      await assessAdditionalStorage(requiredSourceBytes, operation.signal);
      if (!isCurrentOperation()) return;
      const { importPdfBatchAtomically } = await import("./lib/pdf/batch-import");
      const imported = await importPdfBatchAtomically(
        sourceProject,
        sourcePdfBytes,
        selections,
        submission.placement,
        pending.selectedPageId,
        {
          onProgress: (progress) => {
            if (!isCurrentOperation()) return;
            setPdfInsertProgress({
              ...progress,
              message: pdfOperationProgressMessage(progress),
            });
          },
          signal: operation.signal,
        },
      );
      if (!isCurrentOperation()) return;
      assertPdfAdditionPreservesPendingUndo(
        imported.project,
        imported.pdfBytes,
        pendingPdfUndoRef.current,
      );
      await assertPdfAdditionPreservesPendingUndoRaster(
        imported.project,
        imported.pdfBytes,
        pendingPdfUndoRef.current,
        Date.now(),
        operation.signal,
      );
      if (!isCurrentOperation()) return;
      const storageAdmission = getPdfStorageAdmissionRequirement(
        sourceProject,
        sourcePdfBytes,
        imported.project,
        imported.pdfBytes,
        { persistedContentBytes: autosaveContentBytesRef.current },
      );
      await assessAdditionalStorage(storageAdmission.requiredBytes, operation.signal);
      if (!isCurrentOperation()) return;
      // Match direct import's irreversible boundary. The dialog disables its
      // cancellation action before the atomic autosave starts.
      setPdfInsertProgress({
        phase: "Saving locally",
        documentPosition: selections.length,
        documentTotal: selections.length,
        pagePosition: imported.insertedSceneIds.length,
        pageTotal: imported.insertedSceneIds.length,
        message: "Finalizing the complete batch. Cancellation is unavailable after this point.",
      });
      setPdfInsertCommitStarted(true);
      await persistPdfCandidateBeforePublication(imported.project, imported.pdfBytes, {
        isBaseCurrent: () => (
          pdfBytesRef.current === sourcePdfBytes
          && autosaveManifestHash(projectRef.current ?? undefined) === sourceManifestHash
        ),
        publish: () => {
          beginSceneHydration();
          pendingFrameIdRef.current = null;
          pendingProjectSearchTargetRef.current = null;
          pendingCreatedFrameIdRef.current = null;
          pendingSlideFrameActionRef.current = null;
          pdfBytesRef.current = imported.pdfBytes;
          projectRef.current = imported.project;
          activeSceneIdRef.current = imported.project.activeSceneId;
          setPdfBytes(imported.pdfBytes);
          setProject(imported.project);
          setWorkspaceMode("pdf");
          setPendingPdfInsert(null);
          setPdfInsertProgress(null);
        },
        signal: operation.signal,
      });
    } catch (error) {
      if (isCurrentOperation() && !isAbortLikeError(error)) {
        if (error instanceof AutosaveConflictError) {
          // A modal selection dialog would cover the recovery actions.
          setPendingPdfInsert(null);
          setPdfInsertProgress(null);
          return;
        }
        const recoveryTools = await Promise.all([
          import("./lib/pdf/batch-import"),
          import("./lib/pdf/import-compatibility"),
        ]).catch(() => null);
        if (!isCurrentOperation()) return;
        if (!recoveryTools) {
          setErrorMessage(unavailableFileRecoveryMessage(error));
          return;
        }
        const [{ PdfBatchImportSelectionError }, { getPdfImportRecovery }] = recoveryTools;
        const batchFailure = error instanceof PdfBatchImportSelectionError
          ? error
          : null;
        const failedSource = batchFailure
          ? pending.files.find((file) => file.id === batchFailure.sourceInstanceId)
          : undefined;
        const compatibilityOriginal = failedSource?.compatibilityOriginal;
        const recovery = compatibilityOriginal
          ? getPdfImportRecovery(compatibilityOriginal.failure)
          : getPdfImportRecovery(batchFailure?.cause ?? error);
        if (batchFailure && failedSource && recovery) {
          setErrorMessage(compatibilityOriginal
            ? `That converted copy could not be used: ${batchFailure.message}`
            : null);
          setPendingPdfCompatibilityImport({
            context: "batch",
            failure: compatibilityOriginal?.failure ?? batchFailure.cause,
            file: compatibilityOriginal?.file ?? failedSource.file,
            processing: false,
            recovery,
            sourceInstanceId: failedSource.id,
            submission,
            ...(recovery.kind === "choose-converted-copy"
              ? {
                rejectedOriginalInspection: compatibilityOriginal?.rejectedOriginalInspection
                  ?? {
                    pageCount: failedSource.pageCount,
                    sha256: failedSource.sha256,
                  },
              }
              : {}),
          });
        } else {
          setErrorMessage(error instanceof Error ? error.message : String(error));
        }
      }
    } finally {
      if (pdfInsertOperationGenerationRef.current === operation.generation) {
        pdfInsertOperationGenerationRef.current = null;
        setPdfInsertProcessing(false);
        setPdfInsertCancelling(false);
        setPdfInsertCommitStarted(false);
      }
    }
  }, [
    beginFileOpenOperation,
    beginSceneHydration,
    commitLiveScenePersistence,
    assessAdditionalStorage,
    isCurrentFileOpenOperation,
    pdfInsertProcessing,
    pendingPdfInsert,
    persistPdfCandidateBeforePublication,
  ]);
  submitPdfInsertionRef.current = submitPdfInsertion;

  useEffect(() => {
    const handleDocumentPasteCapture = (event: ClipboardEvent) => {
      const host = editorHostRef.current;
      const target = event.target instanceof Element ? event.target : null;
      const activeElement = document.activeElement;
      if (
        !host
        || (!target || (!host.contains(target) && (!activeElement || !host.contains(activeElement))))
        || isEditableKeyboardTarget(target)
      ) return;
      const clipboard = event.clipboardData;
      try {
        assertClipboardTextPayloadsWithinLimit(
          clipboard?.getData("text/plain"),
          clipboard?.getData("text/html"),
        );
      } catch (error) {
        event.preventDefault();
        event.stopImmediatePropagation();
        api?.setToast({ message: error instanceof Error ? error.message : String(error) });
        return;
      }
      if (clipboardHtmlContainsBlockedContent(
        clipboard?.getData("text/html"),
        Array.from(clipboard?.files || []).some((file) => (
          isSafeLocalImageClipboardType(file.type)
        )),
      )) {
        event.preventDefault();
        event.stopImmediatePropagation();
        api?.setToast({ message: "Embedded web content and URL-backed images are disabled." });
        return;
      }
      const geoGonSvg = geoGonSvgFromClipboardText(clipboard?.getData("text/plain"));
      if (!geoGonSvg || !api) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const appState = api.getAppState();
      void insertDroppedLocalImage(
        new File([geoGonSvg], "3DGeoGon-diagram.svg", { type: "image/svg+xml" }),
        {
          clientX: appState.offsetLeft + appState.width / 2,
          clientY: appState.offsetTop + appState.height / 2,
        },
        "image/svg+xml",
        { classroomGeoGon: { transfer: "svg", version: 1 } },
      );
    };
    document.addEventListener("paste", handleDocumentPasteCapture, true);
    return () => document.removeEventListener("paste", handleDocumentPasteCapture, true);
  }, [api, insertDroppedLocalImage]);

  const prepareEditorClipboardProjection = useCallback((image = false): boolean => {
    if (!api || switchingSceneRef.current || !projectRef.current) return false;
    try {
      const visibleElements = api.getSceneElements();
      const projectedOwners = image
        ? imageExportOwnerIds(visibleElements)
        : effectiveClassroomTimeClipboardOwnerIds(visibleElements, api.getAppState());
      if (!projectedOwners.size) return true;
      const canonical = canonicalizeClassroomTimeWidgetsForClipboard(
        visibleElements,
        projectRef.current.projectCalendar,
        projectedOwners,
        Date.now(),
        createLocalId,
      );
      const prepared = image
        ? canonical
        : attachProjectCalendarTransferCache(
            canonical,
            projectRef.current,
            projectedOwners,
          );
      if (prepared === visibleElements) return true;
      const preparedById = new Map(prepared.map((element) => [element.id, element]));
      const liveElements = api.getSceneElementsIncludingDeleted();
      const nextElements = liveElements.map((element) => {
        const ownerId = classroomTimeWidgetOwnerId(element);
        return ownerId && projectedOwners.has(ownerId)
          ? preparedById.get(element.id) ?? element
          : element;
      });
      if (nextElements.every((element, index) => element === liveElements[index])) return true;
      const sceneId = activeSceneIdRef.current;
      if (!sceneId) return false;
      classroomTimeTickFenceRef.current.push({
        sceneId,
        elementFingerprint: classroomTimeElementFingerprint(nextElements),
        fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
      });
      if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
      api.updateScene({ elements: nextElements, captureUpdate: CaptureUpdateAction.NEVER });
      if (classroomTimeClipboardRestoreTimerRef.current !== null) {
        window.clearTimeout(classroomTimeClipboardRestoreTimerRef.current);
      }
      classroomTimeClipboardRestoreTimerRef.current = window.setTimeout(() => {
        classroomTimeClipboardRestoreTimerRef.current = null;
        if (!api || switchingSceneRef.current || nativeImageExportOpenRef.current
          || activeSceneIdRef.current !== sceneId) return;
        const currentElements = api.getSceneElementsIncludingDeleted();
        const withoutTransferCache = currentElements.map((element) => {
          const metadata = classroomTimeWidgetMetadata(element);
          if (
            !metadata
            || (metadata.kind !== "calendar" && metadata.kind !== "dashboard")
            || !projectedOwners.has(metadata.ownerId)
            || metadata.calendar.transferCache === null
          ) return element;
          return replaceClassroomTimeMetadata(element, {
            ...metadata,
            calendar: { ...metadata.calendar, transferCache: null },
          });
        });
        const currentProject = projectRef.current;
        if (!currentProject) return;
        const restored = materializeClassroomTimeSceneForDisplay(
          withoutTransferCache,
          api.getFiles(),
          currentProject.projectCalendar,
          deviceClassroomCalendarRef.current,
          Date.now(),
          createLocalId,
          editorThemeRef.current,
        );
        if (restored.addedFiles.length) api.addFiles([...restored.addedFiles]);
        for (const fileId of restored.orphanedFileIds) delete api.getFiles()[fileId];
        classroomTimeTickFenceRef.current.push({
          sceneId,
          elementFingerprint: classroomTimeElementFingerprint(restored.elements),
          fileFingerprint: classroomTimeFileFingerprint(api.getFiles()),
        });
        if (classroomTimeTickFenceRef.current.length > 8) classroomTimeTickFenceRef.current.shift();
        api.updateScene({ elements: restored.elements, captureUpdate: CaptureUpdateAction.NEVER });
      }, 0);
      return true;
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      api.setToast({
        message: `Classroom Time content could not be copied safely. ${detail}`,
      });
      return false;
    }
  }, [api]);

  const handleEditorCopyCapture = useCallback((event: ReactClipboardEvent<HTMLDivElement>) => {
    const target = event.target instanceof Element ? event.target : null;
    if (isWritableElement(target)) return;
    if (!prepareEditorClipboardProjection()) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
    }
  }, [prepareEditorClipboardProjection]);

  useEffect(() => {
    const prepareDocumentClipboard = (event: ClipboardEvent) => {
      const host = editorHostRef.current;
      const target = event.target instanceof Element ? event.target : null;
      const activeElement = document.activeElement;
      if (
        !host
        || ((!target || !host.contains(target))
          && (!activeElement || !host.contains(activeElement)))
        || isWritableElement(target)
      ) return;
      // Excalidraw registers document-level Copy/Cut handlers. After a
      // context menu closes, the clipboard event target may be document/body
      // even though focus remains inside the editor, so the host's React
      // capture handler alone is not a complete boundary.
      if (!prepareEditorClipboardProjection()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    document.addEventListener("copy", prepareDocumentClipboard, true);
    document.addEventListener("cut", prepareDocumentClipboard, true);
    return () => {
      document.removeEventListener("copy", prepareDocumentClipboard, true);
      document.removeEventListener("cut", prepareDocumentClipboard, true);
    };
  }, [prepareEditorClipboardProjection]);

  const handleClassroomTimeDuplicate = useCallback<NonNullable<ExcalidrawProps["onDuplicate"]>>((
    nextElements,
    previousElements,
  ) => {
    const editorApi = api;
    const currentProject = projectRef.current;
    const sceneId = activeSceneIdRef.current;
    if (!editorApi || !currentProject || !sceneId || switchingSceneRef.current) return;
    try {
      const now = Date.now();
      const forked = forkNativeClassroomTimeWidgetDuplicates(
        nextElements,
        previousElements,
        now,
        createLocalId,
      );
      if (!Object.keys(forked.ownerIdMap).length) return;
      const previousIds = new Set(previousElements.map((element) => element.id));
      let projectCalendar = currentProject.projectCalendar
        ?? createClassroomCalendarStoreV1("project");
      let calendarChanged = false;
      const importedElements = forked.elements.map((element) => {
        if (previousIds.has(element.id)) return element;
        const metadata = classroomTimeWidgetMetadata(element);
        if (
          !metadata
          || (metadata.kind !== "calendar" && metadata.kind !== "dashboard")
          || metadata.calendar.transferCache === null
        ) return element;
        const imported = importClassroomTimeCalendarTransfer(
          metadata,
          currentProject.id,
          projectCalendar,
        );
        projectCalendar = imported.projectCalendar;
        calendarChanged = calendarChanged || imported.calendarChanged;
        return imported.metadata === metadata
          ? element
          : replaceClassroomTimeMetadata(element, imported.metadata);
      });
      const activeScene = currentProject.scenes[sceneId];
      if (!activeScene) return [...previousElements];
      const rawCandidateProject: ClassroomProject = {
        ...currentProject,
        projectCalendar,
        scenes: {
          ...currentProject.scenes,
          [sceneId]: {
            ...activeScene,
            elements: importedElements as unknown as SerializedScene["elements"],
          },
        },
      };
      if (countProjectClassroomTimeWidgets(rawCandidateProject) > MAX_CLASSROOM_TIME_WIDGETS) {
        throw new Error(`A project can contain at most ${MAX_CLASSROOM_TIME_WIDGETS} classroom time widgets.`);
      }
      const reconciled = reconcileClassroomTimeWidgets(importedElements, {
        now,
        files: editorApi.getFiles(),
        createId: createLocalId,
        renderContext: classroomTimeRenderContext(
          importedElements,
          projectCalendar,
          deviceClassroomCalendarRef.current,
          now,
          editorThemeRef.current,
        ),
      });
      const liveFiles = mergeSceneFiles(
        editorApi.getFiles(),
        reconciled.addedFiles,
        reconciled.orphanedFileIds,
      );
      const candidateProject: ClassroomProject = {
        ...currentProject,
        projectCalendar,
        scenes: {
          ...currentProject.scenes,
          [sceneId]: {
            ...activeScene,
            elements: reconciled.elements as unknown as SerializedScene["elements"],
            files: persistentFilesForScene(
              activeScene,
              liveFiles,
              transientDarkPdfFileIdsRef.current,
            ) as unknown as SerializedScene["files"],
          },
        },
      };
      if (countProjectClassroomTimeWidgets(candidateProject) > MAX_CLASSROOM_TIME_WIDGETS) {
        throw new Error(`A project can contain at most ${MAX_CLASSROOM_TIME_WIDGETS} classroom time widgets.`);
      }
      assertProjectFitsContentBudget(candidateProject, pdfBytesRef.current);
      if (calendarChanged || !currentProject.projectCalendar) {
        const updatedProject = {
          ...currentProject,
          projectCalendar,
          updatedAt: nowIso(),
        };
        projectRef.current = updatedProject;
        setProject((current) => current?.id === updatedProject.id
          ? { ...current, projectCalendar, updatedAt: updatedProject.updatedAt }
          : current);
      }
      for (const fileId of reconciled.orphanedFileIds) delete editorApi.getFiles()[fileId];
      if (reconciled.addedFiles.length) editorApi.addFiles([...reconciled.addedFiles]);
      return [...reconciled.elements];
    } catch (error) {
      editorApi.setToast({ message: error instanceof Error ? error.message : String(error) });
      return [...previousElements];
    }
  }, [api]);

  const handlePaste = useCallback<NonNullable<ExcalidrawProps["onPaste"]>>(async (data, event) => {
    const clipboard = event?.clipboardData;
    try {
      // Excalidraw JSON clipboard payloads reach this callback before its
      // restore/addFiles path. Bound the complete graph before any wrapper or
      // dependency code walks, clones, or decodes it.
      assertSceneStructure({
        elements: data.elements || [],
        appState: {},
        files: data.files || {},
      }, { label: "Clipboard drawing" });
    } catch (error) {
      api?.setToast({ message: error instanceof Error ? error.message : String(error) });
      return false;
    }
    if (
      clipboardHtmlContainsBlockedContent(
        clipboard?.getData("text/html"),
        Array.from(clipboard?.files || []).some((file) => (
          isSafeLocalImageClipboardType(file.type)
        )),
      )
      || clipboardElementsContainBlockedContent(data.elements)
    ) {
      api?.setToast({ message: "Embedded web content and URL-backed images are disabled." });
      return false;
    }
    const projectId = projectRef.current?.id;
    const sceneId = activeSceneIdRef.current;
    const hydrationGeneration = sceneHydrationGenerationRef.current;
    try {
      const incomingFiles = Object.entries(data.files || {});
      if (incomingFiles.length > MAX_EXCALIDRAW_CLIPBOARD_IMAGE_FILES) {
        throw new Error("The clipboard contains too many images to paste safely.");
      }
      if (!projectId || !sceneId) return false;
      for (const [, file] of incomingFiles) {
        const info = await inspectLocalImageDataUrl(file.dataURL);
        if (
          info.width > MAX_EXCALIDRAW_CLIPBOARD_IMAGE_EDGE
          || info.height > MAX_EXCALIDRAW_CLIPBOARD_IMAGE_EDGE
          || info.encodedBytes > MAX_EXCALIDRAW_CLIPBOARD_IMAGE_BYTES
        ) {
          throw new Error(
            "Paste this image directly or use the Image tool so PatterDraw can resize it safely.",
          );
        }
      }
      if (switchingSceneRef.current || sceneHydrationGenerationRef.current !== hydrationGeneration
        || projectRef.current?.id !== projectId || activeSceneIdRef.current !== sceneId) return false;
      const currentProject = incomingFiles.length ? commitCurrentLiveScenePersistence() : projectRef.current;
      const scene = currentProject?.scenes[sceneId];
      if (!currentProject || !scene) return false;
      const newFiles: SerializedScene["files"] = Object.create(null);
      for (const [fileId, file] of incomingFiles) {
        const existing = scene.files[fileId] ?? api?.getFiles()[fileId as FileId];
        if (file.id !== fileId || (existing && (existing.dataURL !== file.dataURL || existing.mimeType !== file.mimeType))) {
          throw new Error("A pasted image conflicts with an existing file. Paste the image directly instead.");
        }
        if (!Object.hasOwn(scene.files, fileId)) newFiles[fileId] = { ...file };
      }
      if (Object.keys(newFiles).length) {
        assertImageEditFits({
          ...currentProject,
          scenes: {
            ...currentProject.scenes,
            [sceneId]: { ...scene, files: { ...scene.files, ...newFiles } },
          },
        }, pdfBytesRef.current, pendingPdfUndoRef.current);
      }
      assertProjectCanAcceptAdditionalBytes(
        currentProject,
        pdfBytesRef.current,
        getJsonUtf8ByteLength({ elements: data.elements || [], files: newFiles }),
      );
    } catch (error) {
      api?.setToast({ message: error instanceof Error ? error.message : String(error) });
      return false;
    }
    return true;
  }, [api, commitCurrentLiveScenePersistence]);

  const addPreparedClassroomTimeLibraryItem = useCallback(async (
    prepared: PreparedClassroomTimeLibraryItem,
  ) => {
    if (!api) return;
    pendingClassroomTimeLibraryTransferRef.current = null;
    try {
      if (libraryItemIdsRef.current.has(prepared.item.id)) {
        throw new Error("The Classroom Time library item ID collides with an existing item.");
      }
      const exactLibraryItemsRef: { current: LibraryItems | null } = { current: null };
      await api.updateLibrary({
        libraryItems: (current) => {
          const next = sanitizeLibraryItems([
            prepared.item,
            ...sanitizeLibraryItems(current),
          ] as LibraryItems);
          exactLibraryItemsRef.current = next;
          return next;
        },
        merge: false,
      });
      const exactLibraryItems = exactLibraryItemsRef.current;
      if (!exactLibraryItems) {
        throw new Error("The updated personal library could not be verified.");
      }
      // Excalidraw deliberately does not await onLibraryChange. Persist the
      // exact functional-update result here so success means IndexedDB has
      // completed, independent of callback ordering.
      const persistence = saveLibraryItems(exactLibraryItems);
      libraryPersistencePromiseRef.current = persistence;
      await persistence;
      libraryItemIdsRef.current = new Set(exactLibraryItems.map((item) => item.id));
      showClassroomTimeConfirmationToast(
        `${prepared.item.name || "Classroom Time widget"} added to Personal Library.`,
      );
    } catch (error) {
      setErrorMessage(`Classroom Time widget could not be added to Personal Library: ${error instanceof Error ? error.message : String(error)}`);
    }
  }, [api, showClassroomTimeConfirmationToast]);

  const handleEditorClickCapture = useCallback((event: ReactMouseEvent<HTMLDivElement>) => {
    if (sceneInputBlockedRef.current) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      return;
    }
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest('.context-menu [data-testid="copyText"]')) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      if (!prepareEditorClipboardProjection() || !api) return;
      const appState = api.getAppState();
      const selectedIds = appState.selectedElementIds;
      const selected = api.getSceneElements().filter((element) => {
        if (selectedIds[element.id]) return true;
        if ("containerId" in element
          && element.containerId
          && selectedIds[element.containerId]) return true;
        return false;
      });
      const text = getTextFromElements(selected);
      void navigator.clipboard.writeText(text).then(
        () => api.setToast({ message: "Selected text copied to the clipboard." }),
        (error) => setErrorMessage(`Selected text could not be copied: ${error instanceof Error ? error.message : String(error)}`),
      );
      return;
    }
    const imageClipboardTarget = target?.closest([
      '.context-menu [data-testid="copyAsPng"]',
      '.context-menu [data-testid="copyAsSvg"]',
    ].join(", "));
    if (imageClipboardTarget || target?.closest([
      '.context-menu [data-testid="copy"]',
      '.context-menu [data-testid="cut"]',
    ].join(", "))) {
      // Context-menu actions call Excalidraw's clipboard action directly and
      // do not dispatch a DOM copy/cut event. Project the scene before its
      // click handler reads the effective selection.
      if (!prepareEditorClipboardProjection(Boolean(imageClipboardTarget))) {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        return;
      }
    }
    const libraryAddTarget = target?.closest(
      '.context-menu [data-testid="addToLibrary"], .layer-ui__library .library-unit__pulse, .layer-ui__library .library-unit__adder',
    );
    if (libraryAddTarget) {
      const currentProject = projectRef.current;
      if (api && currentProject) {
        const liveElements = api.getSceneElements();
        const selectedElementIds = api.getAppState().selectedElementIds;
        let preparedLibraryItem: PreparedClassroomTimeLibraryItem | null = null;
        const contextMenuAdd = !!libraryAddTarget.closest(".context-menu");
        const cleanUpInterceptedLibraryUi = () => {
          const appState = api.getAppState();
          api.updateScene({
            appState: {
              contextMenu: null,
              selectedElementIds: contextMenuAdd ? appState.selectedElementIds : {},
              selectedGroupIds: contextMenuAdd ? appState.selectedGroupIds : {},
              activeEmbeddable: contextMenuAdd ? appState.activeEmbeddable : null,
            },
            captureUpdate: CaptureUpdateAction.NEVER,
          });
        };
        try {
          preparedLibraryItem = prepareClassroomTimeLibraryItemForSelection(
            liveElements,
            api.getFiles(),
            currentProject,
            selectedElementIds,
          );
        } catch (error) {
          event.preventDefault();
          event.stopPropagation();
          event.nativeEvent.stopImmediatePropagation();
          cleanUpInterceptedLibraryUi();
          setErrorMessage(error instanceof Error ? error.message : String(error));
          return;
        }
        if (preparedLibraryItem) {
          event.preventDefault();
          event.stopPropagation();
          event.nativeEvent.stopImmediatePropagation();
          cleanUpInterceptedLibraryUi();
          void addPreparedClassroomTimeLibraryItem(preparedLibraryItem);
          return;
        }
        const selectedOwners = new Set(liveElements.flatMap((element) => {
          if (!selectedElementIds[element.id]) return [];
          const ownerId = classroomTimeWidgetOwnerId(element);
          return ownerId ? [ownerId] : [];
        }));
        const prepared = attachProjectCalendarTransferCache(
          liveElements,
          currentProject,
          selectedOwners,
        );
        const preparedById = new Map(prepared.map((element) => [element.id, element]));
        const cacheByAnchorId = new Map<
          string,
          ClassroomTimeLibraryTransferIntent["cacheByAnchorId"] extends ReadonlyMap<string, infer Value>
            ? Value
            : never
        >();
        for (const element of liveElements) {
          const metadata = classroomTimeWidgetMetadata(element);
          if (
            !metadata
            || (metadata.kind !== "calendar" && metadata.kind !== "dashboard")
            || !selectedOwners.has(metadata.ownerId)
          ) continue;
          const preparedMetadata = classroomTimeWidgetMetadata(preparedById.get(element.id) ?? element);
          if (
            !preparedMetadata
            || (preparedMetadata.kind !== "calendar" && preparedMetadata.kind !== "dashboard")
            || preparedMetadata.calendar.transferCache === null
          ) continue;
          cacheByAnchorId.set(element.id, {
            ownerId: metadata.ownerId,
            kind: metadata.kind,
            transferCache: preparedMetadata.calendar.transferCache,
          });
        }
        pendingClassroomTimeLibraryTransferRef.current = cacheByAnchorId.size
          ? {
              baselineItemIds: new Set(libraryItemIdsRef.current),
              cacheByAnchorId,
              expiresAt: Date.now() + 5_000,
            }
          : null;
      }
    }
    if (target?.closest('[data-testid="lib-dropdown--load"]')) {
      // Own the native library chooser so its bytes and recursive shape are
      // checked before Excalidraw's migration/restore code can traverse them.
      const menuTrigger = editorHostRef.current?.querySelector<HTMLButtonElement>(
        '.layer-ui__library [data-testid="dropdown-menu-button"]',
      );
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      libraryInputRef.current?.click();
      // Stopping the native menu item's event also prevents Excalidraw from
      // clearing its internal open state. Close it after preserving the
      // synchronous user gesture used to launch the local file chooser.
      globalThis.queueMicrotask(() => {
        if (menuTrigger?.isConnected) menuTrigger.click();
      });
      return;
    }
    if (
      safeClipboardReadGuardRef.current
      || !target?.closest('.context-menu [data-testid="paste"]')
    ) return;
    event.preventDefault();
    event.stopPropagation();
    api?.setToast({ message: "Use Ctrl/⌘+V to paste local content safely." });
  }, [addPreparedClassroomTimeLibraryItem, api, prepareEditorClipboardProjection]);

  const generateNativeImageFileId = useCallback<NonNullable<ExcalidrawProps["generateIdForFile"]>>(
    async (file) => {
      const operation = beginSceneOperation();
      const cancelled = () => new DOMException(NATIVE_IMAGE_NOT_ADDED, "AbortError");
      if (!operation) throw cancelled();
      // A failed native insertion finalizes the editor's *current* tool.
      // Cancel at the page transition, while input is fenced, so a late
      // decoder cannot discard the next page's pending image or drawing.
      let onAbort: (() => void) | undefined;
      try {
        const fileId = await new Promise<string>((resolve, reject) => {
          onAbort = () => reject(cancelled());
          operation.signal.addEventListener("abort", onAbort, { once: true });
          void generateSafeLocalImageFileId(file, operation.signal).then(resolve, reject);
        });
        if (!isCurrentSceneOperation(operation)) throw cancelled();
        return fileId;
      } catch (error) {
        if (!isCurrentSceneOperation(operation) || isAbortLikeError(error)) throw cancelled();
        // Preflight and full decode failures both need a dismissible warning.
        const reason = error instanceof Error && error.message
          ? error.message.replace(/^A persisted (image|SVG) /, "This $1 ")
          : "Choose a different local image.";
        setErrorMessage(reason);
        throw new Error(NATIVE_IMAGE_NOT_ADDED, { cause: error });
      } finally {
        if (onAbort) operation.signal.removeEventListener("abort", onAbort);
        finishSceneOperation(operation);
      }
    },
    [beginSceneOperation, finishSceneOperation, isCurrentSceneOperation],
  );

  const handleEditorKeyDownCapture = useCallback((event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (sceneInputBlockedRef.current) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      return;
    }
    // Match Excalidraw's own shortcut gate. Selected-shape controls such
    // as radios accept keyboard focus but still trigger native exports.
    if (isWritableElement(event.target)) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    const exportModifier = /Mac|iPod|iPhone|iPad/.test(navigator.platform) ? event.metaKey : event.ctrlKey;
    if (event.key.toLowerCase() === "e" && event.shiftKey && exportModifier) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      void openNativeImageExport();
      return;
    }
    const copyAsPng = event.code === "KeyC" && event.altKey && event.shiftKey;
    if (
      ((event.ctrlKey || event.metaKey)
        && (event.key.toLowerCase() === "c" || event.key.toLowerCase() === "x"))
      || copyAsPng
    ) {
      // Excalidraw's keyboard Cut and Copy-as-PNG actions call clipboard
      // actions directly, so browsers do not consistently dispatch a DOM
      // clipboard event first. Project while the shortcut is in capture.
      if (!prepareEditorClipboardProjection(copyAsPng)) {
        event.preventDefault();
        event.stopPropagation();
        event.nativeEvent.stopImmediatePropagation();
        return;
      }
    }
    if (isEditableKeyboardTarget(event.target)) return;
    // Project Find owns keyboard interaction inside its query/results. Keep
    // editor-level shortcuts from consuming a focused button's activation.
    if (target?.closest(".project-find-panel")) return;
    if (
      !presentationRef.current
      && !event.ctrlKey
      && !event.metaKey
      && !event.altKey
      && !event.shiftKey
      && event.key.toLowerCase() === "b"
      && !target?.closest("[role='dialog']")
    ) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      startBucketFill();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      api?.setToast({ message: "External links are disabled in PatterDraw." });
    }
  }, [api, openNativeImageExport, prepareEditorClipboardProjection, startBucketFill]);

  const handleLinkOpen = useCallback<NonNullable<ExcalidrawProps["onLinkOpen"]>>((_element, event) => {
    event.preventDefault();
    api?.setToast({ message: "External links are disabled in PatterDraw." });
  }, [api]);

  const renderConstrainedFramePreview = useCallback((bounds: SlideFrameBounds) => {
    const preview = frameDragPreviewRef.current;
    const host = editorHostRef.current;
    if (!api || !preview || !host) return;
    const appState = api.getAppState();
    const hostBounds = host.getBoundingClientRect();
    const topLeft = sceneCoordsToViewportCoords(
      { sceneX: bounds.x, sceneY: bounds.y },
      appState,
    );
    const bottomRight = sceneCoordsToViewportCoords(
      { sceneX: bounds.x + bounds.width, sceneY: bounds.y + bounds.height },
      appState,
    );
    preview.hidden = false;
    preview.dataset.aspectRatio = slideFrameAspectRatioRef.current;
    preview.style.transform = `translate3d(${topLeft.x - hostBounds.left}px, ${topLeft.y - hostBounds.top}px, 0)`;
    preview.style.width = `${Math.max(0, bottomRight.x - topLeft.x)}px`;
    preview.style.height = `${Math.max(0, bottomRight.y - topLeft.y)}px`;
  }, [api]);

  const handleEditorPointerDownCapture = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (sceneInputBlockedRef.current) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      return;
    }
    classroomTimePointerActiveRef.current = true;
    const target = event.target instanceof Element ? event.target : null;
    const sidebarTrigger = target?.closest(".default-sidebar .sidebar-tab-trigger");
    const triggerList = sidebarTrigger?.parentElement;
    if (sidebarTrigger && triggerList?.querySelector(".sidebar-tab-trigger") === sidebarTrigger) {
      nativeCanvasSearchOpenRef.current = true;
    }
    captureMathInteractionPoint(event);
  }, [captureMathInteractionPoint]);

  useEffect(() => {
    const host = editorHostRef.current;
    if (!api || !host) return;
    return captureFreehandInput(host, api, () => sceneInputBlockedRef.current, (elementId) => {
      interruptedFreehandElementIdRef.current = elementId;
      commitCurrentLiveScenePersistence();
      flushAutosave(true);
    });
  }, [api, commitCurrentLiveScenePersistence, flushAutosave]);

  const slideBoundsForGesture = useCallback((gesture: SlideFrameGesture): SlideFrameBounds => {
    const aspectRatio = slideFrameAspectRatioValue(slideFrameAspectRatioRef.current);
    return aspectRatio
      ? frameBoundsFromDrag(gesture.origin, gesture.current, aspectRatio)
      : freeformFrameBoundsFromDrag(gesture.origin, gesture.current);
  }, []);

  const beginSlideFramePointer = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!api || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic browser tests and a few touch engines can omit capture
      // bookkeeping; the full-screen overlay still receives the gesture.
    }
    const origin = viewportCoordsToSceneCoords(
      { clientX: event.clientX, clientY: event.clientY },
      api.getAppState(),
    );
    slideFrameGestureRef.current = {
      current: origin,
      origin,
      pointerId: event.pointerId,
    };
    hideConstrainedFramePreview();
  }, [api, hideConstrainedFramePreview]);

  const updateSlideFramePointer = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = slideFrameGestureRef.current;
    if (!api || !gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    gesture.current = viewportCoordsToSceneCoords(
      { clientX: event.clientX, clientY: event.clientY },
      api.getAppState(),
    );
    const bounds = slideBoundsForGesture(gesture);
    if (bounds.width >= 1 && bounds.height >= 1) renderConstrainedFramePreview(bounds);
  }, [api, renderConstrainedFramePreview, slideBoundsForGesture]);

  const finishSlideFramePointer = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const gesture = slideFrameGestureRef.current;
    if (!api || !gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    gesture.current = viewportCoordsToSceneCoords(
      { clientX: event.clientX, clientY: event.clientY },
      api.getAppState(),
    );
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const bounds = slideBoundsForGesture(gesture);
    if (bounds.width >= 4 && bounds.height >= 4) {
      const frameId = createLocalId();
      pendingCreatedFrameIdRef.current = frameId;
      addSlideFrameAtBounds(api, bounds, `Slide ${(project?.slideOrder.length || 0) + 1}`, frameId);
    } else {
      api.setToast({ message: "Drag farther to create a slide." });
    }
    if (slideQuickDrawEnabledRef.current) {
      slideFrameGestureRef.current = null;
      hideConstrainedFramePreview();
      activateSlideFrameTool(api, slideFrameAspectRatioRef.current);
      return;
    }
    stopSlideFrameDrawing();
  }, [api, hideConstrainedFramePreview, project?.slideOrder.length, slideBoundsForGesture, stopSlideFrameDrawing]);

  useEffect(() => {
    const cancelOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && slideFrameDrawingActiveRef.current) {
        if (isEditableKeyboardTarget(event.target)) return;
        event.preventDefault();
        event.stopPropagation();
        stopSlideFrameDrawing();
      }
    };
    window.addEventListener("keydown", cancelOnEscape, true);
    return () => window.removeEventListener("keydown", cancelOnEscape, true);
  }, [stopSlideFrameDrawing]);

  const defaultSidebar = useMemo(() => (
    <DefaultSidebar>
      {featurePreferences.library ? (
        <>
          {isLibraryOpen ? <LibraryCapacityAdvice /> : null}
          <DefaultSidebar.TabTriggers>
            <Sidebar.TabTrigger
              tab={SCREENSHOT_SIDEBAR_TAB}
              aria-label="Screenshot Library"
              title="Screenshot Library"
            >
              <ScreenshotIcon />
            </Sidebar.TabTrigger>
          </DefaultSidebar.TabTriggers>
          <Sidebar.Tab tab={SCREENSHOT_SIDEBAR_TAB}>
            <ScreenshotLibrary
              busy={isScreenshotBusy}
              loading={isScreenshotLibraryLoading}
              items={screenshots}
              onCaptureArea={startScreenshotCapture}
              onCopy={copyScreenshot}
              onDelete={deleteScreenshot}
              onDownload={downloadScreenshot}
              onInsert={(item) => void insertScreenshot(item)}
            />
          </Sidebar.Tab>
        </>
      ) : null}
      {featurePreferences.projectFind && project ? (
        <>
          <DefaultSidebar.TabTriggers>
            <Sidebar.TabTrigger
              tab={PROJECT_FIND_SIDEBAR_TAB}
              aria-label="Project Find"
              title="Project Find"
            >
              <SearchIcon />
            </Sidebar.TabTrigger>
          </DefaultSidebar.TabTriggers>
          <Sidebar.Tab tab={PROJECT_FIND_SIDEBAR_TAB}>
            <ProjectFindPanel
              project={project}
              onActivate={activateProjectSearchResult}
              onClose={toggleProjectFind}
              onOpenCanvasSearch={openCurrentCanvasSearch}
            />
          </Sidebar.Tab>
        </>
      ) : null}
    </DefaultSidebar>
  ), [
    activateProjectSearchResult,
    copyScreenshot,
    deleteScreenshot,
    downloadScreenshot,
    featurePreferences.library,
    featurePreferences.projectFind,
    insertScreenshot,
    isLibraryOpen,
    isScreenshotBusy,
    isScreenshotLibraryLoading,
    openCurrentCanvasSearch,
    project,
    screenshots,
    startScreenshotCapture,
    toggleProjectFind,
  ]);

  const mathRenderMessage = featurePreferences.mathTools && isMathToolsOpen && busyMessage === UNIT_CIRCLE_BUSY_MESSAGE
    ? busyMessage : null;
  const showClassroomTimeOverlay = Boolean(
    api
    && selectedClassroomTime
    && !presentation
    && !isCleanFullscreen
    && !featurePreferences.obsCaptureArea
    && !classroomTimeDialog
    && !isMathToolsOpen
    && !isGeoGonOpen
    && !mathInteraction
    && !isScreenshotCaptureActive
    && !busyMessage
    && !nativeImageExportOpenRef.current
  );
  const livePresentationClassroomTimeSelection = presentation && api
    ? presentationClassroomTimeSelectionForLiveScene(
        presentationClassroomTimeSelection,
        api.getSceneElements(),
        {
          activeSceneId: project?.activeSceneId || null,
          hydratedSceneId: hydratedSceneIdRef.current,
          projectId: project?.id || null,
          switching: switchingSceneRef.current,
        },
      )
    : null;
  const showPresentationClassroomTimeControls = Boolean(
    livePresentationClassroomTimeSelection
    && !featurePreferences.obsCaptureArea
  );
  classroomTimeOverlayNeedsTicksRef.current = showClassroomTimeOverlay
    || showPresentationClassroomTimeControls;

  if (!project || !currentScene) return <div className="loading-screen">Opening PatterDraw…</div>;

  const slideRotationTarget = slideRotationTargetId
    ? project.slideOrder.find((slide) => slide.id === slideRotationTargetId) || null
    : null;

  const renderWorkspaceStatusControls = (variant: "footer" | "bottom") => (
    <WorkspaceStatusControls
      variant={variant}
      workspaceMode={workspaceMode}
      zoom={zoom}
      pdfPageIndex={pageIndex}
      pdfPageCount={pdfScenes.length}
      onOpenPdfPage={(index) => {
        const scene = pdfScenes[index];
        if (scene) {
          rememberCurrentPdfZoom();
          openScene(scene.id);
        }
      }}
      isPdfRailVisible={isPdfRailVisible}
      onShowPdfRail={showPdfRail}
      activeSlideIndex={activeSlideIndex}
      slideCount={project.slideOrder.length}
      onOpenSlide={(index) => {
        const slideId = project.slideOrder[index];
        if (slideId) openSlide(slideId);
      }}
      isSlideRailVisible={isSlideRailVisible}
      slideRailShowButtonRef={slideRailShowButtonRef}
      onShowSlideRail={showSlideRail}
      onHideFooter={() => setFeaturePreference("footer", false)}
      onEditorControl={clickEditorControl}
      onPresent={() => void startPresentation()}
      isPdfToolbarVisible={isPdfToolbarVisible}
      onTogglePdfToolbar={() => setIsPdfToolbarVisible((visible) => !visible)}
      obsCaptureArea={featurePreferences.obsCaptureArea}
      isFullscreen={isFullscreen}
      onToggleFullscreen={() => void toggleFullscreen()}
    />
  );

  const latestRecoverySnapshot = recoverySnapshots[0] ?? null;
  const visibleRecoverySnapshot = latestRecoverySnapshot
    && latestRecoverySnapshot.snapshotId !== dismissedRecoverySnapshotId
    ? latestRecoverySnapshot
    : null;
  const archiveReadinessWarning = archiveWorkerReadiness?.available === false
    ? archiveWorkerReadiness
    : null;
  const storageReadinessWarning = storageReadiness
    && storageReadiness.durableStorage !== "persisted"
    && storageReadiness.durableStorage !== "granted"
    ? storageReadiness
    : null;
  const showLocalReadinessBanner = Boolean(
    !presentation
    && !autosaveRecoveryDetail
    && (
      visibleRecoverySnapshot
      || (!localReadinessDismissed && (archiveReadinessWarning || storageReadinessWarning))
    ),
  );
  const visibleAutosaveWarning = autosaveWarning?.dismissed ? null : autosaveWarning?.message;
  const visibleAlarmReadWarning = alarmReadWarning
    ? "Cannot verify classroom alarms while device storage is unavailable. Timers may not alert."
    : null;
  const visibleErrorMessage = errorMessage ?? visibleAutosaveWarning ?? visibleAlarmReadWarning ?? (classroomAlarmStorageWarning === "visible"
    ? "A completed classroom alarm could not be saved on this device."
    : null);

  return (
    <div
      ref={shellRef}
      className={`app-shell ${workspaceModeClassName(workspaceMode)} ${workspaceMode === "slides" && !isSlideRailVisible ? "is-slide-rail-hidden" : ""} ${workspaceMode === "pdf" && !isPdfRailVisible ? "is-pdf-rail-hidden" : ""} ${workspaceMode === "pdf" && !isPdfToolbarVisible ? "is-pdf-toolbar-hidden" : ""} ${!isNavigationVisible ? "is-nav-hidden" : ""} ${!isFooterVisible ? "is-footer-hidden" : ""} ${!featurePreferences.projectFind ? "is-project-find-disabled" : ""} ${!featurePreferences.library ? "is-library-disabled" : ""} ${isProjectFindOpen ? "is-project-find-open" : ""} ${isLibraryOpen ? "is-library-open" : ""} ${featurePreferences.iconOnlyControls ? "is-icon-only-controls" : ""} ${featurePreferences.bottomInterface ? "is-bottom-interface" : ""} ${featurePreferences.obsCaptureArea ? "is-obs-capture-enabled" : ""} ${featurePreferences.obsCaptureArea && featurePreferences.obsShowCursor ? "is-obs-cursor-visible" : ""} ${isCleanFullscreen ? "is-clean-fullscreen" : ""} ${presentation && (presentationSlide || presentationPdfScene) ? "is-presenting" : ""}`}
      data-theme={editorTheme}
      style={{ "--pdf-rail-width": `${pdfRailWidth}px` } as CSSProperties}
    >
      {!presentation && isNavigationVisible && (
        <TopBar
          placement={featurePreferences.bottomInterface ? "bottom" : "top"}
          statusControls={featurePreferences.bottomInterface && isFooterVisible
            ? renderWorkspaceStatusControls("bottom")
            : undefined}
          title={project.title}
          status={saveStatus}
          featurePreferences={featurePreferences}
          pdfPreferences={pdfPreferences}
          themePreference={themePreference}
          onTitleChange={(title) => setProject((current) => current ? {
            ...current,
            title,
            titleMode: "custom",
            updatedAt: nowIso(),
          } : current)}
          onFeaturePreferenceChange={setFeaturePreference}
          onPdfPreferenceChange={setPdfPreference}
          onThemePreferenceChange={setThemePreference}
          boardBackground={workspaceMode !== "pdf" && api && !isSceneInputBlocked
            ? api.getAppState().viewBackgroundColor : undefined}
          onBoardBackgroundChange={(viewBackgroundColor) => {
            if (!api || switchingSceneRef.current || workspaceModeRef.current === "pdf"
              || currentSceneRef.current?.pdfPage || api.getAppState().viewBackgroundColor === viewBackgroundColor) return;
            api.updateScene({ appState: { viewBackgroundColor }, captureUpdate: CaptureUpdateAction.IMMEDIATELY });
          }}
          onOpenShortcutHelp={openShortcutHelp}
          onOpenRecentProjects={openRecentProjects}
          activeClassBlock={activeClass?.projectId === project.id ? activeClass.block : undefined}
          onOpenClassBlock={openClassBlock}
          onOpenRecoveryHistory={openRecoveryHistory}
          recoveryHistoryCount={recoverySnapshots.length}
          onRestoreFeaturePreferences={restoreFeaturePreferences}
          onRestorePdfPreferences={restorePdfPreferences}
          onOpen={() => inputRef.current?.click()}
          onSave={saveProjectFile}
          onMathTools={featurePreferences.obsCaptureArea ? undefined : openMathTools}
          mathToolsOpen={isMathToolsOpen}
          onClearBoard={requestBoardClear}
          clearBoardDisabled={!api || isSceneInputBlocked || boardClearProcessing || !!busyMessage}
          clearBoardButtonRef={clearBoardButtonRef}
          onEquation={openEquationEditor}
          onMermaid={openMermaidEditor}
          onExportAll={() => void runFullBoardExport()}
          onExportOptions={() => setExportOpen(true)}
          insertButtonRef={insertTriggerRef}
          exportOptionsButtonRef={exportOptionsTriggerRef}
          mode={workspaceMode}
          onModeChange={changeWorkspaceMode}
          pdfAvailable={pdfScenes.length > 0}
          libraryAvailable={Boolean(api)}
          libraryOpen={isLibraryOpen}
          onLibraryToggle={toggleLibrary}
          sizePositionOpen={isSizePositionOpen}
          onSizePositionToggle={toggleSizePosition}
          projectFindOpen={isProjectFindOpen}
          projectFindButtonRef={projectFindTriggerRef}
          onProjectFindToggle={toggleProjectFind}
          onHideStatusControls={featurePreferences.bottomInterface && isFooterVisible
            ? () => setFeaturePreference("footer", false)
            : undefined}
          onHide={() => setIsNavigationVisible(false)}
        />
      )}
      {autosaveRecoveryDetail && (
        <section
          className="autosave-recovery-banner"
          role="alert"
          aria-labelledby="autosave-recovery-title"
        >
          <div className="autosave-recovery-copy">
            <strong id="autosave-recovery-title">Autosave is paused</strong>
            <span>
              {autosaveRecoveryKind === "conflict" ? (
                <>Another tab saved a newer autosave. PatterDraw kept that newer stored copy and paused this tab, so this board is not saving automatically.</>
              ) : (
                <>Autosave could not be opened: {autosaveRecoveryDetail.replace(/[.!?]\s*$/, "")}. PatterDraw has not replaced that stored copy, and this temporary board is not saving automatically.</>
              )}
            </span>
          </div>
          <div className="autosave-recovery-actions">
            <button type="button" onClick={() => inputRef.current?.click()}>Open a replacement file</button>
            <button type="button" onClick={() => void saveProjectFile()}>Download this board</button>
            <button
              className="is-primary"
              type="button"
              onClick={() => void resumeAutosaveWithCurrentBoard()}
            >
              Use this board and resume autosave
            </button>
          </div>
        </section>
      )}
      {showLocalReadinessBanner && (
        <section
          className="autosave-recovery-banner local-readiness-banner"
          role={archiveReadinessWarning ? "alert" : "status"}
          aria-labelledby="local-readiness-title"
        >
          <div className="autosave-recovery-copy">
            <strong id="local-readiness-title">Protect your classroom work</strong>
            {archiveReadinessWarning && !localReadinessDismissed ? (
              <span>
                Portable project backup is not ready: {archiveReadinessWarning.message}
              </span>
            ) : null}
            {storageReadinessWarning && !localReadinessDismissed ? (
              <span>
                {storageReadinessWarning.durableStorage === "denied"
                  ? "This browser may remove local autosaves under storage pressure. You can ask it to protect PatterDraw data, and downloaded .patterdraw backups remain the safest copy."
                  : "This browser cannot guarantee durable local autosaves. Download .patterdraw backups often."}
              </span>
            ) : null}
            {visibleRecoverySnapshot ? (
              <span>
                A protected previous board is available: <strong>{visibleRecoverySnapshot.title}</strong>, saved {new Date(visibleRecoverySnapshot.capturedAt).toLocaleString()}.
              </span>
            ) : null}
          </div>
          <div className="autosave-recovery-actions">
            {archiveReadinessWarning && !localReadinessDismissed ? (
              <button
                type="button"
                disabled={localReadinessBusy}
                onClick={() => void retryArchiveWorkerReadiness()}
              >
                Retry backup check
              </button>
            ) : null}
            {storageReadinessWarning
              && !localReadinessDismissed
              && storageReadinessWarning.durableStorage !== "unsupported" ? (
                <button
                  type="button"
                  disabled={localReadinessBusy}
                  onClick={() => void requestLocalStorageProtection()}
                >
                  Protect local work
                </button>
              ) : null}
            {visibleRecoverySnapshot ? (
              <button
                type="button"
                disabled={localReadinessBusy}
                onClick={(event) => openRecoveryHistory(event.currentTarget)}
              >
                Recovery history ({recoverySnapshots.length})
              </button>
            ) : null}
            {visibleRecoverySnapshot ? (
              <button
                className="is-primary"
                type="button"
                disabled={localReadinessBusy}
                onClick={() => void recoverPreviousBoard(visibleRecoverySnapshot.snapshotId)}
              >
                Recover previous board
              </button>
            ) : null}
            <button
              type="button"
              disabled={localReadinessBusy}
              onClick={() => {
                setLocalReadinessDismissed(true);
                if (visibleRecoverySnapshot) {
                  setDismissedRecoverySnapshotId(visibleRecoverySnapshot.snapshotId);
                }
              }}
            >
              Dismiss
            </button>
          </div>
        </section>
      )}
      {!presentation && workspaceMode === "slides" && isSlideRailVisible && (
        <button
          className="slide-rail-backdrop"
          type="button"
          aria-label="Close slide navigator"
          onClick={hideSlideRail}
        />
      )}
      {!presentation && workspaceMode === "pdf" && isPdfRailVisible && (
        <button
          className="slide-rail-backdrop"
          type="button"
          aria-label="Close PDF page navigator"
          onClick={hidePdfRail}
        />
      )}
      {!presentation && workspaceMode === "slides" && isSlideRailVisible && (
        <SlideRail
          project={project}
          activeSlideId={activeSlideId}
          onAddSlide={addSlide}
          frameDrawingActive={isSlideFrameDrawingActive}
          onToggleFrameDrawing={toggleSlideFrameDrawing}
          quickDrawEnabled={project.slideQuickDrawEnabled === true}
          onToggleQuickDraw={toggleSlideQuickDraw}
          onOpenSlide={openSlideFromRail}
          onMoveSlide={reorderSlides}
          onRotateSlide={openSlideRotationDialog}
          onDeleteSlide={deleteSlide}
          onHide={hideSlideRail}
          framesVisible={areSlideFramesVisible}
          onToggleFrames={toggleSlideFrames}
          frameAspectRatio={project.slideFrameAspectRatio ?? "freeform"}
          onFrameAspectRatioChange={setSlideFrameAspectRatio}
          morphEnabled={project.slideMorphEnabled === true}
          morphDurationMs={normalizeSlideMorphDurationMs(project.slideMorphDurationMs)}
          onToggleMorph={toggleSlideMorph}
          onMorphDurationChange={setSlideMorphDuration}
        />
      )}
      {!presentation && workspaceMode === "pdf" && isPdfRailVisible && (
        <PdfPageRail
          key={project.id}
          project={project}
          pages={pdfScenes}
          activeSceneId={project.activeSceneId}
          thumbnailDataUrls={editorTheme === "dark" && pdfPreferences.darkPdfPreview
            ? darkPdfPreviewUrls
            : undefined}
          onOpenPage={openPdfPageFromRail}
          onMovePage={reorderPdfPage}
          onShiftPage={shiftPdfPagePosition}
          onOpenPdf={() => pdfOpenInputRef.current?.click()}
          onAddBlankPage={() => void addPdfPage()}
          onInsertPdfPages={openPdfInsertFilePicker}
          addPageTriggerRef={pdfInsertTriggerRef}
          pageActionsTriggerRef={pdfPageActionsTriggerRef}
          onDuplicatePage={duplicatePdfPageAction}
          onRotatePage={rotatePdfPageAction}
          onRequestClearAnnotations={requestPdfAnnotationClear}
          onDeletePage={deletePdfPage}
          onDeletePages={deletePdfPages}
          width={pdfRailWidth}
          onWidthChange={setPdfRailWidth}
          onHide={hidePdfRail}
        />
      )}
      <main
        className="editor-region"
        data-presentation-zoom={presentation ? zoom : undefined}
        data-slide-transition={presentation?.kind === "slides" ? (project.slideMorphEnabled === true ? "morph" : "none") : undefined}
        data-morph-duration-ms={presentation?.kind === "slides" ? normalizeSlideMorphDurationMs(project.slideMorphDurationMs) : undefined}
        onPointerDownCapture={syncPresentationInkOnPointerDown}
        onPointerUp={finishPresentationInkStroke}
        onPointerCancel={finishPresentationInkStroke}
      >
        {!presentation && !isNavigationVisible && (
          <button
            className="topbar-show"
            type="button"
            onClick={() => setIsNavigationVisible(true)}
            aria-label="Show navigation"
            title="Show navigation (Ctrl/⌘ + Shift + H)"
          >
            {featurePreferences.bottomInterface ? <ShowBottomBarIcon /> : <ShowTopBarIcon />}
          </button>
        )}
        {!presentation && !isFooterVisible && (
          <button
            className="footer-show"
            type="button"
            onClick={() => setFeaturePreference("footer", true)}
            aria-label="Show footer"
            title="Show footer (Ctrl/⌘ + Shift + F)"
          >
            <ShowBottomBarIcon />
          </button>
        )}
        {!presentation && workspaceMode === "slides" && !isSlideRailVisible && !isFooterVisible && (
          <button
            ref={slideRailShowButtonRef}
            className="slide-rail-show-floating"
            type="button"
            onClick={showSlideRail}
            aria-label="Show slide navigator"
            aria-controls="slide-rail"
            aria-expanded="false"
            title="Show slide navigator"
          >
            <ShowPanelIcon />
          </button>
        )}
        {!presentation && workspaceMode === "pdf" && !isPdfRailVisible && !isFooterVisible && (
          <button
            ref={pdfRailShowButtonRef}
            className="slide-rail-show-floating"
            type="button"
            onClick={showPdfRail}
            aria-label="Show PDF pages"
            aria-controls="pdf-page-rail"
            aria-expanded="false"
            title="Show PDF pages"
          >
            <ShowPanelIcon />
          </button>
        )}
        <div
          ref={editorHostRef}
          className={`editor-host ${isNativeZenMode ? "is-native-zen-mode" : ""} ${isScreenshotCaptureActive ? "is-screenshot-capture-active" : ""} ${isSlideFrameDrawingActive ? "is-slide-frame-drawing-active" : ""}`}
          aria-busy={isSceneInputBlocked || undefined}
          onClickCapture={handleEditorClickCapture}
          onKeyDownCapture={handleEditorKeyDownCapture}
          onPointerDownCapture={handleEditorPointerDownCapture}
          onDragStartCapture={handleEditorDragStartCapture}
          onDragEndCapture={handleEditorDragEndCapture}
          onDropCapture={handleEditorDropCapture}
          onCopyCapture={handleEditorCopyCapture}
          onCutCapture={handleEditorCopyCapture}
          onDragOver={handleScreenshotDragOver}
          onDrop={handleScreenshotDrop}
        >
          <Excalidraw
            key={editorRevision}
            excalidrawAPI={setApi}
            initialData={initialExcalidrawData}
            onChange={handleChange}
            onDuplicate={handleClassroomTimeDuplicate}
            onLibraryChange={handleLibraryChange}
            onPaste={handlePaste}
            onLinkOpen={handleLinkOpen}
            generateIdForFile={generateNativeImageFileId}
            aiEnabled={false}
            validateEmbeddable={validateEmbeddedContentUrl}
            renderEmbeddable={renderDisabledEmbeddable}
            isCollaborating={false}
            theme={editorTheme}
            UIOptions={CLASSROOM_UI_OPTIONS}
          >
            {featurePreferences.library || featurePreferences.projectFind ? defaultSidebar : null}
          </Excalidraw>
          {api && workspaceMode === "pdf" && currentScene?.pdfPage && pdfBytes[currentScene.pdfPage.documentId] ? (
            <PdfLinkOverlay
              key={`${project?.id}:${currentScene.id}`}
              api={api}
              workspace={currentScene.pdfPage}
              bytes={pdfBytes[currentScene.pdfPage.documentId]}
              enabled={!isSceneInputBlocked && !presentation && !isScreenshotCaptureActive}
            />
          ) : null}
          {isSceneInputBlocked ? (
            <div
              className="scene-hydration-input-guard"
              data-testid="scene-hydration-input-guard"
              role="status"
              aria-label="Opening canvas"
              aria-live="polite"
            >
              <span>Opening canvas…</span>
            </div>
          ) : null}
          {featurePreferences.obsCaptureArea && !presentation ? (
            <ObsCaptureGuide
              layout={workspaceMode === "pdf"
                ? "viewport"
                : featurePreferences.obsRecordVisibleCanvas
                  ? "visible"
                  : "widescreen"}
            />
          ) : null}
          {showClassroomTimeOverlay && selectedClassroomTime ? (
              <ClassroomTimeOverlay
                metadata={selectedClassroomTime.metadata}
                nowMs={classroomTimeNowMs}
                activeTarget={classroomTimeActiveTarget}
                completionNotice={null}
                onCommand={controlSelectedClassroomTimeWidget}
                onConvertToOrdinaryElements={() => removeSelectedClassroomTimeWidget("convert")}
                onCustomize={customizeSelectedClassroomTimeWidget}
                onDeleteWidget={() => removeSelectedClassroomTimeWidget("delete")}
                onDismissCompletion={dismissClassroomAlarmNotice}
                onDuplicate={duplicateSelectedClassroomTimeWidget}
              />
            ) : null}
          {!featurePreferences.obsCaptureArea && isSlideFrameDrawingActive && workspaceMode === "slides" && (
            <div
              className="slide-frame-draw-overlay"
              data-testid="slide-frame-draw-overlay"
              aria-label="Draw slide"
              onPointerDown={beginSlideFramePointer}
              onPointerMove={updateSlideFramePointer}
              onPointerUp={finishSlideFramePointer}
              onPointerCancel={stopSlideFrameDrawing}
            />
          )}
          <div
            ref={frameDragPreviewRef}
            className="slide-frame-drag-preview"
            data-testid="slide-frame-drag-preview"
            aria-hidden="true"
            hidden
          />
          {!featurePreferences.obsCaptureArea && isScreenshotCaptureActive && (
            <ScreenshotCaptureOverlay
              onCancel={cancelScreenshotCapture}
              onCapture={finishScreenshotCapture}
            />
          )}
          {!featurePreferences.obsCaptureArea && spinnerPointerAnimations.length > 0 && (
            <SpinnerPointerOverlay durationMs={SPINNER_ANIMATION_DURATION_MS} spinners={spinnerPointerAnimations} />
          )}
          {api && !featurePreferences.obsCaptureArea && (
            <>
              <StrokeWidthExtensions
                api={api}
                editorHost={editorHostRef.current}
                strokeWidth={strokeWidth}
              />
              {!presentation ? (
                <BucketFillMenuExtension
                  active={isBucketFillActive}
                  editorHost={editorHostRef.current}
                  onStart={startBucketFill}
                />
              ) : null}
              {featurePreferences.mathTools ? (
                <MathToolsMenuExtension
                  editorHost={editorHostRef.current}
                  onOpen={openMathTools}
                  onPrepareLasso={prepareLasso}
                  onStartLasso={startLasso}
                />
              ) : null}
              {featurePreferences.mathTools && !presentation && !mathInteraction && probabilitySelection ? (
                <ProbabilityRandomizer
                  isSpinning={isProbabilitySpinning}
                  summary={probabilitySelection}
                  onRandomize={randomizeSelectedProbabilityPieces}
                />
              ) : null}
            </>
          )}
          {api && !featurePreferences.obsCaptureArea && isLassoActive && lassoGeometryFactory && lassoInitialSelection && editorHostRef.current ? (
            <LassoOverlay
              api={api}
              createGeometrySnapshot={lassoGeometryFactory}
              editorHost={editorHostRef.current}
              initialSelection={lassoInitialSelection}
              onExit={finishLasso}
            />
          ) : null}
          {api && !featurePreferences.obsCaptureArea && isBucketFillActive && editorHostRef.current ? (
            <BucketFillOverlay
              api={api}
              editorHost={editorHostRef.current}
              onExit={finishBucketFill}
              onFill={fillBucketRegion}
            />
          ) : null}
          {!featurePreferences.obsCaptureArea && mathInteraction && (
            <MathInteractionOverlay
              editorHost={editorHostRef.current}
              kind={mathInteraction.kind}
              points={mathInteraction.points}
              compassOptions={mathInteraction.compassOptions}
              angleOptions={mathInteraction.angleOptions}
              transformationOptions={mathInteraction.transformationOptions}
              sourceElementCount={mathInteraction.sourceElementIds.length}
              onCancel={() => setMathInteraction(null)}
              onReset={() => setMathInteraction((current) => current ? { ...current, points: [] } : current)}
              onCommit={commitMathInteraction}
              onCompassOptionsChange={(options) => setMathInteraction((current) => current ? { ...current, compassOptions: options } : current)}
              onAngleOptionsChange={(options) => setMathInteraction((current) => current ? { ...current, angleOptions: options } : current)}
              onTransformationOptionsChange={(options) => setMathInteraction((current) => current ? { ...current, transformationOptions: options } : current)}
            />
          )}
        </div>
        {!presentation && !isCleanFullscreen && !(isFullscreen && featurePreferences.obsCaptureArea)
          && projectSizeAdvisory?.projectId === project.id && !projectSizeAdvisory.dismissed ? (
          <div className="project-size-advisory">
            <span role="status">This project is using at least 80% of its {MAX_PROJECT_BYTES / (1024 * 1024)} MiB limit. Save a backup. Starting a new project may improve performance.</span>
            <button type="button" aria-label="Dismiss project size advisory" onClick={() => {
              setProjectSizeAdvisory((current) => current && current === projectSizeAdvisory
                ? { ...current, dismissed: true }
                : current);
            }}>Dismiss</button>
          </div>
        ) : null}
        {!presentation && !featurePreferences.bottomInterface && isFooterVisible
          ? renderWorkspaceStatusControls("footer")
          : null}
      </main>
      {presentation && (presentationSlide || presentationPdfScene) && (
        <PresentationOverlay
          itemCount={presentation.kind === "pdf" ? pdfScenes.length : project.slideOrder.length}
          itemLabel={presentation.kind === "pdf" ? "Page" : "Slide"}
          index={presentation.index}
          tool={presentation.tool}
          inkColour={presentation.inkColour}
          inkWidth={presentation.inkWidth}
          classroomTime={showPresentationClassroomTimeControls && livePresentationClassroomTimeSelection ? {
            metadata: livePresentationClassroomTimeSelection.metadata,
            nowMs: classroomTimeNowMs,
            activeTarget: classroomTimeActiveTarget,
          } : null}
          onIndexChange={presentation.kind === "pdf" ? setPdfPresentationIndex : setPresentationIndex}
          onToolChange={setPresentationTool}
          onClassroomTimeCommand={controlSelectedClassroomTimeWidget}
          onClassroomTimeTargetChange={setClassroomTimeActiveTarget}
          onInkColourChange={setPresentationInkColour}
          onInkWidthChange={setPresentationInkWidth}
          onExit={stopPresentation}
          shortcutsPaused={isShortcutHelpOpen}
        />
      )}
      {isShortcutHelpOpen ? (
        <KeyboardShortcutsDialog
          onClose={() => setIsShortcutHelpOpen(false)}
          returnFocusRef={shortcutHelpReturnFocusRef}
        />
      ) : null}
      {isRecoveryHistoryOpen ? (
        <RecoveryHistoryDialog
          busy={localReadinessBusy}
          damagedSnapshotIds={damagedRecoverySnapshotIds}
          entries={recoverySnapshots}
          onClearAll={() => void clearRecoveryHistory()}
          onClose={() => setIsRecoveryHistoryOpen(false)}
          onDelete={(snapshotId) => void deleteRecoverySnapshot(snapshotId)}
          onRecover={(snapshotId) => void recoverPreviousBoard(snapshotId)}
          returnFocusRef={recoveryHistoryReturnFocusRef}
          status={recoveryHistoryStatus}
          unreadableHistory={recoveryHistoryUnreadable}
        />
      ) : null}
      <input
        ref={pdfOpenInputRef}
        className="visually-hidden"
        type="file"
        aria-label="Open PDF"
        accept=".pdf,application/pdf,application/octet-stream"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void handleFile(file);
        }}
      />
      <input
        ref={recentProjectFileInputRef}
        className="visually-hidden"
        type="file"
        aria-label="Open saved project archive"
        accept=".patterdraw,.canvasclassroom"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (!file) return;
          if (!/\.(?:patterdraw|canvasclassroom)$/i.test(file.name)) {
            setRecentProjectsError("Choose a .patterdraw or .canvasclassroom project file.");
            return;
          }
          if (autosaveSuspendedRef.current) {
            setRecentProjectsError("Resolve the autosave issue before switching projects.");
            return;
          }
          setIsRecentProjectsOpen(false);
          void handleFile(file);
        }}
      />
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        aria-label="Open project file"
        accept=".patterdraw,.canvasclassroom,.excalidraw,.pdf,application/pdf"
        onChange={(event) => event.target.files?.[0] && void handleFile(event.target.files[0])}
      />
      <input
        ref={pdfInsertInputRef}
        className="visually-hidden"
        type="file"
        multiple
        aria-label="Select PDFs to insert"
        accept=".pdf,application/pdf,application/octet-stream"
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files || []);
          event.currentTarget.value = "";
          if (files.length) void inspectPdfInsertFiles(files);
        }}
      />
      <input
        ref={libraryInputRef}
        className="visually-hidden"
        type="file"
        aria-label="Import personal library file"
        accept=".excalidrawlib,application/vnd.excalidrawlib+json"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) void importDroppedLibrary(file);
        }}
      />
      {pendingPdfInsert && pendingPdfCompatibilityImport?.context !== "batch" ? (
        <PdfInsertDialog
          files={pendingPdfInsert.files}
          remainingPageCapacity={project ? remainingProjectPdfPageCapacity(project) : 0}
          processing={pdfInsertProcessing}
          cancelling={pdfInsertCancelling}
          progress={pdfInsertProgress}
          onCancel={closePdfInsertDialog}
          onCancelProcessing={pdfInsertCommitStarted ? undefined : cancelPdfInsertion}
          onSubmit={(submission) => void submitPdfInsertion(submission)}
          returnFocusRef={pdfInsertTriggerRef}
        />
      ) : null}
      {pendingBoardClear ? (
        <ClearBoardDialog
          objectCount={pendingBoardClear.objectCount}
          slideCount={pendingBoardClear.slideCount}
          processing={boardClearProcessing}
          onCancel={() => { if (!boardClearProcessingRef.current) setPendingBoardClear(null); }}
          onConfirm={() => void confirmBoardClear()}
          returnFocusRef={clearBoardButtonRef}
        />
      ) : null}
      {isRecentProjectsOpen ? (
        <RecentProjectsDialog
          activeTitle={recentProjectTitle(project)}
          entries={recentProjectEntries?.filter((entry) => entry.id !== project.id) ?? null}
          error={recentProjectsError}
          busy={recentProjectsBusy}
          returnFocusRef={recentProjectsReturnFocusRef}
          onClose={() => setIsRecentProjectsOpen(false)}
          onNew={() => void switchRecentProject()}
          onSave={() => {
            setIsRecentProjectsOpen(false);
            void saveProjectFile();
          }}
          onOpenFile={() => recentProjectFileInputRef.current?.click()}
          onOpen={(id) => void switchRecentProject(id)}
          onRemove={(entry) => void removeRecentProject(entry)}
        />
      ) : null}
      {pendingProjectSwitch ? (
        <ProjectSwitchDialog
          currentProjectTitle={project.title}
          nextFileName={pendingProjectSwitch.file.name}
          processing={pendingProjectSwitch.processing}
          onCancel={cancelPendingProjectSwitch}
          onOpenWithoutBackup={() => void protectCurrentBoardAndOpen(false)}
          onBackupAndOpen={() => void protectCurrentBoardAndOpen(true)}
        />
      ) : null}
      {pendingPdfCompatibilityImport ? (
        <PdfCompatibilityImportDialog
          fileNames={[pendingPdfCompatibilityImport.file.name]}
          processing={pendingPdfCompatibilityImport.processing}
          recovery={pendingPdfCompatibilityImport.recovery}
          onCancel={cancelPdfCompatibilityImport}
          onRetrySafetyCheck={() => void retryPdfCompatibilitySafetyCheck()}
          onSelectConvertedCopy={(file) => void importPdfCompatibilityCopy(file)}
          returnFocusRef={pendingPdfCompatibilityImport.context === "batch"
            ? pdfInsertTriggerRef
            : undefined}
        />
      ) : null}
      {pendingPdfAnnotationClear ? (
        <ClearPdfAnnotationsDialog
          summaries={pendingPdfAnnotationClear.summaries}
          sourceName={pendingPdfAnnotationClear.sourceName}
          onCancel={closePdfAnnotationClearDialog}
          onConfirm={confirmPdfAnnotationClear}
          returnFocusRef={pdfPageActionsTriggerRef}
        />
      ) : null}
      {pendingVisualPdfFallback ? (
        <VisualPdfFallbackDialog
          onCancel={cancelVisualPdfFallback}
          onConfirm={confirmVisualPdfFallback}
          returnFocusRef={exportOptionsTriggerRef}
        />
      ) : null}
      {exportOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={closeExportDialog}>
          <section ref={exportDialogRef} className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-title" tabIndex={-1} onMouseDown={(event) => event.stopPropagation()}>
            <h2 id="export-title">More exports</h2>
            <p>Use Save for a complete project. Equations and classroom tools become static objects in .excalidraw files.</p>
            <button type="button" onClick={openNativeImageExport} disabled={!api?.getSceneElements().length}>
              <strong>Export image…</strong><span>Use Excalidraw’s image options for a selection or the complete active scene.</span>
            </button>
            <button type="button" onClick={() => void runFullBoardExport()} disabled={!api?.getSceneElements().length}>
              <strong>Full board PNG</strong><span>Everything on this board, including content outside the window. Editable scene data is embedded when supported.</span>
            </button>
            <button type="button" onClick={() => void runExcalidrawExport(false)} disabled={isSceneInputBlocked || !api?.getSceneElements().length}>
              <strong>Excalidraw file</strong>
              <span>{workspaceMode === "pdf"
                ? "Current page as a locked image with editable annotations, including off-page work."
                : "An editable .excalidraw drawing of the whole board, including off-screen work."}</span>
            </button>
            {api && Object.values(api.getAppState().selectedElementIds).some(Boolean) && (
              <button type="button" onClick={() => void runExcalidrawExport(true)} disabled={isSceneInputBlocked}>
                <strong>Excalidraw selection</strong><span>Only the selected objects and their labels as an editable .excalidraw file.</span>
              </button>
            )}
            {workspaceMode === "slides" && (
              <>
                <button type="button" onClick={() => void runPdfExport("slides")} disabled={!project.slideOrder.length}>
                  <strong>Presentation PDF</strong><span>One ordered frame per slide.</span>
                </button>
                <button type="button" onClick={() => void runPptxExport()} disabled={!project.slideOrder.length}>
                  <strong>PowerPoint (.pptx)</strong><span>High-fidelity visual slides for PowerPoint, Keynote, or Google Slides. Slide contents are not individually editable.</span>
                </button>
              </>
            )}
            <button type="button" onClick={() => void runPdfExport("expand")} disabled={!Object.keys(project.pdfDocuments).length}>
              <strong>Annotated PDF — expand pages</strong><span>Keep original scale and grow pages to include off-page writing.</span>
            </button>
            <button type="button" onClick={() => void runPdfExport("openboard-fit")} disabled={!Object.keys(project.pdfDocuments).length}>
              <strong>Annotated PDF — fit like OpenBoard</strong><span>Keep original paper size and scale all visible content to fit.</span>
            </button>
            <button className="dialog-cancel" type="button" onClick={closeExportDialog}>Cancel</button>
          </section>
        </div>
      )}
      {slideRotationTarget && !presentation ? (
        <SlideRotationDialog
          slideTitle={slideRotationTarget.title}
          onCancel={cancelSlideRotation}
          onSubmit={applySlideRotation}
          returnFocusRef={slideRotationReturnFocusRef}
        />
      ) : null}
      {equationEditor && (
        <EquationDialog
          initialSource={equationEditor.initialSource}
          editing={!!equationEditor.targetId}
          onCancel={() => setEquationEditor(null)}
          onSubmit={insertEquation}
          returnFocusRef={insertTriggerRef}
        />
      )}
      {mermaidEditor && (
        <MermaidDialog
          initialSource={mermaidEditor.initialSource}
          editing={!!mermaidEditor.targetDiagramId}
          canvasReady={!isSceneInputBlocked && !!api && project?.id === mermaidEditor.projectId
            && project.activeSceneId === mermaidEditor.sceneId}
          onCancel={() => setMermaidEditor(null)}
          onSubmit={insertMermaid}
          returnFocusRef={insertTriggerRef}
        />
      )}
      {featurePreferences.mathTools && isMathToolsOpen ? (
        <MathToolsDialog
          editorHost={editorHostRef.current}
          renderMessage={mathRenderMessage}
          initialConfiguration={mathToolEdit?.initialConfiguration}
          getViewport={mathToolViewport}
          onCancel={closeMathTools}
          calculatorOpen={isCalculatorOpen}
          onToggleCalculator={() => {
            focusAfterMathToolsRef.current = isCalculatorOpen ? "trigger" : null;
            setCalculatorLoaded(true);
            setIsCalculatorOpen((open) => !open);
            setIsMathToolsOpen(false);
            setMathToolEdit(null);
          }}
          onOpenGeoGon={openGeoGon}
          onOpenClassroomTimeTool={openClassroomTimeTool}
          onInsert={insertMathTool}
          onStartInteraction={startMathInteraction}
        />
      ) : null}
      {calculatorLoaded ? (
        <Suspense fallback={null}>
          <CalculatorPanel
            editorHost={editorHostRef.current}
            onBeginScreenDrag={beginCalculatorScreenDrag}
            visible={isCalculatorOpen && featurePreferences.mathTools && !presentation && !featurePreferences.obsCaptureArea}
            onReturnFocus={() => editorHostRef.current?.querySelector<HTMLElement>(".excalidraw")?.focus()}
            onClose={() => {
              setIsCalculatorOpen(false);
              editorHostRef.current?.querySelector<HTMLElement>(".excalidraw")?.focus();
            }}
          />
        </Suspense>
      ) : null}
      {classroomTimeDialog && !presentation && !featurePreferences.obsCaptureArea ? (
        <ClassroomTimeDialog
          key={classroomTimeDialog.metadata.ownerId}
          metadata={classroomTimeDialog.metadata}
          mode={classroomTimeDialog.mode}
          boardTheme={editorTheme}
          alarmMuted={classroomTimePreferences.muted}
          alarmVolume={classroomTimePreferences.masterVolume}
          projectEventCount={project.projectCalendar?.events.length ?? 0}
          deviceEventCount={deviceClassroomCalendar.events.length}
          onAlarmPreferencesChange={setClassroomAlarmPreferences}
          onCancel={() => setClassroomTimeDialog(null)}
          onCreateCalendarEvent={createClassroomTimeCalendarEvent}
          onRestoreDefaults={restoreClassroomTimeWidgetDefaults}
          onSubmit={submitClassroomTimeWidget}
          onTestAlarm={testClassroomAlarm}
          onUseAsDefault={saveClassroomTimeDefaults}
        />
      ) : null}
      {featurePreferences.mathTools && isGeoGonOpen ? (
        <GeoGonDialog
          onCancel={closeGeoGon}
          onInsert={insertGeoGonSvg}
        />
      ) : null}
      {busyMessage && !mathRenderMessage && (
        <div className="busy-overlay" role="status">
          <span className="spinner" />
          <span>{busyMessage}</span>
          {busyCanCancel ? (
            <button type="button" onClick={() => busyCancelRef.current?.()}>Cancel</button>
          ) : null}
        </div>
      )}
      {visibleErrorMessage && (
        <div className="error-toast" role="alert">
          <span>{visibleErrorMessage}</span>
          <button type="button" onClick={() => {
            if (errorMessage) {
              setErrorMessage(null);
            } else if (visibleAutosaveWarning) {
              setAutosaveWarning((current) => current === autosaveWarning && current
                ? { ...current, dismissed: true }
                : current);
            } else if (alarmReadWarning) {
              setAlarmReadWarning(false);
            } else {
              setClassroomAlarmStorageWarning((current) => current === "visible" ? "dismissed" : current);
            }
          }}>Dismiss</button>
        </div>
      )}
      {(classroomTimeConfirmationToast || pdfUndoToast || classroomTimeAlarmNotice) && (
        <div className="app-toast-stack" style={{ pointerEvents: "none" }}>
          {classroomTimeConfirmationToast && (
            <div className="pdf-annotation-clear-toast app-toast" role="status">
              <span>{classroomTimeConfirmationToast.message}</span>
            </div>
          )}
          {pdfUndoToast && (
            <div className="pdf-annotation-clear-toast app-toast app-toast--pdf-undo" role="status" style={{ pointerEvents: "auto" }}>
              <span>
                {pdfUndoToast.kind === "clear-annotations" ? (
                  <>
                    Cleared {pdfUndoToast.annotationCount} {pdfUndoToast.annotationCount === 1 ? "annotation" : "annotations"}
                    {" from "}{pdfUndoToast.affectedPageCount} {pdfUndoToast.affectedPageCount === 1 ? "page" : "pages"}
                  </>
                ) : pdfUndoToast.kind === "delete-pages" ? (
                  <>
                    Removed {pdfUndoToast.deletedPageNumbers.length} selected {pdfUndoToast.deletedPageNumbers.length === 1 ? "page" : "pages"}
                  </>
                ) : (
                  <>Deleted output page {pdfUndoToast.deletedPageNumber}</>
                )}
              </span>
              <span aria-hidden="true">—</span>
              <button type="button" onClick={undoPendingPdfAction}>Undo</button>
            </div>
          )}
          {classroomTimeAlarmNotice && (
            <div className="pdf-annotation-clear-toast app-toast app-toast--classroom-alarm" role="alert" style={{ pointerEvents: "auto" }}>
              <strong>Time is up</strong>
              <span>{classroomTimeAlarmNotice.message}</span>
              {classroomTimeAlarmNotice.blocked
                && !classroomTimeAlarmNotice.deliveryPending
                && !featurePreferences.obsCaptureArea ? (
                <button type="button" onClick={enableClassroomAlarmSound}>Enable sound</button>
              ) : null}
              {classroomTimeAlarmNoticeCanDismiss(classroomTimeAlarmNotice)
                && !featurePreferences.obsCaptureArea ? (
                <button type="button" onClick={dismissClassroomAlarmNotice}>Dismiss</button>
              ) : null}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
