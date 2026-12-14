import { describe, expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { createBlankProject, type ClassroomProject } from "../../types";
import {
  createClassroomAlarmJob,
  createEmptyClassroomAlarmRegistry,
  type ClassroomAlarmJobV1,
  type ClassroomAlarmRegistryV1,
} from "./alarms";
import {
  activeClassroomTimeAlarmDescriptors,
  advanceExpiredClassroomTimeWidget,
  applyClassroomTimeControl,
  type ClassroomTimeAlarmDescriptor,
} from "./app-runtime";
import { classroomTimeWidgetMetadata, createClassroomTimeWidgetScene } from "./scene";
import {
  createDefaultClassroomTimeWidgetMetadata,
  type ClassroomTimeWidgetMetadataV1,
} from "./types";
import {
  MAX_UNSAVED_ALARM_GENERATION_MARKERS,
  UNSAVED_ALARM_GENERATION_RETENTION_MS,
  UNSAVED_ALARM_GENERATION_STORAGE_KEY,
  adoptUnsavedAlarmGenerations,
  classifyUnsavedAlarmGenerationAuthors,
  createUnsavedAlarmGenerationMarker,
  holdUnsavedAlarmGenerationTabLock,
  parseUnsavedAlarmGenerationMarker,
  projectUnsavedAlarmGenerationMetadata,
  readUnsavedAlarmGenerationMarkers,
  recordUnsavedAlarmGenerationMarker,
  recoverUnsavedAlarmGenerationsAtStartup,
  unsavedAlarmGenerationLockName,
  unsavedAlarmGenerationMarkersAfterCommit,
  unsavedAlarmGenerationMarkersAfterStartup,
  writeUnsavedAlarmGenerationMarkers,
  type UnsavedAlarmGenerationLocks,
  type UnsavedAlarmGenerationMarkerV1,
  type UnsavedAlarmGenerationStorage,
} from "./unsaved-generation";

const NOW = 1_800_000_000_000;
const PROJECT = "project-one";
const TOKEN = "tab-token-one";
const BASE = { revision: "revision-one", manifestHash: "manifest-one" };

function idSequence(prefix: string): () => string {
  let next = 0;
  return () => `${prefix}-${(next += 1)}`;
}

function widgetElements(metadata: ClassroomTimeWidgetMetadataV1): readonly ExcalidrawElement[] {
  return createClassroomTimeWidgetScene({
    metadata,
    x: 0,
    y: 0,
    now: NOW,
    createId: idSequence(`${metadata.ownerId}-element`),
  }).elements;
}

function projectWith(
  widgets: readonly ClassroomTimeWidgetMetadataV1[],
  extraScenes: readonly (readonly ClassroomTimeWidgetMetadataV1[])[] = [],
): ClassroomProject {
  const project = createBlankProject(new Date("2026-12-14T12:00:00.000Z"));
  const scene = project.scenes[project.activeSceneId];
  const scenes: ClassroomProject["scenes"] = {
    ...project.scenes,
    [scene.id]: {
      ...scene,
      elements: widgets.flatMap(widgetElements) as unknown as Record<string, unknown>[],
    },
  };
  extraScenes.forEach((extra, index) => {
    const id = `extra-scene-${index}`;
    scenes[id] = {
      ...scene,
      id,
      name: id,
      elements: extra.flatMap(widgetElements) as unknown as Record<string, unknown>[],
    };
  });
  return { ...project, id: PROJECT, scenes };
}

function timer(ownerId = "timer-owner", label = "Warm-up"): ClassroomTimeWidgetMetadataV1 {
  const metadata = createDefaultClassroomTimeWidgetMetadata("timer", ownerId);
  return { ...metadata, label };
}

function pomodoro(ownerId = "pomodoro-owner"): ClassroomTimeWidgetMetadataV1 {
  const metadata = createDefaultClassroomTimeWidgetMetadata("pomodoro", ownerId);
  if (metadata.kind !== "pomodoro") throw new Error("Pomodoro defaults changed kind.");
  return { ...metadata, label: "Focus", pomodoro: { ...metadata.pomodoro, autoStartBreaks: true } };
}

function dashboard(ownerId = "dashboard-owner"): ClassroomTimeWidgetMetadataV1 {
  const metadata = createDefaultClassroomTimeWidgetMetadata("dashboard", ownerId);
  if (metadata.kind !== "dashboard") throw new Error("Dashboard defaults changed kind.");
  return { ...metadata, label: "Desk", panels: { ...metadata.panels, timer: true, pomodoro: true } };
}

function descriptorOf(
  metadata: ClassroomTimeWidgetMetadataV1,
  target: "timer" | "pomodoro",
): ClassroomTimeAlarmDescriptor {
  const descriptor = activeClassroomTimeAlarmDescriptors(PROJECT, widgetElements(metadata))
    .find((candidate) => candidate.target === target);
  if (!descriptor) throw new Error(`No running ${target} descriptor.`);
  return descriptor;
}

function jobOf(descriptor: ClassroomTimeAlarmDescriptor, overrides: Partial<ClassroomAlarmJobV1> = {}): ClassroomAlarmJobV1 {
  return { ...createClassroomAlarmJob({ ...descriptor }), ...overrides };
}

function registryWith(
  jobs: readonly ClassroomAlarmJobV1[],
  overrides: Partial<ClassroomAlarmRegistryV1> = {},
): ClassroomAlarmRegistryV1 {
  return { ...createEmptyClassroomAlarmRegistry(), revision: 3, jobs: [...jobs], ...overrides };
}

function markerFor(
  live: ClassroomTimeWidgetMetadataV1,
  target: "timer" | "pomodoro",
  overrides: Partial<UnsavedAlarmGenerationMarkerV1> = {},
): UnsavedAlarmGenerationMarkerV1 {
  const marker = createUnsavedAlarmGenerationMarker({
    tabToken: TOKEN,
    base: BASE,
    projectId: PROJECT,
    metadata: live,
    job: descriptorOf(live, target),
    nowMs: NOW,
  });
  if (!marker) throw new Error("Marker was not created.");
  return { ...marker, ...overrides };
}

function adopt(
  project: ClassroomProject,
  registry: ClassroomAlarmRegistryV1 | null,
  markers: readonly UnsavedAlarmGenerationMarkerV1[],
  options: { base?: { revision: string | null; manifestHash: string | null }; dead?: readonly string[] } = {},
) {
  return adoptUnsavedAlarmGenerations({
    project,
    base: options.base ?? BASE,
    registry,
    markers,
    deadAuthorTokens: new Set(options.dead ?? [TOKEN]),
    nowMs: NOW + 1_000,
  });
}

function onlyMetadata(project: ClassroomProject, ownerId: string): ClassroomTimeWidgetMetadataV1 {
  const found = Object.values(project.scenes).flatMap((scene) => scene.elements)
    .map((element) => classroomTimeWidgetMetadata(element as unknown as ExcalidrawElement))
    .filter((metadata): metadata is ClassroomTimeWidgetMetadataV1 => metadata?.ownerId === ownerId);
  expect(found).toHaveLength(1);
  return found[0];
}

class MemoryStorage implements UnsavedAlarmGenerationStorage {
  readonly values = new Map<string, string>();
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.values.set(key, value);
  }
  removeItem(key: string) {
    this.values.delete(key);
  }
}

