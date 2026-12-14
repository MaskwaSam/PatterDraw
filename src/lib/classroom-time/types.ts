import {
  CLASSROOM_TIME_SCHEMA_VERSION,
  MAX_CLASSROOM_TIME_LABEL_LENGTH,
  MAX_TIMER_DURATION_MS,
  MIN_TIMER_DURATION_MS,
  SAFE_HEX_COLOR_PATTERN,
} from "./constants";
import {
  parseProjectCalendarTransferCache,
  type ProjectCalendarTransferCacheV1,
} from "./calendar";

export type {
  ClassroomCalendarEventV1,
  ClassroomCalendarStoreV1,
  ClassroomDeviceCalendarStoreV1,
  ClassroomProjectCalendarStoreV1,
  ProjectCalendarTransferCacheV1,
} from "./calendar";

export const CLASSROOM_TIME_WIDGET_KINDS = [
  "clock",
  "timer",
  "pomodoro",
  "calendar",
  "dashboard",
] as const;
export type ClassroomTimeWidgetKind = typeof CLASSROOM_TIME_WIDGET_KINDS[number];

export const CLASSROOM_TIME_WIDGET_ROLES = [
  "anchor",
  "shell",
  "title",
  "label",
  "primary-value",
  "primary-text",
  "secondary-value",
  "secondary-text",
  "date",
  "date-text",
  "weekday",
  "calendar-text",
  "hour-hand",
  "clock-hour-hand",
  "minute-hand",
  "clock-minute-hand",
  "second-hand",
  "clock-second-hand",
  "progress-ring",
  "progress-track",
  "progress-value",
  "phase-label",
  "cycle-label",
  "calendar-month",
  "dashboard-clock-primary",
  "dashboard-clock-secondary",
  "dashboard-timer-primary",
  "dashboard-timer-secondary",
  "dashboard-pomodoro-primary",
  "dashboard-pomodoro-secondary",
  "dashboard-calendar-month",
] as const;
type ClassroomTimeFixedWidgetRole = typeof CLASSROOM_TIME_WIDGET_ROLES[number];
type ClassroomTimeIndexedWidgetRole =
  | `calendar-day-${number}`
  | `calendar-weekday-${number}`
  | `calendar-event-${number}`
  | `dashboard-calendar-day-${number}`;
export type ClassroomTimeWidgetRole = ClassroomTimeFixedWidgetRole | ClassroomTimeIndexedWidgetRole;

export const ALARM_TONES = ["warm-chime", "gentle-bell", "bright-marimba"] as const;
export type ClassroomAlarmTone = typeof ALARM_TONES[number];

export const TIMER_STATUSES = ["idle", "running", "paused", "completed"] as const;
export type ClassroomTimerStatus = typeof TIMER_STATUSES[number];

export const POMODORO_PHASES = ["focus", "short-break", "long-break"] as const;
export type ClassroomPomodoroPhase = typeof POMODORO_PHASES[number];

export interface ClassroomTimeChildDataV1 {
  version: 1;
  ownerId: string;
  role: ClassroomTimeWidgetRole;
}

export interface ClassroomTimeAppearanceV1 {
  foregroundColor: string;
  backgroundColor: string;
  accentColor: string;
  borderColor: string;
  opacity: number;
  theme: "light" | "dark" | "auto";
}

export interface ClassroomAlarmSettingsV1 {
  enabled: boolean;
  tone: ClassroomAlarmTone;
  repeat: boolean;
}

export interface ClassroomClockSettingsV1 {
  display: "digital" | "analog";
  hourCycle: 12 | 24;
  showSeconds: boolean;
  showDate: boolean;
  showWeekday: boolean;
  showTimezone: boolean;
  timeZone: string | null;
}

export interface ClassroomTimerSettingsV1 {
  durationMs: number;
  progressStyle: "ring" | "bar" | "none";
}

export interface ClassroomTimerRuntimeV1 {
  status: ClassroomTimerStatus;
  remainingMs: number;
  deadlineMs: number | null;
  completedAtMs: number | null;
  /**
   * In-memory start time of a completed alarm generation. Running runtimes
   * never carry it: their exact start is encoded as `deadlineMs - remainingMs`
   * so the persisted record keeps the strict V1 key set older releases parse.
   * A completed generation is persisted beside the runtime in the anchor's
   * `classroomTimeWidgetGeneration` sidecar and merged back here on read.
   * Idle, paused, and legacy completed runtimes omit it; see
   * `classroomRuntimeGenerationCreatedAtMs` for the fail-safe reading.
   */
  generationCreatedAtMs?: number;
}

export interface ClassroomPomodoroSettingsV1 {
  focusDurationMs: number;
  shortBreakDurationMs: number;
  longBreakDurationMs: number;
  cyclesBeforeLongBreak: number;
  autoStartFocus: boolean;
  autoStartBreaks: boolean;
  progressStyle: "ring" | "bar" | "none";
}

export interface ClassroomPomodoroRuntimeV1 {
  status: ClassroomTimerStatus;
  phase: ClassroomPomodoroPhase;
  completedFocusSessions: number;
  remainingMs: number;
  deadlineMs: number | null;
  completedAtMs: number | null;
  /** See `ClassroomTimerRuntimeV1.generationCreatedAtMs`. */
  generationCreatedAtMs?: number;
}

