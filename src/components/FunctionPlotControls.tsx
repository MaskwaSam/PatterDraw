import type { MathToolConfiguration } from "../lib/math-tools/types";

type Plot = Extract<MathToolConfiguration, { kind: "function-plot" }>;
type Plane = Extract<MathToolConfiguration, { kind: "cartesian-plane" }>;

const EXAMPLES = [
  { title: "Line", expression: "2x + 1", xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
  { title: "Parabola", expression: "−x² + 4", xMin: -4, xMax: 4, yMin: -2, yMax: 6 },
  { title: "Sine", expression: "sin(x)", xMin: -7, xMax: 7, yMin: -2, yMax: 2 },
  { title: "Reciprocal", expression: "1/x", xMin: -5, xMax: 5, yMin: -5, yMax: 5 },
];

export function GraphRanges({ config, onChange }: { config: Plot | Plane; onChange: (next: Plot | Plane) => void }) {
  return (
    <div className="math-graph-ranges">
      {(["x", "y"] as const).map((axis) => {
        const min = axis === "x" ? "xMin" : "yMin";
        const max = axis === "x" ? "xMax" : "yMax";
        return (
          <div key={axis} className="math-graph-range" role="group" aria-label={`${axis} range`}>
            <span>{axis} range</span>
            <div>
              <input type="number" step="any" aria-label={`${axis} minimum`} value={Number.isFinite(config[min]) ? config[min] : ""}
                onChange={(event) => onChange({ ...config, [min]: event.target.valueAsNumber })} />
              <span>to</span>
              <input type="number" step="any" aria-label={`${axis} maximum`} value={Number.isFinite(config[max]) ? config[max] : ""}
                onChange={(event) => onChange({ ...config, [max]: event.target.valueAsNumber })} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function FunctionPlotControls({ config, onChange }: { config: Plot; onChange: (next: Plot | Plane) => void }) {
  return (
    <>
      <label className="math-plot-expression">
        <span aria-hidden="true">y =</span>
        <input aria-label="Function y =" type="text" maxLength={160} autoComplete="off" autoCapitalize="off" spellCheck={false}
          value={config.expression} onChange={(event) => onChange({ ...config, expression: event.target.value })} placeholder="x² − 4" />
      </label>
      <GraphRanges config={config} onChange={onChange} />
      <div className="math-tool-checks math-plot-checks">
        <label><input type="checkbox" checked={config.showGrid} onChange={(event) => onChange({ ...config, showGrid: event.target.checked })} /> Grid</label>
        <label><input type="checkbox" checked={config.showAxes} onChange={(event) => onChange({ ...config, showAxes: event.target.checked })} /> Axes</label>
        <label><input type="checkbox" checked={config.showNumbers} onChange={(event) => onChange({ ...config, showNumbers: event.target.checked })} /> Numbers</label>
      </div>
      <details className="math-plot-examples">
        <summary>Examples and notation</summary>
        <div>
          {EXAMPLES.map(({ title, ...example }) => (
            <button key={title} type="button" onClick={() => onChange({ ...config, ...example })}>
              <strong>{title}</strong><span>{example.expression}</span>
            </button>
          ))}
        </div>
        <p>Use x, π or pi, e, + − × ÷, powers like x^2, and parentheses. Write 2x or 2*x.</p>
        <p>For cube roots use cbrt(x) or x^(1/3). Try abs(x), sqrt(x), ln(x), log(x) for base 10, or exp(x). sin, cos and tan use radians.</p>
      </details>
    </>
  );
}
