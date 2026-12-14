import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { ClassroomProject } from "../../types";
import {
  CLASSROOM_ALARM_CATCHUP_WINDOW_MS,
  applyClassroomAlarmCancellationAuthority,
  hasClassroomAlarmDeliveredGeneration,
  isClassroomAlarmJobCancelled,
  type ClassroomAlarmJobV1,
  type ClassroomAlarmRegistryV1,
} from "./alarms";
import {
  activeClassroomTimeAlarmDescriptors,
  type ClassroomTimeAlarmDescriptor,
} from "./app-runtime";
import { MAX_ACTIVE_ALARM_JOBS } from "./constants";
import {
  classroomTimeWidgetAnchorCustomData,
  classroomTimeWidgetMetadata,
} from "./scene";
import {
  ALARM_TONES,
  classroomRuntimeGenerationCreatedAtMs,
  parseClassroomPomodoroRuntime,
  parseClassroomTimerRuntime,
  pomodoroPhaseDurationMs,
  type ClassroomPomodoroRuntimeV1,
  type ClassroomTimeWidgetMetadataV1,
  type ClassroomTimerRuntimeV1,
} from "./types";

/**
 * Per-tab recovery for the registry-first / IndexedDB-later publication window.
 *
 * A local timer control makes its alarm job pending in the shared registry
 * before the project carrying the same generation reaches IndexedDB. If this
 * tab crashes or reloads inside that window, startup would otherwise see an
 * older saved project and a newer pending job, and fence the tab as stale.
 *
 * Before a job becomes pending, the authoring tab records the exact generation
 * together with the target runtime and the autosave base it observed. Startup
 * may copy that runtime back only when every durable fact still proves that
 * nothing else intervened. All failures keep today's stale-generation fence.
 */
export const UNSAVED_ALARM_GENERATION_STORAGE_KEY = "patterdraw:classroom-alarm-unsaved-generations:v1";
export const UNSAVED_ALARM_GENERATION_LOCK_PREFIX = "patterdraw:classroom-alarm-unsaved-generations:v1:tab:";
export const MAX_UNSAVED_ALARM_GENERATION_MARKERS = MAX_ACTIVE_ALARM_JOBS;
export const MAX_UNSAVED_ALARM_GENERATION_BYTES = 64 * 1_024;
/** A marker cannot help once its job has left the registry's catch-up window. */
export const UNSAVED_ALARM_GENERATION_RETENTION_MS = CLASSROOM_ALARM_CATCHUP_WINDOW_MS;

const MAX_ID_LENGTH = 256;
const MAX_LABEL_LENGTH = 512;
const MAX_TOKEN_LENGTH = 128;
const TARGETS = ["timer", "pomodoro"] as const;
const WIDGET_KINDS = ["timer", "pomodoro", "dashboard"] as const;

export type UnsavedAlarmGenerationStorage = Pick<Storage, "getItem" | "setItem">
  & Partial<Pick<Storage, "removeItem">>;

export interface UnsavedAlarmGenerationBase {
  revision: string;
  manifestHash: string;
}

export type UnsavedAlarmGenerationJob = Pick<
  ClassroomTimeAlarmDescriptor,
  | "id"
  | "sourceProjectId"
  | "ownerId"
  | "widgetKind"
  | "target"
  | "label"
  | "deadlineMs"
  | "createdAtMs"
  | "tone"
  | "repeat"
>;

export interface UnsavedAlarmGenerationMarkerV1 {
  version: 1;
  /** Random per-document token; its Web Lock is held while the author lives. */
  tabToken: string;
  writtenAtMs: number;
  /** Autosave revision and manifest this tab had observed when it published. */
  base: UnsavedAlarmGenerationBase;
  job: UnsavedAlarmGenerationJob;
  /** The exact target runtime published with `job`. */
  runtime: ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1;
  /**
   * Duration setting of the runtime's own phase. A minute adjustment extends
   * it together with the runtime, so the runtime alone may not validate
   * against the older saved settings.
   */
  targetDurationMs: number;
}

interface UnsavedAlarmGenerationStoreV1 {
  version: 1;
  markers: UnsavedAlarmGenerationMarkerV1[];
}

export type UnsavedAlarmGenerationRejection =
  | "author-alive"
  | "base-mismatch"
  | "registry-unavailable"
  | "registry-mismatch"
  | "owner-not-unique"
  | "project-newer"
  | "runtime-invalid"
  | "descriptor-mismatch";