export type ClassroomCalendarTransferCacheV1 = ProjectCalendarTransferCacheV1;

export interface ClassroomCalendarSettingsV1 {
  view: "month" | "week" | "agenda";
  showProjectEvents: boolean;
  showDeviceEvents: boolean;
  showWeekends: boolean;
  showWeekNumbers: boolean;
  highlightToday: boolean;
  density: "comfortable" | "compact";
  projectEventIds: string[];
  transferCache: ClassroomCalendarTransferCacheV1 | null;
}

export interface ClassroomDashboardPanelsV1 {
  clock: boolean;
  timer: boolean;
  pomodoro: boolean;
  calendar: boolean;
}

interface ClassroomTimeWidgetBaseV1 {
  version: 1;
  ownerId: string;
  label: string;
  appearance: ClassroomTimeAppearanceV1;
}

export interface ClassroomClockWidgetMetadataV1 extends ClassroomTimeWidgetBaseV1 {
  kind: "clock";
  clock: ClassroomClockSettingsV1;
}

export interface ClassroomTimerWidgetMetadataV1 extends ClassroomTimeWidgetBaseV1 {
  kind: "timer";
  timer: ClassroomTimerSettingsV1;
  runtime: ClassroomTimerRuntimeV1;
  alarm: ClassroomAlarmSettingsV1;
}

export interface ClassroomPomodoroWidgetMetadataV1 extends ClassroomTimeWidgetBaseV1 {
  kind: "pomodoro";
  pomodoro: ClassroomPomodoroSettingsV1;
  runtime: ClassroomPomodoroRuntimeV1;
  alarm: ClassroomAlarmSettingsV1;
}

export interface ClassroomCalendarWidgetMetadataV1 extends ClassroomTimeWidgetBaseV1 {
  kind: "calendar";
  calendar: ClassroomCalendarSettingsV1;
}

export interface ClassroomDashboardWidgetMetadataV1 extends ClassroomTimeWidgetBaseV1 {
  kind: "dashboard";
  panels: ClassroomDashboardPanelsV1;
  clock: ClassroomClockSettingsV1;
  timer: ClassroomTimerSettingsV1;
  timerRuntime: ClassroomTimerRuntimeV1;
  pomodoro: ClassroomPomodoroSettingsV1;
  pomodoroRuntime: ClassroomPomodoroRuntimeV1;
  calendar: ClassroomCalendarSettingsV1;
  alarm: ClassroomAlarmSettingsV1;
}

export type ClassroomTimeWidgetMetadataV1 =
  | ClassroomClockWidgetMetadataV1
  | ClassroomTimerWidgetMetadataV1
  | ClassroomPomodoroWidgetMetadataV1
  | ClassroomCalendarWidgetMetadataV1
  | ClassroomDashboardWidgetMetadataV1;

export const DEFAULT_CLASSROOM_TIME_APPEARANCE: Readonly<ClassroomTimeAppearanceV1> = Object.freeze({
  foregroundColor: "#1f2937",
  backgroundColor: "#ffffff",
  accentColor: "#2563eb",
  borderColor: "#94a3b8",
  opacity: 1,
  theme: "auto",
});

export const DEFAULT_CLASSROOM_ALARM_SETTINGS: Readonly<ClassroomAlarmSettingsV1> = Object.freeze({
  enabled: true,
  tone: "warm-chime",
  repeat: false,
});

export const DEFAULT_CLASSROOM_CLOCK_SETTINGS: Readonly<ClassroomClockSettingsV1> = Object.freeze({
  display: "digital",
  hourCycle: 12,
  showSeconds: true,
  showDate: true,
  showWeekday: true,
  showTimezone: false,
  timeZone: null,
});

export const DEFAULT_CLASSROOM_TIMER_SETTINGS: Readonly<ClassroomTimerSettingsV1> = Object.freeze({
  durationMs: 5 * 60 * 1_000,
  progressStyle: "none",
});

export const DEFAULT_CLASSROOM_POMODORO_SETTINGS: Readonly<ClassroomPomodoroSettingsV1> = Object.freeze({
  focusDurationMs: 25 * 60 * 1_000,
  shortBreakDurationMs: 5 * 60 * 1_000,
  longBreakDurationMs: 15 * 60 * 1_000,
  cyclesBeforeLongBreak: 4,
  autoStartFocus: false,
  autoStartBreaks: false,
  progressStyle: "none",
});

export const DEFAULT_CLASSROOM_CALENDAR_SETTINGS: Readonly<ClassroomCalendarSettingsV1> = Object.freeze({
  view: "month",
  showProjectEvents: true,
  showDeviceEvents: true,
  showWeekends: true,
  showWeekNumbers: false,
  highlightToday: true,
  density: "comfortable",
  projectEventIds: Object.freeze([]) as unknown as string[],
  transferCache: null,
});

