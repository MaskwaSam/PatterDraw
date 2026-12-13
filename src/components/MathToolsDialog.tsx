import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  MATH_TOOL_CATALOGUE,
  MATH_TOOL_CATEGORIES,
  CLASSROOM_TIME_TOOL_CARDS,
  mathToolPreview,
  mathToolsForCategory,
  type MathInteractionKind,
  type MathToolDefinition,
} from "../lib/math-tools/catalogue";
import type {
  GeneratedMathToolInsertion,
  MathToolCategory,
  MathToolConfiguration,
} from "../lib/math-tools/types";
import type { ClassroomTimeWidgetKind } from "../lib/classroom-time/types";
import {
  persistExperimentalFeaturesPreference,
  readExperimentalFeaturesPreference,
  subscribeToExperimentalFeaturesPreference,
} from "../lib/experimental-features";
import { AngleIcon, CalculatorIcon, CoordinatePlaneIcon, FractionIcon, MathToolsIcon, NumberLineIcon, PlotIcon, RulerIcon } from "./Icons";
import { formatGraphExpression } from "../lib/math-tools/function-plotter";
import { NumberLineInputs } from "./NumberLineInputs";
import { FunctionPlotControls, GraphRanges } from "./FunctionPlotControls";
import { MathToolPreview, type MathPreviewArea, type MathToolCommit, type MathToolViewport } from "./MathToolPreview";
import { useEditorToolbarBounds } from "./useEditorToolbarBounds";
import { useModalDialog } from "./useModalDialog";

interface MathToolsDialogProps {
  editorHost: HTMLElement | null;
  renderMessage?: string | null;
  initialConfiguration?: MathToolConfiguration | null;
  onCancel: () => void;
  calculatorOpen: boolean;
  onToggleCalculator: () => void;
  onOpenGeoGon: () => void;
  onOpenClassroomTimeTool: (kind: ClassroomTimeWidgetKind) => void;
  getViewport?: () => MathToolViewport;
  onInsert: (tool: GeneratedMathToolInsertion, commit?: MathToolCommit) => void;
  onStartInteraction: (kind: MathInteractionKind) => void;
}

interface MathToolConfigurationFormProps {
  configuration: MathToolConfiguration;
  error: string | null;
  generated: GeneratedMathToolInsertion | null;
  title: string;
  updating: boolean;
  onBack: () => void;
  onChange: (configuration: MathToolConfiguration) => void;
  onInsert: (commit: MathToolCommit) => void;
  onCancel: () => void;
  area: MathPreviewArea | null;
  viewport: MathToolViewport;
}

const EXPERIMENTAL_TOOLS = new Set(["compass", "transformation-tool", "probability-kit"]);
const SHORTCUTS = [
  { id: "function-plotter", label: "Function plotter", icon: PlotIcon },
  { id: "cartesian-plane", label: "Coordinate plane", icon: CoordinatePlaneIcon },
  { id: "number-line", label: "Number line", icon: NumberLineIcon },
  { id: "ruler", label: "Ruler", icon: RulerIcon },
  { id: "angle-measurer", label: "Angle measurer", icon: AngleIcon },
  { id: "fraction-kit", label: "Fractions", icon: FractionIcon },
].map((item) => ({ ...item, definition: MATH_TOOL_CATALOGUE.find((candidate) => candidate.id === item.id)! }));

function numericValue(value: number): number | "" {
  return Number.isFinite(value) ? value : "";
}