export interface UnsavedAlarmGenerationAdoption {
  project: ClassroomProject;
  /** Markers whose runtime was copied into `project`. */
  adopted: readonly UnsavedAlarmGenerationMarkerV1[];
  /** Markers whose exact generation the loaded project already contains. */
  satisfied: readonly UnsavedAlarmGenerationMarkerV1[];
  rejected: readonly {
    marker: UnsavedAlarmGenerationMarkerV1;
    reason: UnsavedAlarmGenerationRejection;
  }[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(value: Record<string, unknown>, required: readonly string[], optional: readonly string[] = []): boolean {
  const keys = Object.keys(value);
  return required.every((key) => Object.prototype.hasOwnProperty.call(value, key))
    && keys.every((key) => required.includes(key) || optional.includes(key));
}

function isTimestamp(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isBoundedString(value: unknown, maxLength: number): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= maxLength;
}

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && (options as readonly string[]).includes(value);
}

function parseBase(value: unknown): UnsavedAlarmGenerationBase | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ["revision", "manifestHash"])) return null;
  if (!isBoundedString(value.revision, MAX_ID_LENGTH) || !isBoundedString(value.manifestHash, MAX_ID_LENGTH)) {
    return null;
  }
  return { revision: value.revision, manifestHash: value.manifestHash };
}

function parseJob(value: unknown): UnsavedAlarmGenerationJob | null {
  const keys = ["id", "sourceProjectId", "ownerId", "widgetKind", "target", "label", "deadlineMs", "createdAtMs", "tone", "repeat"];
  if (!isRecord(value) || !hasOnlyKeys(value, keys)) return null;
  if (!isBoundedString(value.sourceProjectId, MAX_ID_LENGTH)
    || !isBoundedString(value.ownerId, MAX_ID_LENGTH)
    || !isOneOf(value.widgetKind, WIDGET_KINDS)
    || !isOneOf(value.target, TARGETS)
    || value.id !== `${value.ownerId}:${value.target}`
    || typeof value.label !== "string"
    || value.label.length > MAX_LABEL_LENGTH
    || !isTimestamp(value.deadlineMs)
    || !isTimestamp(value.createdAtMs)
    || value.createdAtMs > value.deadlineMs
    || !isOneOf(value.tone, ALARM_TONES)
    || typeof value.repeat !== "boolean") return null;
  if (value.widgetKind !== "dashboard" && value.widgetKind !== value.target) return null;
  return {
    id: value.id,
    sourceProjectId: value.sourceProjectId,
    ownerId: value.ownerId,
    widgetKind: value.widgetKind,
    target: value.target,
    label: value.label,
    deadlineMs: value.deadlineMs,
    createdAtMs: value.createdAtMs,
    tone: value.tone,
    repeat: value.repeat,
  };
}

/**
 * Structural validation only. Settings-bound limits are checked again when a
 * marker is adopted, against the saved widget it would be copied into.
 */
function parseRuntime(
  value: unknown,
  job: UnsavedAlarmGenerationJob,
  targetDurationMs: number,
): ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1 | null {
  if (!isRecord(value)) return null;
  const runtime = job.target === "timer"
    ? parseClassroomTimerRuntime(value, targetDurationMs)
    : isOneOf(value.phase, ["focus", "short-break", "long-break"] as const)
      ? parseClassroomPomodoroRuntime(value, {
        focusDurationMs: targetDurationMs,
        shortBreakDurationMs: targetDurationMs,
        longBreakDurationMs: targetDurationMs,
        cyclesBeforeLongBreak: 4,
        autoStartFocus: false,
        autoStartBreaks: false,
        progressStyle: "none",
      })
      : null;
  if (!runtime || !runtimeCarriesJob(runtime, job)) return null;
  return runtime;
}

function runtimeCarriesJob(
  runtime: ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1,
  job: Pick<UnsavedAlarmGenerationJob, "deadlineMs" | "createdAtMs">,
): boolean {
  return runtime.status === "running"
    && runtime.deadlineMs === job.deadlineMs
    && classroomRuntimeGenerationCreatedAtMs(runtime) === job.createdAtMs;
}

export function parseUnsavedAlarmGenerationMarker(value: unknown): UnsavedAlarmGenerationMarkerV1 | null {
  if (!isRecord(value)
    || !hasOnlyKeys(value, ["version", "tabToken", "writtenAtMs", "base", "job", "runtime", "targetDurationMs"])
    || value.version !== 1
    || !isBoundedString(value.tabToken, MAX_TOKEN_LENGTH)
    || !isTimestamp(value.writtenAtMs)
    || !isTimestamp(value.targetDurationMs)
    || value.targetDurationMs <= 0) return null;
  const base = parseBase(value.base);
  const job = parseJob(value.job);
  if (!base || !job) return null;
  const runtime = parseRuntime(value.runtime, job, value.targetDurationMs);
  if (!runtime) return null;
  return {
    version: 1,
    tabToken: value.tabToken,
    writtenAtMs: value.writtenAtMs,
    base,
    job,
    runtime,
    targetDurationMs: value.targetDurationMs,
  };
}