export const DEFAULT_CLASSROOM_TIME_WIDGET_LABELS: Readonly<Record<ClassroomTimeWidgetKind, string>> = Object.freeze({
  clock: "Class Clock",
  timer: "Class Timer",
  pomodoro: "Focus Session",
  calendar: "Class Calendar",
  dashboard: "Classroom Dashboard",
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function hasOnlyKeys(record: Record<string, unknown>, allowed: readonly string[]): boolean {
  const keys = Object.keys(record);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}

function isEnum<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === "string" && values.includes(value as T);
}

export function isClassroomTimeWidgetRole(value: unknown): value is ClassroomTimeWidgetRole {
  if (isEnum(value, CLASSROOM_TIME_WIDGET_ROLES)) return true;
  if (typeof value !== "string") return false;
  const match = /^(calendar-day|calendar-weekday|calendar-event|dashboard-calendar-day)-(\d+)$/.exec(value);
  if (!match) return false;
  const index = Number(match[2]);
  if (!Number.isSafeInteger(index)) return false;
  if (match[1] === "calendar-day") return index < 42;
  if (match[1] === "calendar-weekday") return index < 7;
  if (match[1] === "calendar-event") return index < 6;
  return index < 14;
}

export function isClassroomTimeId(value: unknown): value is string {
  return typeof value === "string"
    && value.length >= 1
    && value.length <= 128
    && /^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value);
}

export function isSafeClassroomTimeColor(value: unknown): value is string {
  return typeof value === "string" && SAFE_HEX_COLOR_PATTERN.test(value);
}

function isFiniteTimestamp(value: unknown): value is number {
  return typeof value === "number"
    && Number.isSafeInteger(value)
    && value >= 0;
}

function isDuration(value: unknown): value is number {
  return typeof value === "number"
    && Number.isSafeInteger(value)
    && value >= MIN_TIMER_DURATION_MS
    && value <= MAX_TIMER_DURATION_MS;
}

function isRemaining(value: unknown): value is number {
  return typeof value === "number"
    && Number.isSafeInteger(value)
    && value >= 0
    && value <= MAX_TIMER_DURATION_MS;
}

function validTimeZone(value: unknown): value is string | null {
  if (value === null) return true;
  if (typeof value !== "string" || value.length < 1 || value.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export function parseClassroomTimeChildData(value: unknown): ClassroomTimeChildDataV1 | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ["version", "ownerId", "role"])) return null;
  if (value.version !== CLASSROOM_TIME_SCHEMA_VERSION
    || !isClassroomTimeId(value.ownerId)
    || !isClassroomTimeWidgetRole(value.role)) return null;
  return { version: 1, ownerId: value.ownerId, role: value.role };
}

export function parseClassroomTimeAppearance(value: unknown): ClassroomTimeAppearanceV1 | null {
  const keys = ["foregroundColor", "backgroundColor", "accentColor", "borderColor", "opacity", "theme"];
  if (!isRecord(value) || !hasOnlyKeys(value, keys)) return null;
  if (!isSafeClassroomTimeColor(value.foregroundColor)
    || !isSafeClassroomTimeColor(value.backgroundColor)
    || !isSafeClassroomTimeColor(value.accentColor)
    || !isSafeClassroomTimeColor(value.borderColor)
    || typeof value.opacity !== "number"
    || !Number.isFinite(value.opacity)
    || value.opacity < 0
    || value.opacity > 1
    || !isEnum(value.theme, ["light", "dark", "auto"] as const)) return null;
  return {
    foregroundColor: value.foregroundColor,
    backgroundColor: value.backgroundColor,
    accentColor: value.accentColor,
    borderColor: value.borderColor,
    opacity: value.opacity,
    theme: value.theme,
  };
}

export function parseClassroomAlarmSettings(value: unknown): ClassroomAlarmSettingsV1 | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ["enabled", "tone", "repeat"])) return null;
  if (typeof value.enabled !== "boolean"
    || !isEnum(value.tone, ALARM_TONES)
    || typeof value.repeat !== "boolean") return null;
  return { enabled: value.enabled, tone: value.tone, repeat: value.repeat };
}

export function parseClassroomClockSettings(value: unknown): ClassroomClockSettingsV1 | null {
  const keys = ["display", "hourCycle", "showSeconds", "showDate", "showWeekday", "showTimezone", "timeZone"];
  if (!isRecord(value) || !hasOnlyKeys(value, keys)) return null;
  if (!isEnum(value.display, ["digital", "analog"] as const)
    || (value.hourCycle !== 12 && value.hourCycle !== 24)
    || typeof value.showSeconds !== "boolean"
    || typeof value.showDate !== "boolean"
    || typeof value.showWeekday !== "boolean"
    || typeof value.showTimezone !== "boolean"
    || !validTimeZone(value.timeZone)) return null;
  return {
    // Keep accepting archived analog settings, but shelve the unsupported
    // renderer by migrating every loaded clock to the safe digital display.
    display: "digital",
    hourCycle: value.hourCycle,
    showSeconds: value.showSeconds,
    showDate: value.showDate,
    showWeekday: value.showWeekday,
    showTimezone: value.showTimezone,
    timeZone: value.timeZone,
  };
}

