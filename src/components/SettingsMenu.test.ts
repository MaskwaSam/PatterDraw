import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_FEATURE_PREFERENCES } from "../lib/feature-preferences";
import { DEFAULT_PDF_PREFERENCES } from "../lib/pdf/pdf-preferences";
import { SettingsMenu } from "./SettingsMenu";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const roots: Root[] = [];

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
});

afterEach(() => {
  act(() => {
    while (roots.length) roots.pop()?.unmount();
  });
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("SettingsMenu", () => {
  it("puts class shortcuts first, shows the active block and dismisses on one click", () => {
    const onOpenClassBlock = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(createElement(SettingsMenu, {
      preferences: { ...DEFAULT_FEATURE_PREFERENCES },
      themePreference: "light",
      onPreferenceChange: vi.fn(),
      onThemePreferenceChange: vi.fn(),
      onOpenShortcutHelp: vi.fn(),
      onOpenRecentProjects: vi.fn(),
      onOpenClassBlock,
      activeClassBlock: "B2",
      onRestoreDefaults: vi.fn(),
    })));
    const trigger = container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]')!;
    act(() => trigger.click());
    const buttons = () => [...container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')];
    expect(buttons().slice(0, 4).map((button) => button.textContent)).toEqual(["B1", "B2", "B3", "B4"]);
    expect(buttons().filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.textContent)).toEqual(["B2"]);
    expect(buttons()[4].textContent).toContain("Recent Projects");
    act(() => buttons()[1].click());
    expect(onOpenClassBlock).not.toHaveBeenCalled();
    expect(buttons()).toHaveLength(0);
    act(() => trigger.click());
    act(() => buttons()[3].click());
    expect(onOpenClassBlock).toHaveBeenCalledExactlyOnceWith("B4");
    expect(buttons()).toHaveLength(0);
  });

  it("exposes the visual fallback as an offer with per-export confirmation", () => {
    const onPdfPreferenceChange = vi.fn();
    const onOpenShortcutHelp = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(createElement(SettingsMenu, {
      preferences: { ...DEFAULT_FEATURE_PREFERENCES },
      pdfPreferences: { ...DEFAULT_PDF_PREFERENCES },
      themePreference: "light",
      onPreferenceChange: vi.fn(),
      onPdfPreferenceChange,
      onThemePreferenceChange: vi.fn(),
      onOpenShortcutHelp,
      onRestorePdfDefaults: vi.fn(),
      onRestoreDefaults: vi.fn(),
    })));

    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]');
    act(() => settings?.click());
    const fallback = [...container.querySelectorAll<HTMLInputElement>('input[role="switch"]')]
      .find((input) => input.getAttribute("aria-label") === "Offer visual PDF fallback");
    expect(fallback?.checked).toBe(true);
    expect(container.textContent).toContain(
      "When vector export is unavailable, offer a visual PDF; confirmation is required every time",
    );
    const fallbackDescriptionId = fallback?.getAttribute("aria-describedby");
    expect(fallbackDescriptionId).toBeTruthy();
    expect(document.getElementById(fallbackDescriptionId || "")?.textContent).toBe(
      "When vector export is unavailable, offer a visual PDF; confirmation is required every time",
    );

    act(() => fallback?.click());
    expect(onPdfPreferenceChange).toHaveBeenCalledWith("offerVisualPdfFallback", false);

    const pdfGroup = container.querySelector('[aria-labelledby="pdf-settings-label"]');
    expect([...(pdfGroup?.querySelectorAll<HTMLInputElement>('input[role="switch"]') ?? [])]
      .map((input) => input.getAttribute("aria-label"))).toEqual([
        "Dark PDF preview",
        "Sharper active PDF page",
        "Offer visual PDF fallback",
      ]);

    const shortcutHelp = [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((button) => button.textContent?.includes("Keyboard shortcuts"));
    expect(shortcutHelp?.textContent).toContain("?");
    act(() => shortcutHelp?.click());
    expect(onOpenShortcutHelp).toHaveBeenCalledOnce();
    expect(onOpenShortcutHelp).toHaveBeenCalledWith(settings);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });

  it("keeps every protected copy reachable from Settings", () => {
    const onOpenRecoveryHistory = vi.fn();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    roots.push(root);
    act(() => root.render(createElement(SettingsMenu, {
      preferences: { ...DEFAULT_FEATURE_PREFERENCES },
      pdfPreferences: { ...DEFAULT_PDF_PREFERENCES },
      themePreference: "light",
      onPreferenceChange: vi.fn(),
      onPdfPreferenceChange: vi.fn(),
      onThemePreferenceChange: vi.fn(),
      onOpenShortcutHelp: vi.fn(),
      onOpenRecoveryHistory,
      recoveryHistoryCount: 4,
      onRestorePdfDefaults: vi.fn(),
      onRestoreDefaults: vi.fn(),
    })));

    const settings = container.querySelector<HTMLButtonElement>('button[aria-label="Settings"]');
    act(() => settings?.click());
    const recovery = [...container.querySelectorAll<HTMLButtonElement>("button")]
      .find((candidate) => candidate.textContent?.includes("Recovery history"));
    expect(recovery?.textContent).toContain("4");
    expect(recovery?.querySelector(".settings-help-count")?.getAttribute("aria-label"))
      .toBe("4 protected copies");

    act(() => recovery?.click());
    expect(onOpenRecoveryHistory).toHaveBeenCalledOnce();
    expect(onOpenRecoveryHistory).toHaveBeenCalledWith(settings);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