function markerExpired(marker: UnsavedAlarmGenerationMarkerV1, nowMs: number): boolean {
  return marker.job.deadlineMs + UNSAVED_ALARM_GENERATION_RETENTION_MS < nowMs;
}

function markerKey(marker: Pick<UnsavedAlarmGenerationMarkerV1, "tabToken" | "job">): string {
  return `${marker.tabToken}\u0000${identityKey(marker.job)}`;
}

function identityKey(identity: Pick<UnsavedAlarmGenerationJob, "sourceProjectId" | "ownerId" | "target">): string {
  return `${identity.sourceProjectId}:${identity.ownerId}:${identity.target}`;
}

function compareGeneration(
  left: Pick<UnsavedAlarmGenerationJob, "createdAtMs" | "deadlineMs">,
  right: Pick<UnsavedAlarmGenerationJob, "createdAtMs" | "deadlineMs">,
): number {
  if (left.createdAtMs !== right.createdAtMs) return left.createdAtMs < right.createdAtMs ? -1 : 1;
  if (left.deadlineMs !== right.deadlineMs) return left.deadlineMs < right.deadlineMs ? -1 : 1;
  return 0;
}

export function unsavedAlarmGenerationJobMatches(
  job: UnsavedAlarmGenerationJob | ClassroomAlarmJobV1 | ClassroomTimeAlarmDescriptor,
  expected: UnsavedAlarmGenerationJob,
): boolean {
  return job.id === expected.id
    && job.sourceProjectId === expected.sourceProjectId
    && job.ownerId === expected.ownerId
    && job.widgetKind === expected.widgetKind
    && job.target === expected.target
    && job.label === expected.label
    && job.deadlineMs === expected.deadlineMs
    && job.createdAtMs === expected.createdAtMs
    && job.tone === expected.tone
    && job.repeat === expected.repeat;
}

function bounded(
  markers: readonly UnsavedAlarmGenerationMarkerV1[],
  nowMs: number,
): UnsavedAlarmGenerationMarkerV1[] {
  // One marker per author tab and alarm identity; the latest write wins.
  const byKey = new Map<string, UnsavedAlarmGenerationMarkerV1>();
  for (const marker of markers) {
    if (markerExpired(marker, nowMs)) continue;
    const key = markerKey(marker);
    byKey.delete(key);
    byKey.set(key, marker);
  }
  let kept = [...byKey.values()]
    .sort((left, right) => left.writtenAtMs - right.writtenAtMs)
    .slice(-MAX_UNSAVED_ALARM_GENERATION_MARKERS);
  while (kept.length && serializedBytes({ version: 1, markers: kept }) > MAX_UNSAVED_ALARM_GENERATION_BYTES) {
    kept = kept.slice(1);
  }
  return kept;
}

function serializedBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

/** Never throws. Unreadable or malformed storage reads as having no markers. */
export function readUnsavedAlarmGenerationMarkers(
  storage: UnsavedAlarmGenerationStorage | null,
): readonly UnsavedAlarmGenerationMarkerV1[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY);
    if (raw === null || raw.length > MAX_UNSAVED_ALARM_GENERATION_BYTES * 2) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed) || parsed.version !== 1 || !Array.isArray(parsed.markers)) return [];
    return parsed.markers
      .slice(0, MAX_UNSAVED_ALARM_GENERATION_MARKERS * 2)
      .map(parseUnsavedAlarmGenerationMarker)
      .filter((marker): marker is UnsavedAlarmGenerationMarkerV1 => marker !== null);
  } catch {
    return [];
  }
}

/** Never throws. Returns whether storage now holds exactly `markers` (bounded). */
export function writeUnsavedAlarmGenerationMarkers(
  storage: UnsavedAlarmGenerationStorage | null,
  markers: readonly UnsavedAlarmGenerationMarkerV1[],
  nowMs: number,
): boolean {
  if (!storage) return false;
  try {
    const kept = bounded(markers, nowMs);
    if (!kept.length) {
      if (storage.removeItem) storage.removeItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY);
      else storage.setItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY, JSON.stringify({ version: 1, markers: [] }));
      return true;
    }
    const store: UnsavedAlarmGenerationStoreV1 = { version: 1, markers: kept };
    storage.setItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY, JSON.stringify(store));
    return true;
  } catch {
    return false;
  }
}