export function parseClassroomTimerSettings(value: unknown): ClassroomTimerSettingsV1 | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ["durationMs", "progressStyle"])) return null;
  if (!isDuration(value.durationMs)
    || !isEnum(value.progressStyle, ["ring", "bar", "none"] as const)) return null;
  // Legacy ring and bar values remain importable. Dynamic path rendering is
  // currently shelved, so countdown text is the only persisted presentation.
  return { durationMs: value.durationMs, progressStyle: "none" };
}

/** Accepts the V1 runtime keys with or without the optional generation field. */
function hasRuntimeKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  return hasOnlyKeys(record, keys) || hasOnlyKeys(record, [...keys, "generationCreatedAtMs"]);
}

type ParsedGeneration = { valid: true; createdAtMs: number | null } | { valid: false };

/**
 * Validates a stored generation start against the already validated runtime.
 * Absent and null both mean "no recorded generation" (legacy or idle/paused).
 * A present value must be a timestamp that is only carried by running or
 * completed runtimes, must not postdate the generation's deadline (or, for a
 * running runtime, the start implied by its remainder), and must not span more
 * than the longest supported timer, matching the alarm registry's bound.
 */
function parseRuntimeGeneration(
  record: Record<string, unknown>,
  status: ClassroomTimerStatus,
  remainingMs: number,
  deadlineMs: number | null,
  completedAtMs: number | null,
): ParsedGeneration {
  const value = record.generationCreatedAtMs;
  if (value === undefined || value === null) return { valid: true, createdAtMs: null };
  if (!isFiniteTimestamp(value)) return { valid: false };
  const endMs = status === "running" ? deadlineMs : status === "completed" ? completedAtMs : null;
  if (endMs === null) return { valid: false };
  const latestStartMs = status === "running" ? endMs - remainingMs : endMs;
  if (value > latestStartMs || endMs - value > MAX_TIMER_DURATION_MS) return { valid: false };
  return { valid: true, createdAtMs: value };
}

/**
 * Folds a validated generation into the parsed runtime. Running runtimes encode
 * the start as `deadlineMs - remainingMs` instead of carrying the field, so a
 * running record written by an intermediate build is normalized to that
 * baseline-compatible shape when the encoded remainder still fits the phase
 * duration; otherwise the unrepresentable field is ignored and the remainder's
 * implied start stays authoritative. Only completed runtimes keep the field.
 */
function withGeneration<T extends { status: ClassroomTimerStatus; remainingMs: number; deadlineMs: number | null }>(
  runtime: T,
  createdAtMs: number | null,
  durationMs: number,
): T & { generationCreatedAtMs?: number } {
  if (createdAtMs === null) return runtime;
  if (runtime.status === "running") {
    if (runtime.deadlineMs === null) return runtime;
    const encodedMs = runtime.deadlineMs - createdAtMs;
    return encodedMs <= durationMs ? { ...runtime, remainingMs: encodedMs } : runtime;
  }
  return { ...runtime, generationCreatedAtMs: createdAtMs };
}

/**
 * Fail-safe reading of the alarm generation start a runtime carries.
 *
 * - running: the persisted value, or for legacy runtimes without one the
 *   start implied by `deadlineMs - remainingMs` (the value earlier releases
 *   used for the alarm job).
 * - completed: only the persisted value; legacy completed runtimes return
 *   null because the start cannot be proven from a completed record.
 * - idle / paused: null.
 */
export function classroomRuntimeGenerationCreatedAtMs(
  runtime: Pick<ClassroomTimerRuntimeV1, "status" | "remainingMs" | "deadlineMs" | "generationCreatedAtMs">,
): number | null {
  if (runtime.status === "running" && runtime.deadlineMs !== null) {
    return runtime.generationCreatedAtMs ?? Math.max(0, runtime.deadlineMs - runtime.remainingMs);
  }
  if (runtime.status === "completed") return runtime.generationCreatedAtMs ?? null;
  return null;
}

/** Returns the runtime without a generation field, for states that have none. */
export function withoutClassroomRuntimeGeneration<T extends { generationCreatedAtMs?: number }>(
  runtime: T,
): Omit<T, "generationCreatedAtMs"> {
  if (!("generationCreatedAtMs" in runtime)) return runtime;
  const { generationCreatedAtMs: _removed, ...rest } = runtime;
  return rest;
}

export function parseClassroomTimerRuntime(value: unknown, durationMs: number): ClassroomTimerRuntimeV1 | null {
  if (!isRecord(value)
    || !hasRuntimeKeys(value, ["status", "remainingMs", "deadlineMs", "completedAtMs"])) return null;
  if (!isEnum(value.status, TIMER_STATUSES)
    || !isRemaining(value.remainingMs)
    || value.remainingMs > durationMs
    || !(value.deadlineMs === null || isFiniteTimestamp(value.deadlineMs))
    || !(value.completedAtMs === null || isFiniteTimestamp(value.completedAtMs))) return null;
  if ((value.status === "running") !== (value.deadlineMs !== null)) return null;
  if ((value.status === "completed") !== (value.completedAtMs !== null)) return null;
  if (value.status === "completed" && value.remainingMs !== 0) return null;
  const generation = parseRuntimeGeneration(
    value,
    value.status,
    value.remainingMs,
    value.deadlineMs,
    value.completedAtMs,
  );
  if (!generation.valid) return null;
  return withGeneration({
    status: value.status,
    remainingMs: value.remainingMs,
    deadlineMs: value.deadlineMs,
    completedAtMs: value.completedAtMs,
  }, generation.createdAtMs, durationMs);
}