function MathToolConfigurationForm({
  configuration,
  error,
  generated,
  title,
  updating,
  onBack,
  onChange,
  onInsert, onCancel, area, viewport,
}: MathToolConfigurationFormProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const fields = contentRef.current;
    const panel = fields?.closest<HTMLElement>(".math-tools-dialog");
    if (panel && fields && panel.scrollHeight > panel.clientHeight) {
      panel.scrollTop += fields.getBoundingClientRect().top - panel.getBoundingClientRect().top;
    }
    fields?.querySelector<HTMLElement>("input, select")?.focus({ preventScroll: true });
  }, [configuration.kind]);

  const commit = () => {
    if (!generated) return;
    const preview = previewRef.current;
    const rect = preview?.dataset.placement === "movable" ? preview.getBoundingClientRect() : null;
    onInsert({ update: updating, position: rect?.width ? {
      clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, width: rect.width,
    } : undefined });
  };

  return (
    <div className="math-tool-config" data-testid={`math-tool-config-${configuration.kind}`}>
      <div className="math-tool-config-fields" ref={contentRef}>
        <div className="math-tool-config-heading">
          <h3>{title}</h3>
          <button type="button" className="math-tool-back" onClick={onBack}>All tools</button>
        </div>

        {configuration.kind === "set-square" ? (
          <label>Triangle
            <select value={configuration.variant} onChange={(event) => onChange({ ...configuration, variant: event.target.value as typeof configuration.variant })}>
              <option value="45-45-90">45-45-90</option>
              <option value="30-60-90">30-60-90</option>
            </select>
          </label>
        ) : null}

        {configuration.kind === "cartesian-plane" ? (
          <>
            <GraphRanges config={configuration} onChange={onChange} />
            <div className="math-tool-form-grid">
              <label>Major step<input type="number" min="0.01" max="10" step="any" value={numericValue(configuration.majorStep)} onChange={(event) => onChange({ ...configuration, majorStep: event.target.valueAsNumber })} /></label>
              <label>Minor divisions<input type="number" min="1" max="5" step="1" value={numericValue(configuration.minorDivisions)} onChange={(event) => onChange({ ...configuration, minorDivisions: event.target.valueAsNumber })} /></label>
              <label>x-axis label<input type="text" maxLength={12} value={configuration.xLabel} onChange={(event) => onChange({ ...configuration, xLabel: event.target.value })} /></label>
              <label>y-axis label<input type="text" maxLength={12} value={configuration.yLabel} onChange={(event) => onChange({ ...configuration, yLabel: event.target.value })} /></label>
            </div>
            <div className="math-tool-checks">
              <label><input type="checkbox" checked={configuration.showGrid} onChange={(event) => onChange({ ...configuration, showGrid: event.target.checked })} /> Grid</label>
              <label><input type="checkbox" checked={configuration.showAxes} onChange={(event) => onChange({ ...configuration, showAxes: event.target.checked })} /> Axes</label>
              <label><input type="checkbox" checked={configuration.showNumbers} onChange={(event) => onChange({ ...configuration, showNumbers: event.target.checked })} /> Numbers</label>
              <label><input type="checkbox" checked={configuration.showQuadrantLabels} onChange={(event) => onChange({ ...configuration, showQuadrantLabels: event.target.checked })} /> Quadrant labels</label>
            </div>
          </>
        ) : null}

        {configuration.kind === "number-line" ? (
          <>
            <div className="math-tool-form-grid">
              <NumberLineInputs config={configuration} onChange={onChange} />
              <label>Minor divisions<input type="number" min="1" max="10" step="1" value={numericValue(configuration.minorDivisions)} onChange={(event) => onChange({ ...configuration, minorDivisions: event.target.valueAsNumber })} /></label>
              <label>Label format
                <select value={configuration.labelFormat} onChange={(event) => onChange({ ...configuration, labelFormat: event.target.value as typeof configuration.labelFormat })}>
                  <option value="integer">Integer</option><option value="decimal">Decimal</option><option value="fraction">Fraction</option>
                </select>
              </label>
              <label>Endpoint arrows
                <select value={configuration.arrowMode} onChange={(event) => onChange({ ...configuration, arrowMode: event.target.value as typeof configuration.arrowMode })}>
                  <option value="both">Both</option><option value="left">Left</option><option value="right">Right</option><option value="none">None</option>
                </select>
              </label>
              <label className="math-tool-wide-field">Optional label<input type="text" maxLength={24} value={configuration.axisLabel} onChange={(event) => onChange({ ...configuration, axisLabel: event.target.value })} /></label>
            </div>
            <p className="math-tool-form-help">For the endpoints and major step, enter a number or a fraction like 1/3.</p>
          </>
        ) : null}

        {configuration.kind === "unit-circle" ? (
          <div className="math-tool-form-grid">
            <label>Angle labels
              <select value={configuration.labelMode} onChange={(event) => onChange({ ...configuration, labelMode: event.target.value as typeof configuration.labelMode })}>
                <option value="both">Degrees and radians</option><option value="degrees">Degrees</option><option value="radians">Radians</option>
              </select>
            </label>
            <label className="math-tool-checkbox-field"><input type="checkbox" checked={configuration.showCoordinates} onChange={(event) => onChange({ ...configuration, showCoordinates: event.target.checked })} /> Show exact coordinates</label>
          </div>
        ) : null}

        {configuration.kind === "grid" ? (
          <label>Grid type
            <select value={configuration.variant} onChange={(event) => onChange({ ...configuration, variant: event.target.value as typeof configuration.variant })}>
              <option value="square">Square</option><option value="isometric">Isometric</option><option value="dot">Dot</option><option value="polar">Polar</option>
            </select>
          </label>
        ) : null}

        {configuration.kind === "function-plot" ? <FunctionPlotControls config={configuration} onChange={onChange} /> : null}

        {configuration.kind === "fraction-piece" ? (
          <div className="math-tool-form-grid">
            <label>Representation
              <select value={configuration.representation} onChange={(event) => onChange({ ...configuration, representation: event.target.value as typeof configuration.representation })}>
                <option value="bar">Fraction bars</option><option value="circle">Fraction circles</option>
              </select>
            </label>
            <label>Maximum denominator<input type="number" min="2" max="8" step="1" value={numericValue(configuration.maximumDenominator)} onChange={(event) => onChange({ ...configuration, maximumDenominator: event.target.valueAsNumber })} /></label>
          </div>
        ) : null}

        {configuration.kind === "algebra-tile" ? (
          <div className="math-tool-form-grid">
            <label>Positive units<input type="number" min="0" max="10" step="1" value={numericValue(configuration.positiveUnits)} onChange={(event) => onChange({ ...configuration, positiveUnits: event.target.valueAsNumber })} /></label>
            <label>Negative units<input type="number" min="0" max="10" step="1" value={numericValue(configuration.negativeUnits)} onChange={(event) => onChange({ ...configuration, negativeUnits: event.target.valueAsNumber })} /></label>
            <label>Positive x tiles<input type="number" min="0" max="10" step="1" value={numericValue(configuration.positiveX)} onChange={(event) => onChange({ ...configuration, positiveX: event.target.valueAsNumber })} /></label>
            <label>Negative x tiles<input type="number" min="0" max="10" step="1" value={numericValue(configuration.negativeX)} onChange={(event) => onChange({ ...configuration, negativeX: event.target.valueAsNumber })} /></label>
            <label>Positive x² tiles<input type="number" min="0" max="10" step="1" value={numericValue(configuration.positiveXSquared)} onChange={(event) => onChange({ ...configuration, positiveXSquared: event.target.valueAsNumber })} /></label>
            <label>Negative x² tiles<input type="number" min="0" max="10" step="1" value={numericValue(configuration.negativeXSquared)} onChange={(event) => onChange({ ...configuration, negativeXSquared: event.target.valueAsNumber })} /></label>
          </div>
        ) : null}

        {configuration.kind === "integer-chip" ? (
          <div className="math-tool-form-grid">
            <label>Positive chips<input type="number" min="0" max="10" step="1" value={numericValue(configuration.positiveCount)} onChange={(event) => onChange({ ...configuration, positiveCount: event.target.valueAsNumber })} /></label>
            <label>Negative chips<input type="number" min="0" max="10" step="1" value={numericValue(configuration.negativeCount)} onChange={(event) => onChange({ ...configuration, negativeCount: event.target.valueAsNumber })} /></label>
          </div>
        ) : null}

        {configuration.kind === "probability-piece" ? (
          <div className="math-tool-checks math-tool-probability-checks">
            <label><input type="checkbox" checked={configuration.includeDice} onChange={(event) => onChange({ ...configuration, includeDice: event.target.checked })} /> Six die faces</label>
            <label><input type="checkbox" checked={configuration.includeCoins} onChange={(event) => onChange({ ...configuration, includeCoins: event.target.checked })} /> Heads and tails</label>
            <label><input type="checkbox" checked={configuration.includeSpinner} onChange={(event) => onChange({ ...configuration, includeSpinner: event.target.checked })} /> Eight-sector spinner</label>
            <label><input type="checkbox" checked={configuration.includeCards} onChange={(event) => onChange({ ...configuration, includeCards: event.target.checked })} /> Cards 1–10</label>
          </div>
        ) : null}

        <MathToolPreview
          tool={generated} title={title} updating={updating}
          area={area} viewport={viewport} previewRef={previewRef}
        />
        {generated && "pieces" in generated ? <p className="math-tool-form-help">{generated.pieces.length} movable pieces</p> : null}
        {generated && !("pieces" in generated) && generated.metadata.calibration === "pdf-points"
          ? <p className="math-tool-form-help">Inserts at print scale. Resizing changes the scale.</p> : null}
      </div>
      {error ? <p className="math-tool-error" role="alert">{error}</p> : null}
      <div className="math-tool-config-actions">
        <button type="button" className="dialog-cancel" onClick={onCancel}>Cancel</button>
        <button type="button" className="primary-button" disabled={!generated} onClick={commit}>{updating ? "Update" : "Insert"}</button>
      </div>
    </div>
  );
}