function targetRuntime(
  metadata: ClassroomTimeWidgetMetadataV1,
  target: UnsavedAlarmGenerationJob["target"],
): ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1 | null {
  if (metadata.kind === "timer") return target === "timer" ? metadata.runtime : null;
  if (metadata.kind === "pomodoro") return target === "pomodoro" ? metadata.runtime : null;
  if (metadata.kind === "dashboard") return target === "timer" ? metadata.timerRuntime : metadata.pomodoroRuntime;
  return null;
}

function targetDurationMs(
  metadata: ClassroomTimeWidgetMetadataV1,
  target: UnsavedAlarmGenerationJob["target"],
  runtime: ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1,
): number | null {
  if (metadata.kind !== "timer" && metadata.kind !== "pomodoro" && metadata.kind !== "dashboard") return null;
  if (target === "timer") return metadata.kind === "pomodoro" ? null : metadata.timer.durationMs;
  if (metadata.kind === "timer" || !("phase" in runtime)) return null;
  return pomodoroPhaseDurationMs(metadata.pomodoro, runtime.phase);
}

function withTargetTiming(
  metadata: ClassroomTimeWidgetMetadataV1,
  target: UnsavedAlarmGenerationJob["target"],
  runtime: ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1,
  durationMs: number,
): ClassroomTimeWidgetMetadataV1 | null {
  if (target === "timer") {
    if ("phase" in runtime) return null;
    const timer = metadata.kind === "timer" || metadata.kind === "dashboard"
      ? { ...metadata.timer, durationMs }
      : null;
    const parsed = timer && parseClassroomTimerRuntime(runtime, durationMs);
    if (!timer || !parsed) return null;
    if (metadata.kind === "timer") return { ...metadata, timer, runtime: parsed };
    if (metadata.kind === "dashboard") return { ...metadata, timer, timerRuntime: parsed };
    return null;
  }
  if (!("phase" in runtime) || (metadata.kind !== "pomodoro" && metadata.kind !== "dashboard")) return null;
  const field = runtime.phase === "focus"
    ? "focusDurationMs"
    : runtime.phase === "short-break"
      ? "shortBreakDurationMs"
      : "longBreakDurationMs";
  const pomodoro = { ...metadata.pomodoro, [field]: durationMs };
  const parsed = parseClassroomPomodoroRuntime(runtime, pomodoro);
  if (!parsed) return null;
  return metadata.kind === "pomodoro"
    ? { ...metadata, pomodoro, runtime: parsed }
    : { ...metadata, pomodoro, pomodoroRuntime: parsed };
}

function syntheticAnchor(metadata: ClassroomTimeWidgetMetadataV1): ExcalidrawElement {
  // Only the anchor marker matters to the canonical descriptor projection.
  return {
    type: "image",
    isDeleted: false,
    customData: { classroomTimeWidget: metadata },
  } as unknown as ExcalidrawElement;
}

function exactDescriptor(
  projectId: string,
  metadata: ClassroomTimeWidgetMetadataV1,
  job: UnsavedAlarmGenerationJob,
): ClassroomTimeAlarmDescriptor | null {
  return activeClassroomTimeAlarmDescriptors(projectId, [syntheticAnchor(metadata)])
    .find((descriptor) => unsavedAlarmGenerationJobMatches(descriptor, job)) ?? null;
}

function pickJob(job: UnsavedAlarmGenerationJob): UnsavedAlarmGenerationJob {
  return {
    id: job.id,
    sourceProjectId: job.sourceProjectId,
    ownerId: job.ownerId,
    widgetKind: job.widgetKind,
    target: job.target,
    label: job.label,
    deadlineMs: job.deadlineMs,
    createdAtMs: job.createdAtMs,
    tone: job.tone,
    repeat: job.repeat,
  };
}

/**
 * Builds the marker for one published generation from the exact widget
 * metadata that carries it, or null when the metadata does not carry exactly
 * that generation.
 */
export function createUnsavedAlarmGenerationMarker(input: {
  tabToken: string;
  base: UnsavedAlarmGenerationBase | null;
  projectId: string;
  metadata: ClassroomTimeWidgetMetadataV1;
  job: UnsavedAlarmGenerationJob;
  nowMs: number;
}): UnsavedAlarmGenerationMarkerV1 | null {
  const { base, job, metadata } = input;
  if (!base || !isBoundedString(input.tabToken, MAX_TOKEN_LENGTH) || !isTimestamp(input.nowMs)) return null;
  if (job.sourceProjectId !== input.projectId || metadata.ownerId !== job.ownerId) return null;
  const descriptor = exactDescriptor(input.projectId, metadata, job);
  const runtime = targetRuntime(metadata, job.target);
  if (!descriptor || !runtime || !runtimeCarriesJob(runtime, job)) return null;
  const durationMs = targetDurationMs(metadata, job.target, runtime);
  if (durationMs === null) return null;
  return parseUnsavedAlarmGenerationMarker({
    version: 1,
    tabToken: input.tabToken,
    writtenAtMs: input.nowMs,
    base: { revision: base.revision, manifestHash: base.manifestHash },
    job: pickJob(job),
    runtime: JSON.parse(JSON.stringify(runtime)) as unknown,
    targetDurationMs: durationMs,
  });
}