export function parseClassroomPomodoroSettings(value: unknown): ClassroomPomodoroSettingsV1 | null {
  const keys = ["focusDurationMs", "shortBreakDurationMs", "longBreakDurationMs", "cyclesBeforeLongBreak", "autoStartFocus", "autoStartBreaks", "progressStyle"];
  if (!isRecord(value) || !hasOnlyKeys(value, keys)) return null;
  if (!isDuration(value.focusDurationMs)
    || !isDuration(value.shortBreakDurationMs)
    || !isDuration(value.longBreakDurationMs)
    || typeof value.cyclesBeforeLongBreak !== "number"
    || !Number.isSafeInteger(value.cyclesBeforeLongBreak)
    || value.cyclesBeforeLongBreak < 1
    || value.cyclesBeforeLongBreak > 12
    || typeof value.autoStartFocus !== "boolean"
    || typeof value.autoStartBreaks !== "boolean"
    || !isEnum(value.progressStyle, ["ring", "bar", "none"] as const)) return null;
  return {
    focusDurationMs: value.focusDurationMs,
    shortBreakDurationMs: value.shortBreakDurationMs,
    longBreakDurationMs: value.longBreakDurationMs,
    cyclesBeforeLongBreak: value.cyclesBeforeLongBreak,
    autoStartFocus: value.autoStartFocus,
    autoStartBreaks: value.autoStartBreaks,
    // Preserve compatibility with archived ring and bar settings while
    // shelving dynamic progress paths until their geometry is reintroduced.
    progressStyle: "none",
  };
}

export function pomodoroPhaseDurationMs(
  settings: ClassroomPomodoroSettingsV1,
  phase: ClassroomPomodoroPhase,
): number {
  if (phase === "focus") return settings.focusDurationMs;
  return phase === "short-break" ? settings.shortBreakDurationMs : settings.longBreakDurationMs;
}

export function parseClassroomPomodoroRuntime(value: unknown, settings: ClassroomPomodoroSettingsV1): ClassroomPomodoroRuntimeV1 | null {
  const keys = ["status", "phase", "completedFocusSessions", "remainingMs", "deadlineMs", "completedAtMs"];
  if (!isRecord(value) || !hasRuntimeKeys(value, keys)) return null;
  if (!isEnum(value.status, TIMER_STATUSES)
    || !isEnum(value.phase, POMODORO_PHASES)
    || typeof value.completedFocusSessions !== "number"
    || !Number.isSafeInteger(value.completedFocusSessions)
    || value.completedFocusSessions < 0
    || !isRemaining(value.remainingMs)
    || value.remainingMs > pomodoroPhaseDurationMs(settings, value.phase)
    || !(value.deadlineMs === null || isFiniteTimestamp(value.deadlineMs))
    || !(value.completedAtMs === null || isFiniteTimestamp(value.completedAtMs))) return null;
  if ((value.status === "running") !== (value.deadlineMs !== null)) return null;
  if ((value.status === "completed") !== (value.completedAtMs !== null)) return null;
  if (value.status === "completed" && value.remainingMs !== 0) return null;
  const generation = parseRuntimeGeneration(
    value,
    value.status,
    value.remainingMs,
    value.deadlineMs,
    value.completedAtMs,
  );
  if (!generation.valid) return null;
  return withGeneration({
    status: value.status,
    phase: value.phase,
    completedFocusSessions: value.completedFocusSessions,
    remainingMs: value.remainingMs,
    deadlineMs: value.deadlineMs,
    completedAtMs: value.completedAtMs,
  }, generation.createdAtMs, pomodoroPhaseDurationMs(settings, value.phase));
}

export function parseClassroomCalendarSettings(value: unknown): ClassroomCalendarSettingsV1 | null {
  const keys = ["view", "showProjectEvents", "showDeviceEvents", "showWeekends", "showWeekNumbers", "highlightToday", "density", "projectEventIds", "transferCache"];
  if (!isRecord(value) || !hasOnlyKeys(value, keys)) return null;
  if (!isEnum(value.view, ["month", "week", "agenda"] as const)
    || typeof value.showProjectEvents !== "boolean"
    || typeof value.showDeviceEvents !== "boolean"
    || typeof value.showWeekends !== "boolean"
    || typeof value.showWeekNumbers !== "boolean"
    || typeof value.highlightToday !== "boolean"
    || !isEnum(value.density, ["comfortable", "compact"] as const)
    || !Array.isArray(value.projectEventIds)
    || value.projectEventIds.length > 500
    || value.projectEventIds.some((id) => !isClassroomTimeId(id))) return null;
  const uniqueIds = [...new Set(value.projectEventIds as string[])];
  if (uniqueIds.length !== value.projectEventIds.length) return null;
  const transferCache = value.transferCache === null ? null : parseProjectCalendarTransferCache(value.transferCache);
  if (value.transferCache !== null && transferCache === null) return null;
  return { ...value, projectEventIds: uniqueIds, transferCache } as ClassroomCalendarSettingsV1;
}