function initialConfigurations(initialConfiguration?: MathToolConfiguration | null): Record<string, MathToolConfiguration> {
  const configurations = Object.fromEntries(MATH_TOOL_CATALOGUE.map((definition) => [definition.id, { ...definition.defaultConfiguration }])) as Record<string, MathToolConfiguration>;
  const definition = initialConfiguration
    ? MATH_TOOL_CATALOGUE.find((candidate) => candidate.kind === initialConfiguration.kind)
    : null;
  if (definition && initialConfiguration) {
    configurations[definition.id] = initialConfiguration.kind === "function-plot"
      ? { ...initialConfiguration, expression: formatGraphExpression(initialConfiguration.expression) }
      : { ...initialConfiguration };
  }
  return configurations;
}

export function MathToolsDialog({
  editorHost,
  renderMessage,
  getViewport,
  initialConfiguration,
  onCancel,
  calculatorOpen,
  onToggleCalculator,
  onOpenGeoGon,
  onOpenClassroomTimeTool,
  onInsert,
  onStartInteraction,
}: MathToolsDialogProps) {
  const dialogRef = useModalDialog<HTMLElement>({
    onClose: onCancel,
    restoreFocus: false,
  });
  const bounds = useEditorToolbarBounds(editorHost);
  const [experimentalFeaturesEnabled, setExperimentalFeaturesEnabled] = useState(readExperimentalFeaturesPreference);
  const autofocusGeoGon = useRef(experimentalFeaturesEnabled).current;
  const initialDefinition = initialConfiguration
    ? MATH_TOOL_CATALOGUE.find((candidate) => candidate.kind === initialConfiguration.kind) || null
    : null;
  const [category, setCategory] = useState<MathToolCategory>(initialDefinition?.category ?? "instruments");
  const [configurations, setConfigurations] = useState(() => initialConfigurations(initialConfiguration));
  const [editingId, setEditingId] = useState<string | null>(initialDefinition?.id ?? null);
  const [updating, setUpdating] = useState(!!initialDefinition);
  const categories = MATH_TOOL_CATEGORIES.filter((item) => experimentalFeaturesEnabled || item.id !== "classroom");
  const editingDefinition = editingId ? MATH_TOOL_CATALOGUE.find((definition) => definition.id === editingId) || null : null;
  const configuration = editingDefinition ? configurations[editingDefinition.id] : null;

  const generatedPreview = useMemo(() => {
    if (!editingDefinition || !configuration) return { tool: null, error: null };
    try {
      return { tool: editingDefinition.generate(configuration), error: null };
    } catch (error) {
      return { tool: null, error: error instanceof Error ? error.message : String(error) };
    }
  }, [configuration, editingDefinition]);

  useEffect(() => {
    return subscribeToExperimentalFeaturesPreference(setExperimentalFeaturesEnabled);
  }, []);

  const startNewTool = () => {
    if (updating && initialDefinition) {
      setUpdating(false);
      setConfigurations((current) => ({ ...current, [initialDefinition.id]: { ...initialDefinition.defaultConfiguration } }));
    }
  };

  const changeCategory = (next: MathToolCategory) => {
    startNewTool();
    setCategory(next);
    setEditingId(null);
    window.requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLElement>(`[data-testid="math-tool-${next}-tab"]`)?.focus());
  };

  const handleCategoryKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>, current: MathToolCategory) => {
    const index = categories.findIndex((candidate) => candidate.id === current);
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % categories.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + categories.length) % categories.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = categories.length - 1;
    else return;
    event.preventDefault();
    changeCategory(categories[nextIndex].id);
  };

  const chooseTool = (definition: MathToolDefinition) => {
    if (editingId === definition.id) return;
    startNewTool();
    setCategory(definition.category);
    if (definition.interaction) {
      onStartInteraction(definition.interaction);
      return;
    }
    if (definition.configurable) {
      setEditingId(definition.id);
      return;
    }
    onInsert(definition.generate(configurations[definition.id]));
  };

  const toggleExperimentalFeatures = (enabled: boolean) => {
    setExperimentalFeaturesEnabled(enabled);
    persistExperimentalFeaturesPreference(enabled);
    if (!enabled && category === "classroom") setCategory("instruments");
  };

  const tools = mathToolsForCategory(category).filter((tool) => experimentalFeaturesEnabled || !EXPERIMENTAL_TOOLS.has(tool.id));
  // Dock from the header down when there is room beside the drawing
  // toolbar. On tablets and phones, start below the toolbar instead.
  const panelWidth = !bounds || bounds.viewportWidth <= 460
    ? bounds?.viewportWidth ?? 360
    : Math.max(340, Math.min(388, Math.round(bounds.viewportWidth * 0.29), Math.floor(bounds.viewportWidth - bounds.toolbarRight - 4)));
  const clearOfToolbar = bounds && bounds.toolbarRight + 4 <= bounds.viewportWidth - panelWidth;
  const area = bounds ? {
    left: bounds.editorLeft + 16,
    top: bounds.top + 16,
    width: bounds.viewportWidth - panelWidth - bounds.editorLeft - 32,
    height: bounds.bottom - bounds.top - 32,
  } : null;
  const previewArea = area && area.width >= 300 && area.height >= 220 ? area : null;

  const insertDraft = (commit: MathToolCommit) => {
    const tool = generatedPreview.tool;
    if (!tool) return;
    // An inline preview lives inside the panel. Fit new graphs to the usable
    // board that will be revealed when it closes, independent of scroll or zoom.
    if (!previewArea && bounds && !commit.update && !commit.position && !("pieces" in tool)
      && !tool.scenePosition && tool.metadata.calibration === "logical-units") {
      const width = Math.min(
        bounds.editorRight - bounds.editorLeft - 32,
        (bounds.bottom - bounds.top - 32) * tool.asset.width / tool.asset.height,
      );
      if (width > 0) {
        onInsert(tool, { ...commit, position: {
          clientX: (bounds.editorLeft + bounds.editorRight) / 2,
          clientY: (bounds.top + bounds.bottom) / 2,
          width,
        } });
        return;
      }
    }
    onInsert(tool, commit);
  };

  return (
    <div
      className="modal-backdrop math-tools-backdrop"
      role="presentation"
      onMouseDown={onCancel}
      style={bounds ? {
        "--math-panel-width": `${panelWidth}px`,
        "--math-tools-top": `${bounds.top - (clearOfToolbar ? bounds.topInset : 0)}px`,
        "--math-tools-bottom": `${bounds.viewportHeight - bounds.bottom - (clearOfToolbar ? bounds.bottomInset : 0)}px`,
      } as CSSProperties : undefined}
    >
      <section
        ref={dialogRef}
        className="math-tools-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="math-tools-title"
        aria-describedby="math-tools-help"
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="math-panel-heading">
          <h2 id="math-tools-title"><MathToolsIcon />Math tools</h2>
          <button className="dialog-close" type="button" onClick={onCancel} aria-label="Close math tools">×</button>
        </div>
        <p id="math-tools-help" className="visually-hidden">Choose a tool for this board or PDF. Preview changes before inserting or updating.</p>
        {!renderMessage && (
          <div className="math-quick-tools" role="group" aria-label="Math shortcuts">
            {SHORTCUTS.map(({ id, definition, label, icon: Icon }) => (
              <button type="button" key={id} data-testid={`math-quick-${id}`} aria-label={label} title={label}
                aria-pressed={editingId === id} onClick={() => chooseTool(definition)}><Icon /></button>
            ))}
            <button type="button" data-testid="math-tool-calculator" aria-label="TI-36X Pro calculator"
              title={calculatorOpen ? "Hide calculator" : "TI-36X Pro calculator"} aria-pressed={calculatorOpen} onClick={onToggleCalculator}>
              <CalculatorIcon />
            </button>
          </div>
        )}

        {renderMessage ? (
          <div className="math-tool-rendering">
            <span role="status">{renderMessage}</span>
            <button type="button" className="dialog-cancel" autoFocus onClick={onCancel}>Cancel</button>
          </div>
        ) : editingDefinition && configuration ? (
          <MathToolConfigurationForm
            key={editingDefinition.id}
            configuration={configuration}
            viewport={getViewport?.() ?? { zoom: 1 }}
            area={previewArea}
            onCancel={onCancel}
            error={generatedPreview.error}
            generated={generatedPreview.tool}
            title={editingDefinition.title}
            updating={updating}
            onBack={() => changeCategory(category)}
            onChange={(next) => setConfigurations((current) => ({ ...current, [editingDefinition.id]: next }))}
            onInsert={insertDraft}
          />
        ) : (
          <>
            <div className="math-tool-categories" role="tablist" aria-label="Math tool categories">
              {categories.map((candidate) => (
                <button
                  key={candidate.id}
                  type="button"
                  role="tab"
                  aria-selected={category === candidate.id}
                  data-testid={`math-tool-${candidate.id}-tab`}
                  onClick={() => changeCategory(candidate.id)}
                  onKeyDown={(event) => handleCategoryKeyDown(event, candidate.id)}
                >{candidate.label}</button>
              ))}
            </div>
            <div className="math-tool-catalogue">
              <div className="math-tools-grid" role="region" aria-label={`${categories.find((candidate) => candidate.id === category)?.label} tools`}>
                {experimentalFeaturesEnabled && category === "instruments" ? (
                  <button
                    className="math-tool-card geogon-math-tool-card"
                    type="button"
                    data-testid="math-tool-geogon"
                    autoFocus={autofocusGeoGon}
                    onClick={onOpenGeoGon}
                  >
                    <span className="math-tool-card-heading">
                      <strong>3D GeoGon</strong>
                      <span>Local 3D</span>
                    </span>
                    <span className="geogon-math-tool-preview" aria-hidden="true">
                      <svg viewBox="0 0 180 100" role="img">
                        <path d="M48 77 30 35 86 18l49 25 14 42-58 4Z" />
                        <path d="m30 35 61 54m-5-71 5 71m44-46-44 46M48 77l87-34" />
                        <circle cx="30" cy="35" r="4" />
                        <circle cx="86" cy="18" r="4" />
                        <circle cx="135" cy="43" r="4" />
                        <circle cx="149" cy="85" r="4" />
                        <circle cx="91" cy="89" r="4" />
                        <circle cx="48" cy="77" r="4" />
                      </svg>
                    </span>
                    <span>Build a 3D geometry view and insert it as a local vector image.</span>
                  </button>
                ) : null}
                {experimentalFeaturesEnabled && category === "classroom" ? CLASSROOM_TIME_TOOL_CARDS.map((definition) => (
                  <button
                    key={definition.id}
                    className="math-tool-card classroom-time-tool-card"
                    type="button"
                    data-testid={`math-tool-${definition.id}`}
                    onClick={() => onOpenClassroomTimeTool(definition.kind)}
                  >
                    <span className="math-tool-card-heading"><strong>{definition.title}</strong><span>Live widget</span></span>
                    <span className={`classroom-time-tool-preview is-${definition.preview}`} aria-hidden="true">
                      {definition.preview === "clock" ? <><strong>10:42</strong><small>MONDAY · MAY 12</small></> : null}
                      {definition.preview === "timer" ? <><strong>05:00</strong><i><b /></i><small>CLASS TIMER</small></> : null}
                      {definition.preview === "pomodoro" ? <><strong>25:00</strong><i><b /></i><small>FOCUS · 1 OF 4</small></> : null}
                      {definition.preview === "calendar" ? <><small>MAY 2026</small><span>{Array.from({ length: 14 }, (_, day) => <b key={day}>{day + 1}</b>)}</span></> : null}
                      {definition.preview === "dashboard" ? <><span><b>10:42</b><b>05:00</b></span><small>CLASSROOM DASHBOARD</small></> : null}
                    </span>
                    <span>{definition.description}</span>
                  </button>
                )) : tools.length ? tools.map((definition, index) => {
                  const preview = mathToolPreview(definition);
                  return (
                    <button
                      key={definition.id}
                      className="math-tool-card"
                      type="button"
                      data-testid={`math-tool-${definition.id}`}
                      autoFocus={category === "instruments" && index === 0 && !experimentalFeaturesEnabled}
                      onClick={() => chooseTool(definition)}
                    >
                      <span className="math-tool-card-heading"><strong>{definition.title}</strong>{definition.configurable ? <span>Edit</span> : null}</span>
                      <img src={preview.dataUrl} alt="" />
                      <span>{definition.description}</span>
                    </button>
                  );
                }) : null}
              </div>
              <label className="math-tools-experimental-toggle">
                <span>
                  <strong>Experimental features</strong>
                  <small>3D, compass, transformations, probability and classroom widgets.</small>
                </span>
                <input
                  type="checkbox"
                  role="switch"
                  aria-label="Experimental features"
                  checked={experimentalFeaturesEnabled}
                  onChange={(event) => toggleExperimentalFeatures(event.target.checked)}
                />
              </label>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