/** Never throws. Upserts one marker for its tab and identity. */
export function recordUnsavedAlarmGenerationMarker(
  storage: UnsavedAlarmGenerationStorage | null,
  marker: UnsavedAlarmGenerationMarkerV1,
  nowMs: number,
): boolean {
  if (!storage) return false;
  const existing = readUnsavedAlarmGenerationMarkers(storage);
  return writeUnsavedAlarmGenerationMarkers(storage, [...existing, marker], nowMs);
}

interface OwnerLocation {
  sceneId: string;
  index: number;
  element: Record<string, unknown>;
  metadata: ClassroomTimeWidgetMetadataV1;
}

function locateOwners(project: ClassroomProject, ownerId: string): OwnerLocation[] {
  const found: OwnerLocation[] = [];
  for (const [sceneId, scene] of Object.entries(project.scenes)) {
    scene.elements.forEach((element, index) => {
      const typed = element as unknown as ExcalidrawElement;
      if (typed.isDeleted) return;
      const metadata = classroomTimeWidgetMetadata(typed);
      if (metadata?.ownerId === ownerId) found.push({ sceneId, index, element, metadata });
    });
  }
  return found;
}

/**
 * Finds the unique live widget carrying exactly `job` in `project`. Used both
 * to record a marker from a just-published project and to decide whether a
 * saved project already contains a marker's generation.
 */
export function projectUnsavedAlarmGenerationMetadata(
  project: ClassroomProject,
  job: UnsavedAlarmGenerationJob,
): ClassroomTimeWidgetMetadataV1 | null {
  if (project.id !== job.sourceProjectId) return null;
  const owners = locateOwners(project, job.ownerId);
  if (owners.length !== 1) return null;
  return exactDescriptor(project.id, owners[0].metadata, job) ? owners[0].metadata : null;
}

function registryHoldsExactPendingJob(
  registry: ClassroomAlarmRegistryV1,
  job: UnsavedAlarmGenerationJob,
  nowMs: number,
): boolean {
  const key = identityKey(job);
  if ((registry.stagedTransactions ?? []).some((transaction) => (
    transaction.stagedJobs.some((staged) => identityKey(staged) === key)
  ))) return false;
  const sameIdentity = applyClassroomAlarmCancellationAuthority(
    registry.jobs,
    registry.cancellationTombstones,
    nowMs,
  ).filter((candidate) => identityKey(candidate) === key || candidate.id === job.id);
  if (sameIdentity.length !== 1) return false;
  const [pending] = sameIdentity;
  return pending.deliveryState === "pending"
    && unsavedAlarmGenerationJobMatches(pending, job)
    && !isClassroomAlarmJobCancelled(registry, pending, nowMs)
    && !hasClassroomAlarmDeliveredGeneration(registry, pending, nowMs);
}

function replaceElementMetadata(
  element: Record<string, unknown>,
  metadata: ClassroomTimeWidgetMetadataV1,
  nowMs: number,
): Record<string, unknown> {
  const version = typeof element.version === "number" && Number.isSafeInteger(element.version)
    ? element.version + 1
    : 1;
  const versionNonce = typeof element.versionNonce === "number"
    ? (Math.imul(element.versionNonce ^ version, 0x9e3779b1) >>> 0) || 1
    : 1;
  return {
    ...element,
    version,
    versionNonce,
    updated: nowMs,
    customData: classroomTimeWidgetAnchorCustomData(
      element as unknown as ExcalidrawElement,
      metadata,
    ),
  };
}

/**
 * Startup-only. Copies each recoverable marker's target timing into the
 * loaded project when, and only when:
 * - its author tab is known dead (`deadAuthorTokens`),
 * - the loaded autosave revision and manifest are exactly the marker's base,
 * - the cancellation-filtered registry holds exactly this pending job, with
 *   no other job, stage, delivery or cancellation for the identity,
 * - the owner widget exists exactly once,
 * - the saved generation for the target is absent or strictly older, and
 * - copying only that target's runtime (and its phase duration) produces the
 *   exact descriptor, including label, tone, repeat and widget kind.
 */