function parsePanels(value: unknown): ClassroomDashboardPanelsV1 | null {
  if (!isRecord(value) || !hasOnlyKeys(value, CLASSROOM_TIME_WIDGET_KINDS.slice(0, 4))) return null;
  if (typeof value.clock !== "boolean" || typeof value.timer !== "boolean"
    || typeof value.pomodoro !== "boolean" || typeof value.calendar !== "boolean") return null;
  if (!value.clock && !value.timer && !value.pomodoro && !value.calendar) return null;
  return {
    clock: value.clock,
    timer: value.timer,
    pomodoro: value.pomodoro,
    calendar: value.calendar,
  };
}

export function parseClassroomTimeWidgetMetadata(value: unknown): ClassroomTimeWidgetMetadataV1 | null {
  if (!isRecord(value)) return null;
  const commonKeys = ["version", "ownerId", "kind", "label", "appearance"];
  if (value.version !== 1
    || !isClassroomTimeId(value.ownerId)
    || !isEnum(value.kind, CLASSROOM_TIME_WIDGET_KINDS)
    || typeof value.label !== "string"
    || Array.from(value.label).length > MAX_CLASSROOM_TIME_LABEL_LENGTH
    || /[\u0000-\u001f\u007f]/.test(value.label)
    || (value.label.length > 0 && value.label.trim() !== value.label)) return null;
  const appearance = parseClassroomTimeAppearance(value.appearance);
  if (!appearance) return null;

  const base = { version: 1 as const, ownerId: value.ownerId, label: value.label, appearance };
  if (value.kind === "clock") {
    if (!hasOnlyKeys(value, [...commonKeys, "clock"])) return null;
    const clock = parseClassroomClockSettings(value.clock);
    return clock ? { ...base, kind: "clock", clock } : null;
  }
  if (value.kind === "timer") {
    if (!hasOnlyKeys(value, [...commonKeys, "timer", "runtime", "alarm"])) return null;
    const timer = parseClassroomTimerSettings(value.timer);
    const runtime = timer ? parseClassroomTimerRuntime(value.runtime, timer.durationMs) : null;
    const alarm = parseClassroomAlarmSettings(value.alarm);
    return timer && runtime && alarm ? { ...base, kind: "timer", timer, runtime, alarm } : null;
  }
  if (value.kind === "pomodoro") {
    if (!hasOnlyKeys(value, [...commonKeys, "pomodoro", "runtime", "alarm"])) return null;
    const pomodoro = parseClassroomPomodoroSettings(value.pomodoro);
    const runtime = pomodoro ? parseClassroomPomodoroRuntime(value.runtime, pomodoro) : null;
    const alarm = parseClassroomAlarmSettings(value.alarm);
    return pomodoro && runtime && alarm ? { ...base, kind: "pomodoro", pomodoro, runtime, alarm } : null;
  }
  if (value.kind === "calendar") {
    if (!hasOnlyKeys(value, [...commonKeys, "calendar"])) return null;
    const calendar = parseClassroomCalendarSettings(value.calendar);
    return calendar ? { ...base, kind: "calendar", calendar } : null;
  }
  if (!hasOnlyKeys(value, [...commonKeys, "panels", "clock", "timer", "timerRuntime", "pomodoro", "pomodoroRuntime", "calendar", "alarm"])) return null;
  const panels = parsePanels(value.panels);
  const clock = parseClassroomClockSettings(value.clock);
  const timer = parseClassroomTimerSettings(value.timer);
  const timerRuntime = timer ? parseClassroomTimerRuntime(value.timerRuntime, timer.durationMs) : null;
  const pomodoro = parseClassroomPomodoroSettings(value.pomodoro);
  const pomodoroRuntime = pomodoro ? parseClassroomPomodoroRuntime(value.pomodoroRuntime, pomodoro) : null;
  const calendar = parseClassroomCalendarSettings(value.calendar);
  const alarm = parseClassroomAlarmSettings(value.alarm);
  return panels && clock && timer && timerRuntime && pomodoro && pomodoroRuntime && calendar && alarm
    ? { ...base, kind: "dashboard", panels, clock, timer, timerRuntime, pomodoro, pomodoroRuntime, calendar, alarm }
    : null;
}

/** Strict validator used at archive, paste, library, and scene boundaries. */
export function sanitizeClassroomTimeWidgetMetadata(value: unknown): ClassroomTimeWidgetMetadataV1 {
  const parsed = parseClassroomTimeWidgetMetadata(value);
  if (!parsed) throw new TypeError("Classroom time widget metadata is invalid.");
  return parsed;
}

export function createIdleTimerRuntime(durationMs: number): ClassroomTimerRuntimeV1 {
  if (!isDuration(durationMs)) throw new RangeError("Timer duration is outside the supported range.");
  return { status: "idle", remainingMs: durationMs, deadlineMs: null, completedAtMs: null };
}

