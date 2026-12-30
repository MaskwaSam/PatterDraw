import { useEffect, useId, useRef, useState } from "react";
import { CLASS_BLOCKS, type ClassBlock } from "../lib/class-blocks";
import {
  persistExperimentalFeaturesPreference,
  readExperimentalFeaturesPreference,
  subscribeToExperimentalFeaturesPreference,
} from "../lib/experimental-features";
import type {
  FeaturePreferenceKey,
  FeaturePreferences,
} from "../lib/feature-preferences";
import type { ThemePreference } from "../lib/theme-preference";
import {
  persistPdfPreference,
  readPdfPreferences,
  restoreDefaultPdfPreferences,
  subscribeToPdfPreferences,
} from "../lib/pdf/pdf-preferences";
import type {
  PdfPreferenceKey,
  PdfPreferences,
} from "../lib/pdf/pdf-preferences";
import { SettingsIcon } from "./Icons";
import { ChromeExtensionSettings } from "./ChromeExtensionSettings";
import { useModalDialog } from "./useModalDialog";

export interface SettingsMenuProps {
  preferences: FeaturePreferences;
  pdfPreferences?: PdfPreferences;
  themePreference: ThemePreference;
  boardBackground?: string;
  onBoardBackgroundChange?: (colour: string) => void;
  onPreferenceChange: (key: FeaturePreferenceKey, enabled: boolean) => void;
  onPdfPreferenceChange?: (key: PdfPreferenceKey, enabled: boolean) => void;
  onThemePreferenceChange: (preference: ThemePreference) => void;
  onOpenShortcutHelp: (returnFocusTarget?: HTMLElement | null) => void;
  onOpenRecentProjects?: (returnFocusTarget?: HTMLElement | null) => void;
  activeClassBlock?: ClassBlock;
  onOpenClassBlock?: (block: ClassBlock) => void;
  onOpenRecoveryHistory?: (returnFocusTarget?: HTMLElement | null) => void;
  recoveryHistoryCount?: number;
  onRestorePdfDefaults?: () => void;
  onRestoreDefaults: () => void;
}

interface SettingsToggleProps {
  checked: boolean;
  description: string;
  disabled?: boolean;
  label: string;
  onChange: (enabled: boolean) => void;
}

const WORKSPACE_TOGGLES: ReadonlyArray<{
  key: FeaturePreferenceKey;
  label: string;
  description: string;
}> = [
  { key: "slides", label: "Slides", description: "Frame-based presentations" },
  { key: "pdf", label: "PDF", description: "Page rail and annotation workspace" },
];

const TOOL_TOGGLES: ReadonlyArray<{
  key: FeaturePreferenceKey;
  label: string;
  description: string;
}> = [
  { key: "insert", label: "Insert tools", description: "Equations and Mermaid diagrams" },
  { key: "mathTools", label: "Math tools", description: "Classroom instruments and manipulatives" },
  { key: "library", label: "Library", description: "Personal shapes and screenshots" },
  { key: "sizePosition", label: "Size & Position", description: "Exact coordinates, dimensions, and rotation" },
  { key: "projectFind", label: "Project Find", description: "Search Board, PDF pages, and Slides" },
];

const DRAWING_TOGGLES: ReadonlyArray<{
  key: FeaturePreferenceKey;
  label: string;
  description: string;
}> = [
  { key: "penOnly", label: "Pen-only mode", description: "Ignore touch while drawing with a stylus" },
  { key: "showGrid", label: "Show grid", description: "Show and snap drawing to the canvas grid" },
  { key: "snapToObjects", label: "Snap to objects", description: "Align shapes to nearby objects" },
];

// Excalidraw 0.18.1's default canvas swatches. The classroom wrapper owns
// the picker so it can stay scoped to Board and Slides.
const BOARD_BACKGROUNDS = [
  ["#ffffff", "White"],
  ["#f8f9fa", "Grey"],
  ["#f5faff", "Blue"],
  ["#fffce8", "Yellow"],
  ["#fdf8f6", "Rose"],
] as const;