export function adoptUnsavedAlarmGenerations(input: {
  project: ClassroomProject;
  base: { revision: string | null; manifestHash: string | null };
  registry: ClassroomAlarmRegistryV1 | null;
  markers: readonly UnsavedAlarmGenerationMarkerV1[];
  deadAuthorTokens: ReadonlySet<string>;
  nowMs: number;
}): UnsavedAlarmGenerationAdoption {
  let project = input.project;
  const adopted: UnsavedAlarmGenerationMarkerV1[] = [];
  const satisfied: UnsavedAlarmGenerationMarkerV1[] = [];
  const rejected: { marker: UnsavedAlarmGenerationMarkerV1; reason: UnsavedAlarmGenerationRejection }[] = [];
  // Newest generation first, so an older marker for the same identity is
  // evaluated against the adopted state and can never roll it back.
  const candidates = input.markers
    .filter((marker) => marker.job.sourceProjectId === project.id)
    .slice()
    .sort((left, right) => -compareGeneration(left.job, right.job) || right.writtenAtMs - left.writtenAtMs);
  for (const marker of candidates) {
    const reject = (reason: UnsavedAlarmGenerationRejection) => rejected.push({ marker, reason });
    if (!input.deadAuthorTokens.has(marker.tabToken)) {
      reject("author-alive");
      continue;
    }
    if (input.base.revision === null
      || input.base.manifestHash === null
      || marker.base.revision !== input.base.revision
      || marker.base.manifestHash !== input.base.manifestHash) {
      reject("base-mismatch");
      continue;
    }
    const owners = locateOwners(project, marker.job.ownerId);
    if (owners.length !== 1) {
      reject("owner-not-unique");
      continue;
    }
    const [owner] = owners;
    if (exactDescriptor(project.id, owner.metadata, marker.job)) {
      satisfied.push(marker);
      continue;
    }
    if (!input.registry) {
      reject("registry-unavailable");
      continue;
    }
    if (!registryHoldsExactPendingJob(input.registry, marker.job, input.nowMs)) {
      reject("registry-mismatch");
      continue;
    }
    const savedRuntime = targetRuntime(owner.metadata, marker.job.target);
    if (!savedRuntime) {
      reject("descriptor-mismatch");
      continue;
    }
    const savedCreatedAtMs = classroomRuntimeGenerationCreatedAtMs(savedRuntime);
    if (savedCreatedAtMs !== null) {
      const savedGeneration = {
        createdAtMs: savedCreatedAtMs,
        // A completed generation has no deadline; it is no older than its start.
        deadlineMs: savedRuntime.deadlineMs ?? marker.job.deadlineMs,
      };
      if (compareGeneration(savedGeneration, marker.job) >= 0) {
        reject("project-newer");
        continue;
      }
    }
    const savedDurationMs = targetDurationMs(owner.metadata, marker.job.target, marker.runtime);
    if (savedDurationMs === null || savedDurationMs > marker.targetDurationMs) {
      reject("runtime-invalid");
      continue;
    }
    const metadata = withTargetTiming(owner.metadata, marker.job.target, marker.runtime, marker.targetDurationMs);
    if (!metadata) {
      reject("runtime-invalid");
      continue;
    }
    const descriptor = exactDescriptor(project.id, metadata, marker.job);
    // The other dashboard target must be untouched by this copy.
    const otherTarget = marker.job.target === "timer" ? "pomodoro" : "timer";
    const before = activeClassroomTimeAlarmDescriptors(project.id, [syntheticAnchor(owner.metadata)])
      .filter((candidate) => candidate.target === otherTarget);
    const after = activeClassroomTimeAlarmDescriptors(project.id, [syntheticAnchor(metadata)])
      .filter((candidate) => candidate.target === otherTarget);
    if (!descriptor
      || before.length !== after.length
      || before.some((candidate, index) => !unsavedAlarmGenerationJobMatches(after[index], candidate))) {
      reject("descriptor-mismatch");
      continue;
    }
    const scene = project.scenes[owner.sceneId];
    const elements = scene.elements.slice();
    elements[owner.index] = replaceElementMetadata(owner.element, metadata, input.nowMs);
    project = {
      ...project,
      updatedAt: new Date(input.nowMs).toISOString(),
      scenes: { ...project.scenes, [owner.sceneId]: { ...scene, elements } },
    };
    adopted.push(marker);
  }
  return { project, adopted, satisfied, rejected };
}

/**
 * Startup storage rewrite. Copies inherited from a live tab are removed; every
 * marker for the loaded project is resolved now, except adopted generations,
 * which move to this tab until a save contains them.
 */