class FakeLocks implements UnsavedAlarmGenerationLocks {
  readonly held = new Set<string>();
  requests = 0;
  async request(name: string, _options: { ifAvailable: true }, callback: (lock: unknown) => unknown) {
    this.requests += 1;
    if (this.held.has(name)) return callback(null);
    this.held.add(name);
    const result = callback({ name });
    if (result instanceof Promise) {
      void result.finally(() => this.held.delete(name));
      return result;
    }
    this.held.delete(name);
    return result;
  }
}

describe("same-tab unsaved alarm generation recovery", () => {
  it("adopts an idle Start whose project write never reached autosave", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const descriptor = descriptorOf(live, "timer");
    const project = projectWith([saved]);
    const result = adopt(project, registryWith([jobOf(descriptor)]), [markerFor(live, "timer")]);

    expect(result.adopted).toHaveLength(1);
    expect(result.rejected).toEqual([]);
    const adopted = onlyMetadata(result.project, saved.ownerId);
    expect(adopted).toEqual(live);
    expect(activeClassroomTimeAlarmDescriptors(
      PROJECT,
      Object.values(result.project.scenes).flatMap((scene) => scene.elements) as unknown as ExcalidrawElement[],
    )).toEqual([descriptor]);
    expect(projectUnsavedAlarmGenerationMetadata(result.project, descriptor)).toEqual(live);
    // The input project is left untouched.
    expect(onlyMetadata(project, saved.ownerId)).toEqual(saved);
  });

  it("adopts a minute extension together with its extended phase duration", () => {
    const started = applyClassroomTimeControl(timer(), "timer", "start", NOW - 10_000);
    const extended = applyClassroomTimeControl(started, "timer", "add-minute", NOW);
    const original = descriptorOf(started, "timer");
    const descriptor = descriptorOf(extended, "timer");
    expect(descriptor.createdAtMs).toBe(original.createdAtMs);
    expect(descriptor.deadlineMs).toBeGreaterThan(original.deadlineMs);

    const result = adopt(projectWith([started]), registryWith([jobOf(descriptor)]), [markerFor(extended, "timer")]);

    expect(result.adopted).toHaveLength(1);
    const adopted = onlyMetadata(result.project, started.ownerId);
    if (adopted.kind !== "timer" || extended.kind !== "timer") throw new Error("Timer kind changed.");
    expect(adopted.timer.durationMs).toBe(extended.timer.durationMs);
    expect(adopted.runtime).toEqual(extended.runtime);
  });

  it("adopts a Pomodoro phase advanced by the scheduler", () => {
    const focus = applyClassroomTimeControl(pomodoro(), "pomodoro", "start", NOW - 30 * 60_000);
    if (focus.kind !== "pomodoro" || focus.runtime.deadlineMs === null) throw new Error("Pomodoro did not start.");
    const advanced = advanceExpiredClassroomTimeWidget(focus, focus.runtime.deadlineMs).metadata;
    if (advanced.kind !== "pomodoro") throw new Error("Pomodoro kind changed.");
    expect(advanced.runtime).toMatchObject({ status: "running", phase: "short-break", completedFocusSessions: 1 });
    const descriptor = descriptorOf(advanced, "pomodoro");

    const result = adopt(projectWith([focus]), registryWith([jobOf(descriptor)]), [markerFor(advanced, "pomodoro")]);

    expect(result.adopted).toHaveLength(1);
    expect(onlyMetadata(result.project, focus.ownerId)).toEqual(advanced);
  });

  it("isolates one dashboard target from the other", () => {
    const pomodoroRunning = applyClassroomTimeControl(dashboard(), "pomodoro", "start", NOW - 5_000);
    const timerStarted = applyClassroomTimeControl(pomodoroRunning, "timer", "start", NOW);
    const timerDescriptor = descriptorOf(timerStarted, "timer");
    const pomodoroDescriptor = descriptorOf(pomodoroRunning, "pomodoro");
    const registry = registryWith([jobOf(timerDescriptor), jobOf(pomodoroDescriptor)]);

    const result = adopt(projectWith([pomodoroRunning]), registry, [markerFor(timerStarted, "timer")]);

    expect(result.adopted).toHaveLength(1);
    const adopted = onlyMetadata(result.project, pomodoroRunning.ownerId);
    if (adopted.kind !== "dashboard" || pomodoroRunning.kind !== "dashboard" || timerStarted.kind !== "dashboard") {
      throw new Error("Dashboard kind changed.");
    }
    expect(adopted.timerRuntime).toEqual(timerStarted.timerRuntime);
    expect(adopted.pomodoroRuntime).toEqual(pomodoroRunning.pomodoroRuntime);
    expect(adopted.pomodoro).toEqual(pomodoroRunning.pomodoro);

    // A marker for a dashboard target whose panel was disabled cannot adopt.
    const panelHidden = { ...pomodoroRunning, panels: { ...pomodoroRunning.panels, timer: false } };
    const hidden = adopt(projectWith([panelHidden]), registry, [markerFor(timerStarted, "timer")]);
    expect(hidden.adopted).toEqual([]);
    expect(hidden.rejected.map(({ reason }) => reason)).toEqual(["descriptor-mismatch"]);
  });

  it("does nothing without a marker", async () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const project = projectWith([saved]);
    const registry = registryWith([jobOf(descriptorOf(live, "timer"))]);
    expect(adopt(project, registry, [])).toEqual({ project, adopted: [], satisfied: [], rejected: [] });
    const recovery = await recoverUnsavedAlarmGenerationsAtStartup({
      project,
      base: BASE,
      readRegistry: () => registry,
      storage: new MemoryStorage(),
      locks: new FakeLocks(),
      tabToken: "new-tab",
    });
    expect(recovery.project).toBe(project);
    expect(recovery.adopted).toEqual([]);
  });

  it("keeps the fence when the autosave revision or manifest moved", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const registry = registryWith([jobOf(descriptorOf(live, "timer"))]);
    const marker = markerFor(live, "timer");
    for (const base of [
      { revision: "revision-two", manifestHash: BASE.manifestHash },
      { revision: BASE.revision, manifestHash: "manifest-two" },
      { revision: null, manifestHash: null },
    ]) {
      const result = adopt(projectWith([saved]), registry, [marker], { base });
      expect(result.adopted).toEqual([]);
      expect(result.rejected.map(({ reason }) => reason)).toEqual(["base-mismatch"]);
    }
  });

  it("requires exactly this pending generation in the cancellation-filtered registry", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const descriptor = descriptorOf(live, "timer");
    const marker = markerFor(live, "timer");
    const project = projectWith([saved]);
    const reasons = (registry: ClassroomAlarmRegistryV1 | null) => {
      const result = adopt(project, registry, [marker]);
      expect(result.adopted).toEqual([]);
      return result.rejected.map(({ reason }) => reason);
    };

    expect(reasons(null)).toEqual(["registry-unavailable"]);
    expect(reasons(registryWith([]))).toEqual(["registry-mismatch"]);
    // Newer Start from another tab.
    expect(reasons(registryWith([jobOf(descriptor, {
      createdAtMs: descriptor.createdAtMs + 5,
      deadlineMs: descriptor.deadlineMs + 5,
    })]))).toEqual(["registry-mismatch"]);
    // Same generation start but a different (extended) deadline.
    expect(reasons(registryWith([jobOf(descriptor, { deadlineMs: descriptor.deadlineMs + 60_000 })])))
      .toEqual(["registry-mismatch"]);
    // A different label or tone is a different job.
    expect(reasons(registryWith([jobOf(descriptor, { label: "Renamed elsewhere" })]))).toEqual(["registry-mismatch"]);
    expect(reasons(registryWith([jobOf(descriptor, { tone: "gentle-bell" })]))).toEqual(["registry-mismatch"]);
    // Not yet deliverable, or already being delivered.
    expect(reasons(registryWith([jobOf(descriptor, { deliveryState: "staged" })]))).toEqual(["registry-mismatch"]);
    expect(reasons(registryWith([jobOf(descriptor, {
      deliveryState: "delivering",
      deliveryStateAtMs: NOW + 500,
    })]))).toEqual(["registry-mismatch"]);
    // Cancelled by a later Pause/Reset/Delete.
    expect(reasons(registryWith([jobOf(descriptor)], {
      cancellationTombstones: [{
        version: 1,
        sourceProjectId: PROJECT,
        ownerId: descriptor.ownerId,
        target: "timer",
        cancelledAtMs: NOW + 100,
        cancelledGeneration: {
          jobId: descriptor.id,
          createdAtMs: descriptor.createdAtMs,
          deadlineMs: descriptor.deadlineMs,
        },
        restoredAtMs: null,
      }],
    }))).toEqual(["registry-mismatch"]);
  });

  it("never rolls back a saved generation that is the same or newer", () => {
    const started = applyClassroomTimeControl(timer(), "timer", "start", NOW);
    const extended = applyClassroomTimeControl(started, "timer", "add-minute", NOW + 1_000);
    const registry = registryWith([jobOf(descriptorOf(started, "timer"))]);

    const same = adopt(projectWith([started]), registry, [markerFor(started, "timer")]);
    expect(same.adopted).toEqual([]);
    expect(same.satisfied).toHaveLength(1);

    const newer = adopt(projectWith([extended]), registry, [markerFor(started, "timer")]);
    expect(newer.adopted).toEqual([]);
    expect(newer.rejected.map(({ reason }) => reason)).toEqual(["project-newer"]);
  });

  it("rejects label and tone changes the saved widget does not share", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const registry = registryWith([jobOf(descriptorOf(live, "timer"))]);
    const marker = markerFor(live, "timer");
    if (saved.kind !== "timer") throw new Error("Timer kind changed.");

    const relabelled = adopt(projectWith([{ ...saved, label: "Exit ticket" }]), registry, [marker]);
    expect(relabelled.adopted).toEqual([]);
    expect(relabelled.rejected.map(({ reason }) => reason)).toEqual(["descriptor-mismatch"]);

    const retoned = adopt(projectWith([{ ...saved, alarm: { ...saved.alarm, tone: "bright-marimba" } }]), registry, [marker]);
    expect(retoned.adopted).toEqual([]);
    expect(retoned.rejected.map(({ reason }) => reason)).toEqual(["descriptor-mismatch"]);

    const silenced = adopt(projectWith([{ ...saved, alarm: { ...saved.alarm, enabled: false } }]), registry, [marker]);
    expect(silenced.adopted).toEqual([]);
  });

  it("requires the owner widget to exist exactly once", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const registry = registryWith([jobOf(descriptorOf(live, "timer"))]);
    const marker = markerFor(live, "timer");

    const missing = adopt(projectWith([timer("other-owner")]), registry, [marker]);
    expect(missing.rejected.map(({ reason }) => reason)).toEqual(["owner-not-unique"]);

    const duplicated = adopt(projectWith([saved], [[saved]]), registry, [marker]);
    expect(duplicated.adopted).toEqual([]);
    expect(duplicated.rejected.map(({ reason }) => reason)).toEqual(["owner-not-unique"]);
  });

  it("does not adopt a marker whose author tab is still alive", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const result = adopt(
      projectWith([saved]),
      registryWith([jobOf(descriptorOf(live, "timer"))]),
      [markerFor(live, "timer")],
      { dead: [] },
    );
    expect(result.adopted).toEqual([]);
    expect(result.rejected.map(({ reason }) => reason)).toEqual(["author-alive"]);
  });

  it("refuses markers that do not carry the exact running generation", () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const descriptor = descriptorOf(live, "timer");
    const create = (overrides: Partial<Parameters<typeof createUnsavedAlarmGenerationMarker>[0]>) => (
      createUnsavedAlarmGenerationMarker({
        tabToken: TOKEN,
        base: BASE,
        projectId: PROJECT,
        metadata: live,
        job: descriptor,
        nowMs: NOW,
        ...overrides,
      })
    );
    expect(create({})).not.toBeNull();
    expect(create({ base: null })).toBeNull();
    expect(create({ tabToken: "" })).toBeNull();
    expect(create({ projectId: "other-project" })).toBeNull();
    expect(create({ metadata: saved })).toBeNull();
    expect(create({ job: { ...descriptor, label: "Different" } })).toBeNull();
    expect(create({ job: { ...descriptor, deadlineMs: descriptor.deadlineMs + 1 } })).toBeNull();

    const marker = create({});
    expect(parseUnsavedAlarmGenerationMarker(JSON.parse(JSON.stringify(marker)))).toEqual(marker);
    expect(parseUnsavedAlarmGenerationMarker({ ...marker, extra: true })).toBeNull();
    expect(parseUnsavedAlarmGenerationMarker({ ...marker, version: 2 })).toBeNull();
    expect(parseUnsavedAlarmGenerationMarker({ ...marker, job: { ...marker?.job, id: "forged" } })).toBeNull();
    expect(parseUnsavedAlarmGenerationMarker({
      ...marker,
      runtime: { ...marker?.runtime, status: "paused", deadlineMs: null },
    })).toBeNull();
  });
});

