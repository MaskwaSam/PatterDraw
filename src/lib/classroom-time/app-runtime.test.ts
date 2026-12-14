import { describe, expect, it } from "vitest";
import type { ExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import { createClassroomCalendarStoreV1 } from "./calendar";
import {
  activeClassroomTimeAlarmDescriptors,
  advanceExpiredClassroomTimeWidget,
  applyClassroomTimeControl,
  classroomTimePreferencePatchForMetadata,
  classroomTimeRenderContext,
  createClassroomTimeMetadataFromPreferences,
  selectedClassroomTimeWidget,
} from "./app-runtime";
import { MAX_TIMER_DURATION_MS } from "./constants";
import { DEFAULT_CLASSROOM_TIME_PREFERENCES } from "./preferences";
import { createClassroomTimeWidgetScene } from "./scene";
import { classroomRuntimeGenerationCreatedAtMs, parseClassroomTimeWidgetMetadata } from "./types";
import { parseClassroomTimeWidgetMetadata as parseBaselineClassroomTimeWidgetMetadata } from "./__fixtures__/baseline-f779ffcc-types";

const NOW = 2_000_000;
/** The strict key sets deployed release f779ffcc parses for runtimes. */
const BASELINE_TIMER_RUNTIME_KEYS = ["completedAtMs", "deadlineMs", "remainingMs", "status"];
const BASELINE_POMODORO_RUNTIME_KEYS = [...BASELINE_TIMER_RUNTIME_KEYS, "completedFocusSessions", "phase"].sort();

function create(kind: "calendar" | "dashboard" | "pomodoro" | "timer", owner = `${kind}-owner`) {
  return createClassroomTimeMetadataFromPreferences(kind, owner, DEFAULT_CLASSROOM_TIME_PREFERENCES);
}

describe("classroom-time app runtime", () => {
  it("builds independent metadata from device defaults and round-trips a defaults patch", () => {
    const metadata = create("dashboard");
    expect(metadata.kind).toBe("dashboard");
    if (metadata.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    metadata.calendar.projectEventIds.push("event-1");
    expect(DEFAULT_CLASSROOM_TIME_PREFERENCES.calendar.projectEventIds).toEqual([]);
    const patch = classroomTimePreferencePatchForMetadata(metadata);
    expect(patch.dashboardPanels).toEqual(metadata.panels);
    expect(patch.calendar).toEqual({
      view: metadata.calendar.view,
      showProjectEvents: metadata.calendar.showProjectEvents,
      showDeviceEvents: metadata.calendar.showDeviceEvents,
      showWeekends: metadata.calendar.showWeekends,
      showWeekNumbers: metadata.calendar.showWeekNumbers,
      highlightToday: metadata.calendar.highlightToday,
      density: metadata.calendar.density,
    });
    expect(patch.calendar).not.toHaveProperty("projectEventIds");
    expect(patch.calendar).not.toHaveProperty("transferCache");
  });

  it("starts, pauses, extends, resets, and skips deadline-based runtimes", () => {
    const timer = create("timer");
    if (timer.kind !== "timer") throw new Error("Expected timer metadata.");
    const running = applyClassroomTimeControl(timer, "timer", "start", NOW);
    expect(running.kind === "timer" && running.runtime.deadlineMs).toBe(NOW + timer.timer.durationMs);
    const extended = applyClassroomTimeControl(running, "timer", "add-minute", NOW + 1_000);
    expect(extended.kind === "timer" && extended.runtime.deadlineMs).toBe(NOW + timer.timer.durationMs + 60_000);
    expect(parseClassroomTimeWidgetMetadata(extended)).not.toBeNull();
    const paused = applyClassroomTimeControl(extended, "timer", "pause", NOW + 2_000);
    expect(paused.kind === "timer" && paused.runtime.status).toBe("paused");
    const reset = applyClassroomTimeControl(paused, "timer", "reset", NOW + 3_000);
    expect(reset.kind === "timer" && reset.runtime.status).toBe("idle");

    const pomodoro = create("pomodoro");
    if (pomodoro.kind !== "pomodoro") throw new Error("Expected Pomodoro metadata.");
    const skipped = applyClassroomTimeControl(pomodoro, "pomodoro", "skip", NOW);
    expect(skipped.kind === "pomodoro" && skipped.runtime.phase).toBe("short-break");
  });

  it("advances expired timers and Pomodoros once", () => {
    const timer = applyClassroomTimeControl(create("timer"), "timer", "start", NOW);
    const timerResult = advanceExpiredClassroomTimeWidget(timer, NOW + 10 * 60_000);
    expect(timerResult.completedTargets).toEqual(["timer"]);
    expect(timerResult.metadata.kind === "timer" && timerResult.metadata.runtime.status).toBe("completed");

    const pomodoro = applyClassroomTimeControl(create("pomodoro"), "pomodoro", "start", NOW);
    const pomodoroResult = advanceExpiredClassroomTimeWidget(pomodoro, NOW + 30 * 60_000);
    expect(pomodoroResult.completedTargets).toEqual(["pomodoro"]);
    expect(pomodoroResult.metadata.kind === "pomodoro" && pomodoroResult.metadata.runtime.phase).toBe("short-break");
  });

  it("finds one selected logical widget from any of its parts", () => {
    const metadata = create("timer");
    const widget = createClassroomTimeWidgetScene({ metadata, x: 10, y: 20, now: NOW });
    const child = widget.elements[1];
    const selected = selectedClassroomTimeWidget(widget.elements, { [child.id]: true });
    expect(selected?.ownerId).toBe(metadata.ownerId);
    expect(selected?.elementIds).toHaveLength(widget.elements.length);
    expect(selectedClassroomTimeWidget(widget.elements, {})).toBeNull();
  });

  it("derives one bounded alarm descriptor per active target", () => {
    const timer = applyClassroomTimeControl(create("timer"), "timer", "start", NOW);
    if (timer.kind !== "timer") throw new Error("Expected timer metadata.");
    const widget = createClassroomTimeWidgetScene({ metadata: timer, x: 0, y: 0, now: NOW });
    const descriptors = activeClassroomTimeAlarmDescriptors("project-1", widget.elements);
    expect(descriptors).toEqual([expect.objectContaining({
      id: `${timer.ownerId}:timer`,
      sourceProjectId: "project-1",
      target: "timer",
      deadlineMs: NOW + timer.timer.durationMs,
    })]);
  });

  it("preserves the Start generation across running extensions and completion", () => {
    const timer = create("timer");
    if (timer.kind !== "timer") throw new Error("Expected timer metadata.");
    const durationMs = timer.timer.durationMs;
    const running = applyClassroomTimeControl(timer, "timer", "start", NOW);
    if (running.kind !== "timer") throw new Error("Expected timer metadata.");
    expect(Object.keys(running.runtime).sort()).toEqual(BASELINE_TIMER_RUNTIME_KEYS);
    expect(classroomRuntimeGenerationCreatedAtMs(running.runtime)).toBe(NOW);

    const extended = applyClassroomTimeControl(running, "timer", "add-minute", NOW + 1_000);
    const twice = applyClassroomTimeControl(extended, "timer", "add-minute", NOW + 2_000);
    if (twice.kind !== "timer") throw new Error("Expected timer metadata.");
    // Each +1 raises the duration and the deadline together; the remainder
    // encodes the original Start exactly and stays within the new duration.
    expect(twice.timer.durationMs).toBe(durationMs + 120_000);
    expect(twice.runtime).toEqual({
      status: "running",
      remainingMs: durationMs + 120_000,
      deadlineMs: NOW + durationMs + 120_000,
      completedAtMs: null,
    });
    expect(classroomRuntimeGenerationCreatedAtMs(twice.runtime)).toBe(NOW);
    expect(parseClassroomTimeWidgetMetadata(twice)).toEqual(twice);
    const widget = createClassroomTimeWidgetScene({ metadata: twice, x: 0, y: 0, now: NOW + 2_000 });
    expect(activeClassroomTimeAlarmDescriptors("project-1", widget.elements)).toEqual([
      expect.objectContaining({ createdAtMs: NOW, deadlineMs: NOW + durationMs + 120_000 }),
    ]);

    const late = NOW + durationMs + 10 * 60_000;
    const completed = advanceExpiredClassroomTimeWidget(twice, late).metadata;
    if (completed.kind !== "timer") throw new Error("Expected timer metadata.");
    expect(completed.runtime).toEqual({
      status: "completed",
      remainingMs: 0,
      deadlineMs: null,
      completedAtMs: NOW + durationMs + 120_000,
      generationCreatedAtMs: NOW,
    });
    expect(parseClassroomTimeWidgetMetadata(completed)).toEqual(completed);

    // Extending a completed timer pauses it; pause and reset clear the generation.
    const reopened = applyClassroomTimeControl(completed, "timer", "add-minute", late);
    expect(reopened.kind === "timer" && reopened.runtime.status).toBe("paused");
    expect(reopened.kind === "timer" && reopened.runtime).not.toHaveProperty("generationCreatedAtMs");
    const paused = applyClassroomTimeControl(twice, "timer", "pause", NOW + 3_000);
    expect(paused.kind === "timer" && paused.runtime).not.toHaveProperty("generationCreatedAtMs");
    const resumed = applyClassroomTimeControl(paused, "timer", "start", NOW + 9_000);
    expect(resumed.kind === "timer" && classroomRuntimeGenerationCreatedAtMs(resumed.runtime)).toBe(NOW + 9_000);
    const reset = applyClassroomTimeControl(resumed, "timer", "reset", NOW + 10_000);
    expect(reset.kind === "timer" && reset.runtime).not.toHaveProperty("generationCreatedAtMs");
    // Restarting after completion opens a new generation.
    const restarted = applyClassroomTimeControl(completed, "timer", "start", late);
    expect(restarted.kind === "timer" && restarted.runtime).not.toHaveProperty("generationCreatedAtMs");
    expect(restarted.kind === "timer" && classroomRuntimeGenerationCreatedAtMs(restarted.runtime)).toBe(late);
  });

  it("materializes the legacy start when extending a running runtime saved without the field", () => {
    const timer = create("timer");
    if (timer.kind !== "timer") throw new Error("Expected timer metadata.");
    const durationMs = timer.timer.durationMs;
    const legacy = {
      ...timer,
      runtime: { status: "running", remainingMs: durationMs, deadlineMs: NOW + durationMs, completedAtMs: null },
    } as const;
    const legacyWidget = createClassroomTimeWidgetScene({ metadata: legacy, x: 0, y: 0, now: NOW });
    expect(activeClassroomTimeAlarmDescriptors("project-1", legacyWidget.elements)).toEqual([
      expect.objectContaining({ createdAtMs: NOW, deadlineMs: NOW + durationMs }),
    ]);
    const extended = applyClassroomTimeControl(legacy, "timer", "add-minute", NOW + 5_000);
    if (extended.kind !== "timer") throw new Error("Expected timer metadata.");
    expect(extended.runtime).toEqual({
      status: "running",
      remainingMs: durationMs + 60_000,
      deadlineMs: NOW + durationMs + 60_000,
      completedAtMs: null,
    });
    expect(classroomRuntimeGenerationCreatedAtMs(extended.runtime)).toBe(NOW);
    expect(parseClassroomTimeWidgetMetadata(extended)).toEqual(extended);
  });

  it("never extends a generation past the longest supported timer", () => {
    const base = create("pomodoro");
    if (base.kind !== "pomodoro") throw new Error("Expected Pomodoro metadata.");
    const startedAt = 1_000_000;
    const focusDurationMs = MAX_TIMER_DURATION_MS - 30_000;
    const pomodoro = {
      ...base,
      pomodoro: { ...base.pomodoro, focusDurationMs },
      runtime: { ...base.runtime, remainingMs: focusDurationMs },
    };
    const running = applyClassroomTimeControl(pomodoro, "pomodoro", "start", startedAt);
    const now = startedAt + focusDurationMs - 10_000;
    expect(parseClassroomTimeWidgetMetadata(running)).toEqual(running);
    const extended = applyClassroomTimeControl(running, "pomodoro", "add-minute", now);
    if (extended.kind !== "pomodoro") throw new Error("Expected Pomodoro metadata.");
    expect(extended.pomodoro.focusDurationMs).toBe(MAX_TIMER_DURATION_MS);
    expect(extended.runtime).toEqual({
      status: "running",
      phase: "focus",
      completedFocusSessions: 0,
      remainingMs: MAX_TIMER_DURATION_MS,
      deadlineMs: startedAt + MAX_TIMER_DURATION_MS,
      completedAtMs: null,
    });
    expect(classroomRuntimeGenerationCreatedAtMs(extended.runtime)).toBe(startedAt);
    expect(parseClassroomTimeWidgetMetadata(extended)).toEqual(extended);
    // At the ceiling a further +1 cannot move the deadline or the start.
    const capped = applyClassroomTimeControl(extended, "pomodoro", "add-minute", now + 1_000);
    expect(capped.kind === "pomodoro" && capped.runtime).toEqual(extended.runtime);
  });

  it("anchors dashboard Pomodoro catch-up generations at the prior phase deadline", () => {
    const dashboard = create("dashboard");
    if (dashboard.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    const settings = { ...dashboard.pomodoro, autoStartBreaks: true, autoStartFocus: true };
    const started = applyClassroomTimeControl({ ...dashboard, pomodoro: settings }, "pomodoro", "start", NOW);
    if (started.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    expect(Object.keys(started.pomodoroRuntime).sort()).toEqual(BASELINE_POMODORO_RUNTIME_KEYS);
    expect(classroomRuntimeGenerationCreatedAtMs(started.pomodoroRuntime)).toBe(NOW);

    const focusEnd = NOW + settings.focusDurationMs;
    const breakEnd = focusEnd + settings.shortBreakDurationMs;
    // Wake up well into the second focus session.
    const wake = breakEnd + 60_000;
    const result = advanceExpiredClassroomTimeWidget(started, wake);
    expect(result.completedTargets).toEqual(["pomodoro"]);
    if (result.metadata.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    expect(result.metadata.pomodoroRuntime).toEqual({
      status: "running",
      phase: "focus",
      completedFocusSessions: 1,
      remainingMs: settings.focusDurationMs,
      deadlineMs: breakEnd + settings.focusDurationMs,
      completedAtMs: null,
    });
    expect(classroomRuntimeGenerationCreatedAtMs(result.metadata.pomodoroRuntime)).toBe(breakEnd);
    expect(parseClassroomTimeWidgetMetadata(result.metadata)).toEqual(result.metadata);
    const widget = createClassroomTimeWidgetScene({ metadata: result.metadata, x: 0, y: 0, now: wake });
    expect(activeClassroomTimeAlarmDescriptors("project-1", widget.elements)).toEqual([
      expect.objectContaining({
        target: "pomodoro",
        createdAtMs: breakEnd,
        deadlineMs: breakEnd + settings.focusDurationMs,
      }),
    ]);
    // A late Start on the already running phase keeps that generation.
    const restarted = applyClassroomTimeControl(result.metadata, "pomodoro", "start", wake + 1_000);
    expect(restarted.kind === "dashboard" && classroomRuntimeGenerationCreatedAtMs(restarted.pomodoroRuntime))
      .toBe(breakEnd);
    // +1 on an auto-started phase keeps that generation start too.
    const extended = applyClassroomTimeControl(result.metadata, "pomodoro", "add-minute", wake + 2_000);
    if (extended.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    expect(extended.pomodoroRuntime).toMatchObject({
      remainingMs: settings.focusDurationMs + 60_000,
      deadlineMs: breakEnd + settings.focusDurationMs + 60_000,
    });
    expect(Object.keys(extended.pomodoroRuntime).sort()).toEqual(BASELINE_POMODORO_RUNTIME_KEYS);
    expect(classroomRuntimeGenerationCreatedAtMs(extended.pomodoroRuntime)).toBe(breakEnd);
    expect(parseClassroomTimeWidgetMetadata(extended)).toEqual(extended);
  });

  it("keeps a dashboard serializable when Pomodoro catch-up reaches its transition ceiling", () => {
    const dashboard = create("dashboard");
    if (dashboard.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    const settings = {
      ...dashboard.pomodoro,
      focusDurationMs: 1_000,
      shortBreakDurationMs: 1_000,
      longBreakDurationMs: 1_000,
      autoStartBreaks: true,
      autoStartFocus: true,
    };
    const started = applyClassroomTimeControl({
      ...dashboard,
      pomodoro: settings,
      pomodoroRuntime: { ...dashboard.pomodoroRuntime, remainingMs: settings.focusDurationMs },
    }, "pomodoro", "start", NOW);
    const result = advanceExpiredClassroomTimeWidget(started, NOW + 10_001_000);

    expect(result.metadata.kind).toBe("dashboard");
    if (result.metadata.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    expect(result.metadata.pomodoroRuntime).toMatchObject({
      status: "paused",
      deadlineMs: null,
      completedAtMs: null,
    });
    expect(parseClassroomTimeWidgetMetadata(result.metadata)).toEqual(result.metadata);
  });

  it("keeps every running writer path readable by deployed baseline f779ffcc", () => {
    const timer = create("timer");
    const dashboard = create("dashboard");
    if (dashboard.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    const autoDashboard = {
      ...dashboard,
      pomodoro: { ...dashboard.pomodoro, autoStartBreaks: true, autoStartFocus: true },
    };
    const started = applyClassroomTimeControl(timer, "timer", "start", NOW);
    const extended = applyClassroomTimeControl(started, "timer", "add-minute", NOW + 5_000);
    const pomodoroStarted = applyClassroomTimeControl(autoDashboard, "pomodoro", "start", NOW);
    const autoAdvanced = advanceExpiredClassroomTimeWidget(
      pomodoroStarted,
      NOW + autoDashboard.pomodoro.focusDurationMs + 12_345,
    ).metadata;
    const autoExtended = applyClassroomTimeControl(autoAdvanced, "pomodoro", "add-minute", NOW + 2_000_000);
    const skipped = applyClassroomTimeControl(autoExtended, "pomodoro", "skip", NOW + 2_100_000);
    const resumed = applyClassroomTimeControl(
      applyClassroomTimeControl(started, "timer", "pause", NOW + 7_000),
      "timer",
      "start",
      NOW + 9_000,
    );
    for (const metadata of [started, extended, pomodoroStarted, autoAdvanced, autoExtended, skipped, resumed]) {
      // Writers no longer emit the field, so the strict baseline parser and the
      // current parser both accept the exact same record.
      expect(JSON.stringify(metadata)).not.toContain("generationCreatedAtMs");
      expect(parseBaselineClassroomTimeWidgetMetadata(JSON.parse(JSON.stringify(metadata)))).toEqual(metadata);
      expect(parseClassroomTimeWidgetMetadata(metadata)).toEqual(metadata);
    }
    if (autoAdvanced.kind !== "dashboard") throw new Error("Expected dashboard metadata.");
    expect(classroomRuntimeGenerationCreatedAtMs(autoAdvanced.pomodoroRuntime))
      .toBe(NOW + autoDashboard.pomodoro.focusDurationMs);
  });

  it("resolves only referenced project events plus device events into display labels", () => {
    const metadata = create("calendar");
    if (metadata.kind !== "calendar") throw new Error("Expected calendar metadata.");
    metadata.calendar.projectEventIds.push("project-event");
    const widget = createClassroomTimeWidgetScene({ metadata, x: 0, y: 0, now: NOW });
    const event = (id: string, title: string, color: string, note?: string) => ({
      schemaVersion: 1 as const,
      id,
      date: "2026-08-21",
      title,
      ...(note ? { note } : {}),
      color,
      allDay: true,
      createdAt: "2026-08-21T00:00:00.000Z",
      updatedAt: "2026-08-21T00:00:00.000Z",
    });
    const context = classroomTimeRenderContext(
      widget.elements as readonly ExcalidrawElement[],
      createClassroomCalendarStoreV1("project", [
        event("project-event", "Assembly", "#4169e1", "Gym doors open at 9"),
        event("hidden", "Hidden", "#000000"),
      ]),
      createClassroomCalendarStoreV1("device", [event("device-event", "Personal", "#aa00cc", "Private reminder")]),
      new Date(2026, 7, 21).getTime(),
      "dark",
    );
    expect(context.boardTheme).toBe("dark");
    expect(context.calendarEventLabelsByOwner?.[metadata.ownerId]).toEqual([
      "08-21 · Personal",
      "08-21 · Assembly",
    ]);
    expect(context.calendarEventsByOwner?.[metadata.ownerId]).toEqual([
      {
        date: "2026-08-21",
        label: "Personal",
        note: "Private reminder",
        color: "#AA00CC",
      },
      {
        date: "2026-08-21",
        label: "Assembly",
        note: "Gym doors open at 9",
        color: "#4169E1",
      },
    ]);
  });

  it("shows all project events when a new widget has no explicit event selection", () => {
    const metadata = create("calendar");
    if (metadata.kind !== "calendar") throw new Error("Expected calendar metadata.");
    metadata.calendar.showDeviceEvents = false;
    const widget = createClassroomTimeWidgetScene({ metadata, x: 0, y: 0, now: NOW });
    const event = {
      schemaVersion: 1 as const,
      id: "existing-event",
      date: "2026-08-22",
      title: "Existing project event",
      color: "#4169e1",
      allDay: true,
      createdAt: "2026-08-21T00:00:00.000Z",
      updatedAt: "2026-08-21T00:00:00.000Z",
    };
    const context = classroomTimeRenderContext(
      widget.elements,
      createClassroomCalendarStoreV1("project", [event]),
      createClassroomCalendarStoreV1("device"),
      new Date(2026, 7, 21).getTime(),
    );
    expect(context.calendarEventLabelsByOwner?.[metadata.ownerId]).toEqual([
      "08-22 · Existing project event",
    ]);
  });
});