export function unsavedAlarmGenerationMarkersAfterStartup(
  markers: readonly UnsavedAlarmGenerationMarkerV1[],
  input: {
    projectId: string | null;
    liveAuthorTokens: ReadonlySet<string>;
    adopted: readonly UnsavedAlarmGenerationMarkerV1[];
    tabToken: string | null;
    nowMs: number;
  },
): UnsavedAlarmGenerationMarkerV1[] {
  const adoptedKeys = new Set(input.adopted.map(markerKey));
  const kept: UnsavedAlarmGenerationMarkerV1[] = [];
  for (const marker of markers) {
    if (markerExpired(marker, input.nowMs) || input.liveAuthorTokens.has(marker.tabToken)) continue;
    if (marker.job.sourceProjectId !== input.projectId) {
      kept.push(marker);
      continue;
    }
    if (!input.tabToken || !adoptedKeys.has(markerKey(marker))) continue;
    kept.push({ ...marker, tabToken: input.tabToken, writtenAtMs: input.nowMs });
  }
  return kept;
}

/**
 * After this tab commits `savedProject` to autosave: clear markers whose exact
 * generation it now contains, and carry forward a still-published unresolved
 * marker only when this tab authored it, its base is exactly the revision the
 * commit replaced, and the live project still carries that exact generation.
 */
export function unsavedAlarmGenerationMarkersAfterCommit(
  markers: readonly UnsavedAlarmGenerationMarkerV1[],
  input: {
    savedProject: ClassroomProject;
    previousBase: UnsavedAlarmGenerationBase | null;
    committedBase: UnsavedAlarmGenerationBase | null;
    liveProject: ClassroomProject | null;
    tabToken: string | null;
    nowMs: number;
  },
): UnsavedAlarmGenerationMarkerV1[] {
  const kept: UnsavedAlarmGenerationMarkerV1[] = [];
  for (const marker of markers) {
    if (markerExpired(marker, input.nowMs)) continue;
    if (marker.job.sourceProjectId !== input.savedProject.id) {
      kept.push(marker);
      continue;
    }
    if (projectUnsavedAlarmGenerationMetadata(input.savedProject, marker.job)) continue;
    const { previousBase, committedBase, liveProject } = input;
    if (!input.tabToken || marker.tabToken !== input.tabToken || !previousBase || !committedBase) continue;
    if (marker.base.revision !== previousBase.revision
      || marker.base.manifestHash !== previousBase.manifestHash) continue;
    if (!liveProject || !projectUnsavedAlarmGenerationMetadata(liveProject, marker.job)) continue;
    kept.push({ ...marker, base: { ...committedBase } });
  }
  return kept;
}

export function unsavedAlarmGenerationLockName(tabToken: string): string {
  return `${UNSAVED_ALARM_GENERATION_LOCK_PREFIX}${tabToken}`;
}

export interface UnsavedAlarmGenerationLocks {
  request(
    name: string,
    options: { ifAvailable: true; mode?: "exclusive" },
    callback: (lock: unknown) => unknown,
  ): Promise<unknown>;
}

export function browserUnsavedAlarmGenerationLocks(): UnsavedAlarmGenerationLocks | null {
  try {
    const locks = typeof navigator === "undefined" ? undefined : navigator.locks;
    return locks && typeof locks.request === "function"
      ? locks as unknown as UnsavedAlarmGenerationLocks
      : null;
  } catch {
    return null;
  }
}

export function browserUnsavedAlarmGenerationStorage(): UnsavedAlarmGenerationStorage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function createUnsavedAlarmGenerationTabToken(): string | null {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      return Array.from(crypto.getRandomValues(new Uint32Array(4)), (value) => (
        value.toString(16).padStart(8, "0")
      )).join("");
    }
  } catch {
    // Without unpredictable randomness a copied tab could collide; fail closed.
  }
  return null;
}

/**
 * Holds this document's tab lock for its lifetime and resolves with the token
 * once granted. Resolves null when Web Locks or randomness are unavailable, in
 * which case markers are never written and the fence behaves as before.
 */
export function holdUnsavedAlarmGenerationTabLock(
  locks: UnsavedAlarmGenerationLocks | null = browserUnsavedAlarmGenerationLocks(),
  tabToken: string | null = createUnsavedAlarmGenerationTabToken(),
): Promise<string | null> {
  if (!locks || !tabToken) return Promise.resolve(null);
  return new Promise<string | null>((resolve) => {
    try {
      locks.request(
        unsavedAlarmGenerationLockName(tabToken),
        { ifAvailable: true, mode: "exclusive" },
        (lock) => {
          if (!lock) {
            resolve(null);
            return undefined;
          }
          resolve(tabToken);
          // Released only when this document is destroyed.
          return new Promise<never>(() => undefined);
        },
      ).catch(() => resolve(null));
    } catch {
      resolve(null);
    }
  });
}

let heldTabLock: Promise<string | null> | null = null;

/** One lock per JS context (browser document). */
export function ensureUnsavedAlarmGenerationTabLock(): Promise<string | null> {
  heldTabLock ??= holdUnsavedAlarmGenerationTabLock();
  return heldTabLock;
}