describe("unsaved alarm generation storage", () => {
  const live = applyClassroomTimeControl(timer(), "timer", "start", NOW);

  it("reads malformed or throwing storage as empty and never throws on write", () => {
    const storage = new MemoryStorage();
    expect(readUnsavedAlarmGenerationMarkers(null)).toEqual([]);
    expect(readUnsavedAlarmGenerationMarkers(storage)).toEqual([]);
    for (const raw of ["{not json", "[]", JSON.stringify({ version: 2, markers: [] }), JSON.stringify({ version: 1 })]) {
      storage.setItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY, raw);
      expect(readUnsavedAlarmGenerationMarkers(storage)).toEqual([]);
    }
    const marker = markerFor(live, "timer");
    storage.setItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY, JSON.stringify({
      version: 1,
      markers: [marker, { ...marker, tabToken: 7 }, null],
    }));
    expect(readUnsavedAlarmGenerationMarkers(storage)).toEqual([marker]);

    const throwing: UnsavedAlarmGenerationStorage = {
      getItem: () => {
        throw new DOMException("denied", "SecurityError");
      },
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    };
    expect(readUnsavedAlarmGenerationMarkers(throwing)).toEqual([]);
    expect(writeUnsavedAlarmGenerationMarkers(throwing, [marker], NOW)).toBe(false);
    expect(recordUnsavedAlarmGenerationMarker(throwing, marker, NOW)).toBe(false);
    expect(recordUnsavedAlarmGenerationMarker(null, marker, NOW)).toBe(false);
  });

  it("fails safe at startup when storage throws", async () => {
    const saved = timer();
    const project = projectWith([saved]);
    const recovery = await recoverUnsavedAlarmGenerationsAtStartup({
      project,
      base: BASE,
      readRegistry: () => registryWith([jobOf(descriptorOf(live, "timer"))]),
      storage: {
        getItem: () => {
          throw new Error("storage unavailable");
        },
        setItem: () => undefined,
      },
      locks: new FakeLocks(),
      tabToken: "new-tab",
    });
    expect(recovery.project).toBe(project);
    expect(recovery.adopted).toEqual([]);
  });

  it("upserts one bounded marker per tab and identity and prunes expired markers", () => {
    const storage = new MemoryStorage();
    const first = markerFor(live, "timer");
    const extended = applyClassroomTimeControl(live, "timer", "add-minute", NOW + 1_000);
    const second = { ...markerFor(extended, "timer"), writtenAtMs: NOW + 1_000 };
    expect(recordUnsavedAlarmGenerationMarker(storage, first, NOW)).toBe(true);
    expect(recordUnsavedAlarmGenerationMarker(storage, second, NOW)).toBe(true);
    expect(readUnsavedAlarmGenerationMarkers(storage)).toEqual([second]);

    const many = Array.from({ length: MAX_UNSAVED_ALARM_GENERATION_MARKERS + 5 }, (_, index) => ({
      ...first,
      tabToken: `tab-${index}`,
      writtenAtMs: NOW + index,
    }));
    expect(writeUnsavedAlarmGenerationMarkers(storage, many, NOW)).toBe(true);
    const kept = readUnsavedAlarmGenerationMarkers(storage);
    expect(kept).toHaveLength(MAX_UNSAVED_ALARM_GENERATION_MARKERS);
    expect(kept[0].tabToken).toBe("tab-5");

    const expiredAt = first.job.deadlineMs + UNSAVED_ALARM_GENERATION_RETENTION_MS + 1;
    expect(writeUnsavedAlarmGenerationMarkers(storage, [first], expiredAt)).toBe(true);
    expect(storage.getItem(UNSAVED_ALARM_GENERATION_STORAGE_KEY)).toBeNull();
  });

  it("clears a marker once a save contains its generation and rebases it only when safe", () => {
    const saved = timer();
    const started = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const marker = markerFor(started, "timer");
    const otherProject = { ...marker, job: { ...marker.job, sourceProjectId: "other-project" } };
    const foreign = { ...marker, tabToken: "another-tab" };
    const savedWithout = projectWith([saved]);
    const savedWith = projectWith([started]);
    const committedBase = { revision: "revision-two", manifestHash: "manifest-two" };
    const after = (
      markers: readonly UnsavedAlarmGenerationMarkerV1[],
      overrides: Partial<Parameters<typeof unsavedAlarmGenerationMarkersAfterCommit>[1]> = {},
    ) => unsavedAlarmGenerationMarkersAfterCommit(markers, {
      savedProject: savedWithout,
      previousBase: BASE,
      committedBase,
      liveProject: savedWith,
      tabToken: TOKEN,
      nowMs: NOW,
      ...overrides,
    });

    // The save contained the exact generation.
    expect(after([marker, otherProject], { savedProject: savedWith })).toEqual([otherProject]);
    // An older snapshot committed by this tab: carry the marker to the new base.
    expect(after([marker])).toEqual([{ ...marker, base: committedBase }]);
    // Unsafe to carry: another author, a stale base, or the live view moved on.
    expect(after([foreign])).toEqual([]);
    expect(after([marker], { previousBase: { revision: "older", manifestHash: "older" } })).toEqual([]);
    expect(after([marker], { liveProject: savedWithout })).toEqual([]);
    expect(after([marker], { tabToken: null })).toEqual([]);
  });

  it("drops inherited copies and resolves the loaded project's markers at startup", () => {
    const marker = markerFor(live, "timer");
    const inherited = { ...marker, tabToken: "live-tab" };
    const otherProject = { ...marker, tabToken: "dead-tab", job: { ...marker.job, sourceProjectId: "other-project" } };
    const rejected = { ...marker, tabToken: "dead-tab" };
    const kept = unsavedAlarmGenerationMarkersAfterStartup([marker, inherited, otherProject, rejected], {
      projectId: PROJECT,
      liveAuthorTokens: new Set(["live-tab"]),
      adopted: [marker],
      tabToken: "new-tab",
      nowMs: NOW + 5,
    });
    expect(kept).toEqual([{ ...marker, tabToken: "new-tab", writtenAtMs: NOW + 5 }, otherProject]);
    expect(unsavedAlarmGenerationMarkersAfterStartup([marker], {
      projectId: PROJECT,
      liveAuthorTokens: new Set(),
      adopted: [marker],
      tabToken: null,
      nowMs: NOW,
    })).toEqual([]);
  });
});