export function createIdlePomodoroRuntime(settings: ClassroomPomodoroSettingsV1): ClassroomPomodoroRuntimeV1 {
  if (!parseClassroomPomodoroSettings(settings)) throw new RangeError("Pomodoro settings are invalid.");
  return {
    status: "idle",
    phase: "focus",
    completedFocusSessions: 0,
    remainingMs: settings.focusDurationMs,
    deadlineMs: null,
    completedAtMs: null,
  };
}

function defaultCalendarSettings(): ClassroomCalendarSettingsV1 {
  return {
    ...DEFAULT_CLASSROOM_CALENDAR_SETTINGS,
    projectEventIds: [],
    transferCache: null,
  };
}

export function createDefaultClassroomTimeWidgetMetadata(
  kind: ClassroomTimeWidgetKind,
  ownerId: string,
): ClassroomTimeWidgetMetadataV1 {
  if (!isClassroomTimeId(ownerId)) throw new TypeError("Classroom time widget owner ID is invalid.");
  const base = {
    version: 1 as const,
    ownerId,
    label: DEFAULT_CLASSROOM_TIME_WIDGET_LABELS[kind],
    appearance: { ...DEFAULT_CLASSROOM_TIME_APPEARANCE },
  };
  if (kind === "clock") {
    return { ...base, kind, clock: { ...DEFAULT_CLASSROOM_CLOCK_SETTINGS } };
  }
  if (kind === "timer") {
    const timer = { ...DEFAULT_CLASSROOM_TIMER_SETTINGS };
    return {
      ...base,
      kind,
      timer,
      runtime: createIdleTimerRuntime(timer.durationMs),
      alarm: { ...DEFAULT_CLASSROOM_ALARM_SETTINGS },
    };
  }
  if (kind === "pomodoro") {
    const pomodoro = { ...DEFAULT_CLASSROOM_POMODORO_SETTINGS };
    return {
      ...base,
      kind,
      pomodoro,
      runtime: createIdlePomodoroRuntime(pomodoro),
      alarm: { ...DEFAULT_CLASSROOM_ALARM_SETTINGS },
    };
  }
  if (kind === "calendar") {
    return { ...base, kind, calendar: defaultCalendarSettings() };
  }
  const timer = { ...DEFAULT_CLASSROOM_TIMER_SETTINGS };
  const pomodoro = { ...DEFAULT_CLASSROOM_POMODORO_SETTINGS };
  return {
    ...base,
    kind,
    panels: { clock: true, timer: true, pomodoro: true, calendar: true },
    clock: { ...DEFAULT_CLASSROOM_CLOCK_SETTINGS },
    timer,
    timerRuntime: createIdleTimerRuntime(timer.durationMs),
    pomodoro,
    pomodoroRuntime: createIdlePomodoroRuntime(pomodoro),
    calendar: defaultCalendarSettings(),
    alarm: { ...DEFAULT_CLASSROOM_ALARM_SETTINGS },
  };
}

/**
 * Anchor `customData` key for the completed-generation sidecar. Deployed
 * releases parse `classroomTimeWidget` with a strict V1 key set, so the exact
 * start of a completed alarm generation cannot live inside the runtime there.
 * Older readers preserve unknown `customData` keys (their scene repair may drop
 * this one, after which current readers simply have no completed authority).
 */
export const CLASSROOM_TIME_GENERATION_CUSTOM_DATA_KEY = "classroomTimeWidgetGeneration";

export type ClassroomTimeGenerationTarget = "timer" | "pomodoro";

export interface ClassroomTimeCompletedGenerationV1 {
  createdAtMs: number;
  /** The completed runtime's `completedAtMs`, which binds the entry to it. */
  deadlineMs: number;
}

export interface ClassroomTimeWidgetGenerationSidecarV1 {
  version: 1;
  /** Owner and anchor element the generation belongs to; never transferable. */
  ownerId: string;
  anchorId: string;
  timer?: ClassroomTimeCompletedGenerationV1;
  pomodoro?: ClassroomTimeCompletedGenerationV1;
}

function parseCompletedGeneration(value: unknown): ClassroomTimeCompletedGenerationV1 | null {
  if (!isRecord(value) || !hasOnlyKeys(value, ["createdAtMs", "deadlineMs"])) return null;
  if (!isFiniteTimestamp(value.createdAtMs)
    || !isFiniteTimestamp(value.deadlineMs)
    || value.createdAtMs > value.deadlineMs
    || value.deadlineMs - value.createdAtMs > MAX_TIMER_DURATION_MS) return null;
  return { createdAtMs: value.createdAtMs, deadlineMs: value.deadlineMs };
}

/** Strictly validates a sidecar; any malformed part rejects the whole record. */
export function parseClassroomTimeWidgetGenerationSidecar(value: unknown): ClassroomTimeWidgetGenerationSidecarV1 | null {
  if (!isRecord(value)) return null;
  const keys = Object.keys(value);
  const optional = keys.filter((key) => key === "timer" || key === "pomodoro");
  if (!optional.length
    || !hasOnlyKeys(value, ["version", "ownerId", "anchorId", ...optional])
    || value.version !== CLASSROOM_TIME_SCHEMA_VERSION
    || !isClassroomTimeId(value.ownerId)
    || typeof value.anchorId !== "string"
    || value.anchorId.length < 1
    || value.anchorId.length > 128) return null;
  const sidecar: ClassroomTimeWidgetGenerationSidecarV1 = { version: 1, ownerId: value.ownerId, anchorId: value.anchorId };
  for (const target of optional as ClassroomTimeGenerationTarget[]) {
    const generation = parseCompletedGeneration(value[target]);
    if (!generation) return null;
    sidecar[target] = generation;
  }
  return sidecar;
}