async function authorTabIsGone(
  locks: UnsavedAlarmGenerationLocks,
  tabToken: string,
): Promise<boolean> {
  try {
    return await locks.request(
      unsavedAlarmGenerationLockName(tabToken),
      { ifAvailable: true, mode: "exclusive" },
      (lock) => lock !== null && lock !== undefined,
    ) === true;
  } catch {
    return false;
  }
}

/**
 * Classifies marker author tabs. A token is dead only when its lock can be
 * taken now; a live duplicate tab keeps holding it. Without Web Locks every
 * token stays unclassified, which never adopts. A same-tab reload can briefly
 * overlap the old document's teardown, so an unavailable lock is retried a
 * few times before it is treated as live.
 */
export async function classifyUnsavedAlarmGenerationAuthors(
  tabTokens: Iterable<string>,
  locks: UnsavedAlarmGenerationLocks | null = browserUnsavedAlarmGenerationLocks(),
  options: { attempts?: number; retryDelayMs?: number } = {},
): Promise<{ dead: ReadonlySet<string>; live: ReadonlySet<string> }> {
  const dead = new Set<string>();
  const live = new Set<string>();
  if (!locks) return { dead, live };
  const attempts = Math.max(1, options.attempts ?? 4);
  const retryDelayMs = Math.max(0, options.retryDelayMs ?? 75);
  for (const token of new Set(tabTokens)) {
    let gone = false;
    for (let attempt = 0; attempt < attempts && !gone; attempt += 1) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
      gone = await authorTabIsGone(locks, token);
    }
    (gone ? dead : live).add(token);
  }
  return { dead, live };
}

export interface UnsavedAlarmGenerationStartupRecovery extends UnsavedAlarmGenerationAdoption {
  /** Authors still alive elsewhere; their copied markers were discarded. */
  liveAuthorTokens: ReadonlySet<string>;
}

/**
 * Startup-only recovery for one freshly loaded autosave. Reads this tab's
 * markers, proves which author tabs are gone, adopts what is provably this
 * tab's own unsaved generation, and rewrites the bounded marker store. Never
 * throws; any doubt returns the loaded project unchanged so the existing
 * stale-generation fence applies.
 */
export async function recoverUnsavedAlarmGenerationsAtStartup(input: {
  project: ClassroomProject;
  base: { revision: string | null; manifestHash: string | null };
  readRegistry: () => ClassroomAlarmRegistryV1 | null;
  storage?: UnsavedAlarmGenerationStorage | null;
  locks?: UnsavedAlarmGenerationLocks | null;
  tabToken?: Promise<string | null> | string | null;
  now?: () => number;
  isCurrent?: () => boolean;
  lockRetry?: { attempts?: number; retryDelayMs?: number };
}): Promise<UnsavedAlarmGenerationStartupRecovery> {
  const unchanged: UnsavedAlarmGenerationStartupRecovery = {
    project: input.project,
    adopted: [],
    satisfied: [],
    rejected: [],
    liveAuthorTokens: new Set(),
  };
  try {
    const storage = input.storage === undefined ? browserUnsavedAlarmGenerationStorage() : input.storage;
    const now = input.now ?? Date.now;
    const markers = readUnsavedAlarmGenerationMarkers(storage);
    if (!markers.length) return unchanged;
    const locks = input.locks === undefined ? browserUnsavedAlarmGenerationLocks() : input.locks;
    const authors = await classifyUnsavedAlarmGenerationAuthors(
      markers.map((marker) => marker.tabToken),
      locks,
      input.lockRetry,
    );
    const tabToken = await (input.tabToken === undefined
      ? ensureUnsavedAlarmGenerationTabLock()
      : input.tabToken);
    if (input.isCurrent && !input.isCurrent()) return unchanged;
    const nowMs = now();
    // Read registry authority only after every asynchronous wait.
    let registry: ClassroomAlarmRegistryV1 | null = null;
    try {
      registry = input.readRegistry();
    } catch {
      registry = null;
    }
    const adoption = adoptUnsavedAlarmGenerations({
      project: input.project,
      base: input.base,
      registry,
      markers,
      deadAuthorTokens: authors.dead,
      nowMs,
    });
    writeUnsavedAlarmGenerationMarkers(
      storage,
      unsavedAlarmGenerationMarkersAfterStartup(readUnsavedAlarmGenerationMarkers(storage), {
        projectId: input.project.id,
        liveAuthorTokens: authors.live,
        adopted: adoption.adopted,
        tabToken,
        nowMs,
      }),
      nowMs,
    );
    return { ...adoption, liveAuthorTokens: authors.live };
  } catch {
    return unchanged;
  }
}