describe("unsaved alarm generation tab locks", () => {
  it("holds this tab's lock and classifies other authors by lock availability", async () => {
    const locks = new FakeLocks();
    await expect(holdUnsavedAlarmGenerationTabLock(locks, "alive")).resolves.toBe("alive");
    expect(locks.held.has(unsavedAlarmGenerationLockName("alive"))).toBe(true);
    await expect(holdUnsavedAlarmGenerationTabLock(null, "alive")).resolves.toBeNull();
    await expect(holdUnsavedAlarmGenerationTabLock(locks, null)).resolves.toBeNull();

    const classified = await classifyUnsavedAlarmGenerationAuthors(
      ["alive", "gone", "gone"],
      locks,
      { attempts: 2, retryDelayMs: 0 },
    );
    expect([...classified.live]).toEqual(["alive"]);
    expect([...classified.dead]).toEqual(["gone"]);
    // The probe never keeps another author's lock.
    expect(locks.held.has(unsavedAlarmGenerationLockName("gone"))).toBe(false);

    const unavailable = await classifyUnsavedAlarmGenerationAuthors(["gone"], null);
    expect(unavailable.dead.size).toBe(0);
    const throwing: UnsavedAlarmGenerationLocks = {
      request: () => Promise.reject(new Error("locks disabled")),
    };
    const failed = await classifyUnsavedAlarmGenerationAuthors(["gone"], throwing, { attempts: 1 });
    expect([...failed.live]).toEqual(["gone"]);
  });

  it("recovers at startup only from a dead author's marker and moves it to this tab", async () => {
    const saved = timer();
    const live = applyClassroomTimeControl(saved, "timer", "start", NOW);
    const registry = registryWith([jobOf(descriptorOf(live, "timer"))]);
    const project = projectWith([saved]);
    const marker = markerFor(live, "timer");

    const copiedStorage = new MemoryStorage();
    writeUnsavedAlarmGenerationMarkers(copiedStorage, [marker], NOW);
    const locks = new FakeLocks();
    await holdUnsavedAlarmGenerationTabLock(locks, TOKEN);
    const passive = await recoverUnsavedAlarmGenerationsAtStartup({
      project,
      base: BASE,
      readRegistry: () => registry,
      storage: copiedStorage,
      locks,
      tabToken: "duplicate-tab",
      now: () => NOW + 1_000,
      lockRetry: { attempts: 2, retryDelayMs: 0 },
    });
    expect(passive.project).toBe(project);
    expect(passive.adopted).toEqual([]);
    expect([...passive.liveAuthorTokens]).toEqual([TOKEN]);
    expect(readUnsavedAlarmGenerationMarkers(copiedStorage)).toEqual([]);

    const ownStorage = new MemoryStorage();
    writeUnsavedAlarmGenerationMarkers(ownStorage, [marker], NOW);
    const reloaded = await recoverUnsavedAlarmGenerationsAtStartup({
      project,
      base: BASE,
      readRegistry: () => registry,
      storage: ownStorage,
      locks: new FakeLocks(),
      tabToken: "reloaded-tab",
      now: () => NOW + 1_000,
    });
    expect(reloaded.adopted).toHaveLength(1);
    expect(onlyMetadata(reloaded.project, saved.ownerId)).toEqual(live);
    expect(readUnsavedAlarmGenerationMarkers(ownStorage)).toEqual([
      { ...marker, tabToken: "reloaded-tab", writtenAtMs: NOW + 1_000 },
    ]);

    const noLocks = new MemoryStorage();
    writeUnsavedAlarmGenerationMarkers(noLocks, [marker], NOW);
    const closed = await recoverUnsavedAlarmGenerationsAtStartup({
      project,
      base: BASE,
      readRegistry: () => registry,
      storage: noLocks,
      locks: null,
      tabToken: null,
      now: () => NOW + 1_000,
    });
    expect(closed.adopted).toEqual([]);

    const superseded = new MemoryStorage();
    writeUnsavedAlarmGenerationMarkers(superseded, [marker], NOW);
    const stale = await recoverUnsavedAlarmGenerationsAtStartup({
      project,
      base: BASE,
      readRegistry: () => registry,
      storage: superseded,
      locks: new FakeLocks(),
      tabToken: "reloaded-tab",
      isCurrent: () => false,
    });
    expect(stale.project).toBe(project);
    expect(readUnsavedAlarmGenerationMarkers(superseded)).toEqual([marker]);
  });
});