type GenerationRuntime = ClassroomTimerRuntimeV1 | ClassroomPomodoroRuntimeV1;

function generationRuntimes(
  metadata: ClassroomTimeWidgetMetadataV1,
): Partial<Record<ClassroomTimeGenerationTarget, GenerationRuntime>> {
  if (metadata.kind === "timer") return { timer: metadata.runtime };
  if (metadata.kind === "pomodoro") return { pomodoro: metadata.runtime };
  if (metadata.kind === "dashboard") return { timer: metadata.timerRuntime, pomodoro: metadata.pomodoroRuntime };
  return {};
}

function mapGenerationRuntimes(
  metadata: ClassroomTimeWidgetMetadataV1,
  map: (runtime: GenerationRuntime, target: ClassroomTimeGenerationTarget) => GenerationRuntime,
): ClassroomTimeWidgetMetadataV1 {
  if (metadata.kind === "timer") {
    const runtime = map(metadata.runtime, "timer") as ClassroomTimerRuntimeV1;
    return runtime === metadata.runtime ? metadata : { ...metadata, runtime };
  }
  if (metadata.kind === "pomodoro") {
    const runtime = map(metadata.runtime, "pomodoro") as ClassroomPomodoroRuntimeV1;
    return runtime === metadata.runtime ? metadata : { ...metadata, runtime };
  }
  if (metadata.kind === "dashboard") {
    const timerRuntime = map(metadata.timerRuntime, "timer") as ClassroomTimerRuntimeV1;
    const pomodoroRuntime = map(metadata.pomodoroRuntime, "pomodoro") as ClassroomPomodoroRuntimeV1;
    return timerRuntime === metadata.timerRuntime && pomodoroRuntime === metadata.pomodoroRuntime
      ? metadata
      : { ...metadata, timerRuntime, pomodoroRuntime };
  }
  return metadata;
}

/**
 * Returns the metadata in the strict V1 shape deployed releases parse: no
 * runtime carries `generationCreatedAtMs`. Running runtimes already encode
 * their start in `deadlineMs - remainingMs`; completed generations move to
 * the sidecar built by `classroomTimeWidgetGenerationSidecar`.
 */
export function classroomTimeWidgetMetadataForPersistence(
  metadata: ClassroomTimeWidgetMetadataV1,
): ClassroomTimeWidgetMetadataV1 {
  return mapGenerationRuntimes(metadata, (runtime) => (
    "generationCreatedAtMs" in runtime ? withoutClassroomRuntimeGeneration(runtime) as GenerationRuntime : runtime
  ));
}

/** Builds the sidecar for every completed generation the metadata proves, or null. */
export function classroomTimeWidgetGenerationSidecar(
  metadata: ClassroomTimeWidgetMetadataV1,
  anchorId: string,
): ClassroomTimeWidgetGenerationSidecarV1 | null {
  const sidecar: ClassroomTimeWidgetGenerationSidecarV1 = { version: 1, ownerId: metadata.ownerId, anchorId };
  let found = false;
  for (const [target, runtime] of Object.entries(generationRuntimes(metadata)) as Array<[ClassroomTimeGenerationTarget, GenerationRuntime]>) {
    if (runtime.status !== "completed" || runtime.completedAtMs === null || runtime.generationCreatedAtMs === undefined) continue;
    const generation = parseCompletedGeneration({ createdAtMs: runtime.generationCreatedAtMs, deadlineMs: runtime.completedAtMs });
    if (!generation) continue;
    sidecar[target] = generation;
    found = true;
  }
  return found ? parseClassroomTimeWidgetGenerationSidecar(sidecar) : null;
}

/**
 * Restores exact completed generations from a sidecar into parsed metadata.
 * An entry applies only when the sidecar names this owner and anchor element,
 * and the target runtime is completed at exactly the entry's deadline without
 * already carrying its own generation. Anything else is ignored (fail safe).
 */
export function mergeClassroomTimeWidgetGenerationSidecar(
  metadata: ClassroomTimeWidgetMetadataV1,
  sidecarValue: unknown,
  anchorId: string,
): ClassroomTimeWidgetMetadataV1 {
  if (sidecarValue === undefined) return metadata;
  const sidecar = parseClassroomTimeWidgetGenerationSidecar(sidecarValue);
  if (!sidecar || sidecar.ownerId !== metadata.ownerId || sidecar.anchorId !== anchorId) return metadata;
  return mapGenerationRuntimes(metadata, (runtime, target) => {
    const generation = sidecar[target];
    if (!generation
      || runtime.status !== "completed"
      || runtime.completedAtMs !== generation.deadlineMs
      || runtime.generationCreatedAtMs !== undefined) return runtime;
    return { ...runtime, generationCreatedAtMs: generation.createdAtMs };
  });
}