const PDF_TOGGLES: ReadonlyArray<{
  key: PdfPreferenceKey;
  label: string;
  description: string;
}> = [
  {
    key: "darkPdfPreview",
    label: "Dark PDF preview",
    description: "Dim PDF page backgrounds while using the dark theme",
  },
  {
    key: "sharperActivePdfPage",
    label: "Sharper active PDF page",
    description: "Refine only the open page using device-adaptive source quality",
  },
  {
    key: "offerVisualPdfFallback",
    label: "Offer visual PDF fallback",
    description: "When vector export is unavailable, offer a visual PDF; confirmation is required every time",
  },
];

function SettingsToggle({
  checked,
  description,
  disabled = false,
  label,
  onChange,
}: SettingsToggleProps) {
  const descriptionId = useId();
  return (
    <label className={`settings-toggle ${disabled ? "is-disabled" : ""}`}>
      <span>
        <strong>{label}</strong>
        <small id={descriptionId}>{description}</small>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        aria-describedby={descriptionId}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

export function SettingsMenu({
  preferences,
  pdfPreferences,
  themePreference,
  onPreferenceChange,
  onPdfPreferenceChange,
  onThemePreferenceChange,
  boardBackground,
  onBoardBackgroundChange,
  onOpenShortcutHelp,
  onOpenRecentProjects,
  activeClassBlock,
  onOpenClassBlock,
  onOpenRecoveryHistory,
  recoveryHistoryCount = 0,
  onRestorePdfDefaults,
  onRestoreDefaults,
}: SettingsMenuProps) {
  const [open, setOpen] = useState(false);
  const [localPdfPreferences, setLocalPdfPreferences] = useState(readPdfPreferences);
  const [experimentalFeaturesEnabled, setExperimentalFeaturesEnabled] = useState(
    readExperimentalFeaturesPreference,
  );
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreSettingsFocusRef = useRef(true);
  const dialogRef = useModalDialog<HTMLElement>({
    onClose: () => setOpen(false),
    open,
    restoreFocus: () => restoreSettingsFocusRef.current,
    returnFocusRef: triggerRef,
  });
  const pdfPreferencesAreControlled = pdfPreferences !== undefined
    && onPdfPreferenceChange !== undefined
    && onRestorePdfDefaults !== undefined;
  const displayedPdfPreferences = pdfPreferencesAreControlled
    ? pdfPreferences
    : localPdfPreferences;

  useEffect(() => subscribeToExperimentalFeaturesPreference(setExperimentalFeaturesEnabled), []);

  useEffect(() => {
    if (pdfPreferencesAreControlled) return undefined;
    return subscribeToPdfPreferences(setLocalPdfPreferences);
  }, [pdfPreferencesAreControlled]);

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [open]);

  const setExperimentalFeatures = (enabled: boolean) => {
    setExperimentalFeaturesEnabled(enabled);
    persistExperimentalFeaturesPreference(enabled);
  };

  const setPdfPreference = (key: PdfPreferenceKey, enabled: boolean) => {
    if (pdfPreferencesAreControlled) {
      onPdfPreferenceChange(key, enabled);
      return;
    }
    setLocalPdfPreferences((current) => (
      persistPdfPreference(current, key, enabled).preferences
    ));
  };

  const restorePdfDefaults = () => {
    if (pdfPreferencesAreControlled) {
      onRestorePdfDefaults();
      return;
    }
    setLocalPdfPreferences((current) => (
      restoreDefaultPdfPreferences(current).preferences
    ));
  };

  const restoreDefaults = () => {
    onRestoreDefaults();
    restorePdfDefaults();
    setExperimentalFeatures(false);
  };

  const setObsCaptureArea = (enabled: boolean) => {
    onPreferenceChange("obsCaptureArea", enabled);
  };

  return (
    <div ref={menuRef} className={`settings-menu ${open ? "is-open" : ""}`}>
      <button
        ref={triggerRef}
        className="settings-trigger"
        type="button"
        aria-label="Settings"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="settings-popover"
        title="Settings"
        onClick={() => {
          restoreSettingsFocusRef.current = true;
          setOpen((current) => !current);
        }}
      >
        <SettingsIcon />
      </button>
      {open ? (
        <section
          ref={dialogRef}
          id="settings-popover"
          className="settings-popover"
          role="dialog"
          aria-modal="true"
          aria-labelledby="settings-title"
          tabIndex={-1}
        >
          <div className="settings-heading">
            <div>
              <h2 id="settings-title">Settings</h2>
              <p>Choose what appears in your workspace.</p>
            </div>
            <span>On this device</span>
          </div>

          {onOpenClassBlock ? (
            <div className="settings-group settings-class-blocks" role="group" aria-labelledby="class-blocks-label">
              <h3 id="class-blocks-label">Class blocks</h3>
              <div className="class-block-buttons">
                {CLASS_BLOCKS.map((block) => (
                  <button
                    key={block}
                    type="button"
                    aria-pressed={activeClassBlock === block}
                    title={`Open ${block} board and PDF`}
                    onClick={() => {
                      setOpen(false);
                      if (block !== activeClassBlock) onOpenClassBlock(block);
                    }}
                  >
                    {block}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {onOpenRecentProjects ? (
            <div className="settings-group" role="group" aria-labelledby="projects-settings-label">
              <h3 id="projects-settings-label">Projects</h3>
              <button
                className="settings-help-link"
                type="button"
                onClick={() => {
                  restoreSettingsFocusRef.current = false;
                  setOpen(false);
                  onOpenRecentProjects(triggerRef.current);
                }}
              >
                <span>
                  <strong>Recent Projects</strong>
                  <small>Switch projects or open and save project files</small>
                </span>
              </button>
            </div>
          ) : null}

          <ChromeExtensionSettings />

          <div className="settings-group" role="group" aria-labelledby="workspace-settings-label">
            <h3 id="workspace-settings-label">Workspaces</h3>
            {WORKSPACE_TOGGLES.map((toggle) => (
              <SettingsToggle
                key={toggle.key}
                checked={preferences[toggle.key]}
                description={toggle.description}
                label={toggle.label}
                onChange={(enabled) => onPreferenceChange(toggle.key, enabled)}
              />
            ))}
          </div>

          <div className="settings-group" role="group" aria-labelledby="pdf-settings-label">
            <h3 id="pdf-settings-label">PDF</h3>
            {PDF_TOGGLES.map((toggle) => (
              <SettingsToggle
                key={toggle.key}
                checked={displayedPdfPreferences[toggle.key]}
                description={toggle.description}
                label={toggle.label}
                onChange={(enabled) => setPdfPreference(toggle.key, enabled)}
              />
            ))}
            <div className="settings-group-actions">
              <button type="button" onClick={restorePdfDefaults}>Restore PDF defaults</button>
            </div>
          </div>

          <div className="settings-group" role="group" aria-labelledby="tool-settings-label">
            <h3 id="tool-settings-label">Tools</h3>
            {TOOL_TOGGLES.map((toggle) => (
              <SettingsToggle
                key={toggle.key}
                checked={preferences[toggle.key]}
                description={toggle.description}
                label={toggle.label}
                onChange={(enabled) => onPreferenceChange(toggle.key, enabled)}
              />
            ))}
          </div>

          <div className="settings-group" role="group" aria-labelledby="drawing-settings-label">
            <h3 id="drawing-settings-label">Drawing</h3>
            {boardBackground && onBoardBackgroundChange && (
              <label className="settings-select">
                <span>
                  <strong>Board background</strong>
                  <small>Saved with this board and its slides</small>
                </span>
                <select
                  aria-label="Board background"
                  defaultValue={boardBackground}
                  onChange={(event) => onBoardBackgroundChange(event.target.value)}
                >
                  {!BOARD_BACKGROUNDS.some(([colour]) => colour === boardBackground) && (
                    <option value={boardBackground} disabled>Custom</option>
                  )}
                  {BOARD_BACKGROUNDS.map(([colour, label]) => (
                    <option key={colour} value={colour}>{label}</option>
                  ))}
                </select>
              </label>
            )}
            {DRAWING_TOGGLES.map((toggle) => (
              <SettingsToggle
                key={toggle.key}
                checked={preferences[toggle.key]}
                description={toggle.description}
                label={toggle.label}
                onChange={(enabled) => onPreferenceChange(toggle.key, enabled)}
              />
            ))}
          </div>

          <div className="settings-group" role="group" aria-labelledby="display-settings-label">
            <h3 id="display-settings-label">Display</h3>
            <SettingsToggle
              checked={preferences.bottomInterface}
              description="Put project, workspace, and canvas controls along the bottom edge"
              label="Bottom interface"
              onChange={(enabled) => onPreferenceChange("bottomInterface", enabled)}
            />
            <SettingsToggle
              checked={preferences.footer}
              description="Page, zoom, history, and fullscreen controls"
              label="Status bar"
              onChange={(enabled) => onPreferenceChange("footer", enabled)}
            />
            <SettingsToggle
              checked={preferences.iconOnlyControls}
              description="Hide written labels where a control already has an icon"
              label="Icon-only controls"
              onChange={(enabled) => onPreferenceChange("iconOnlyControls", enabled)}
            />
            <label className="settings-select">
              <span>
                <strong>Theme</strong>
                <small>Light, dark, or match this device</small>
              </span>
              <select
                aria-label="Theme"
                value={themePreference}
                onChange={(event) => onThemePreferenceChange(event.target.value as ThemePreference)}
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </label>
          </div>

          <div className="settings-group" role="group" aria-labelledby="recording-settings-label">
            <h3 id="recording-settings-label">Recording</h3>
            <SettingsToggle
              checked={preferences.obsCaptureArea}
              description="Show a clean crop guide; Board and Slides use 16:9, while PDF uses the full canvas"
              label="OBS capture area"
              onChange={setObsCaptureArea}
            />
            <SettingsToggle
              checked={preferences.obsRecordVisibleCanvas}
              description="Fill the guide with all visible Board or Slides canvas instead of a 16:9 crop"
              disabled={!preferences.obsCaptureArea}
              label="Record all visible canvas"
              onChange={(enabled) => onPreferenceChange("obsRecordVisibleCanvas", enabled)}
            />
            <SettingsToggle
              checked={preferences.obsShowCursor}
              description="Include the pointer while it is over the capture area"
              disabled={!preferences.obsCaptureArea}
              label="Show cursor in OBS"
              onChange={(enabled) => onPreferenceChange("obsShowCursor", enabled)}
            />
            <p className="settings-recording-note">
              Crop the OBS source to the inside edge of the light gray guide. PDF always uses the full canvas. Fullscreen maximizes the clean capture.
            </p>
          </div>

          <div className="settings-group" role="group" aria-labelledby="advanced-settings-label">
            <h3 id="advanced-settings-label">Advanced</h3>
            <SettingsToggle
              checked={experimentalFeaturesEnabled}
              description="Developing math and selection tools"
              label="Experimental math tools"
              onChange={setExperimentalFeatures}
            />
          </div>

          <div className="settings-group" role="group" aria-labelledby="help-settings-label">
            <h3 id="help-settings-label">Help</h3>
            {onOpenRecoveryHistory ? (
              <button
                className="settings-help-link"
                type="button"
                onClick={() => {
                  restoreSettingsFocusRef.current = false;
                  setOpen(false);
                  onOpenRecoveryHistory(triggerRef.current);
                }}
              >
                <span>
                  <strong>Recovery history</strong>
                  <small>Review or remove protected local classroom copies</small>
                </span>
                <span className="settings-help-count" aria-label={`${recoveryHistoryCount} protected copies`}>
                  {recoveryHistoryCount}
                </span>
              </button>
            ) : null}
            <button
              className="settings-help-link"
              type="button"
              onClick={() => {
                restoreSettingsFocusRef.current = false;
                setOpen(false);
                onOpenShortcutHelp(triggerRef.current);
              }}
            >
              <span>
                <strong>Keyboard shortcuts</strong>
                <small>Search every PatterDraw and drawing shortcut</small>
              </span>
              <kbd>?</kbd>
            </button>
          </div>

          <div className="settings-footer">
            <span>Preferences stay on this device.</span>
            <button type="button" onClick={restoreDefaults}>Restore defaults</button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
