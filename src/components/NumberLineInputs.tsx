import { useState } from "react";
import { fractionLabel } from "../lib/math-tools/static-tools";
import type { MathToolConfiguration } from "../lib/math-tools/types";

type NumberLine = Extract<MathToolConfiguration, { kind: "number-line" }>;

export function parseNumberLineValue(value: string): number {
  const normalized = value.trim().replaceAll("−", "-");
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(normalized)) return Number(normalized);
  const ratio = normalized.match(/^([+-]?\d+)\s*\/\s*(\d+)$/);
  if (!ratio || Number(ratio[2]) === 0) return Number.NaN;
  return Number(ratio[1]) / Number(ratio[2]);
}

function inputValue(value: number, format: NumberLine["labelFormat"]) {
  if (format === "fraction") {
    try { return fractionLabel(value); } catch { /* Keep an imported value available for correction. */ }
  }
  return String(value);
}

export function NumberLineInputs({ config, onChange }: { config: NumberLine; onChange: (next: NumberLine) => void }) {
  // Keep partially entered values like "1/" intact across validation renders.
  const [draft, setDraft] = useState(() => ({
    minimum: inputValue(config.minimum, config.labelFormat),
    maximum: inputValue(config.maximum, config.labelFormat),
    majorStep: inputValue(config.majorStep, config.labelFormat),
  }));
  return (["minimum", "maximum", "majorStep"] as const).map((key) => (
    <label key={key}>{({ minimum: "Minimum", maximum: "Maximum", majorStep: "Major step" })[key]}
      <input
        type="text" autoComplete="off" maxLength={28} value={draft[key]}
        onChange={(event) => {
          const text = event.target.value;
          const value = parseNumberLineValue(text);
          const labelFormat = text.includes("/") ? "fraction"
            : config.labelFormat === "integer" && Number.isFinite(value) && !Number.isInteger(value) ? "decimal" : config.labelFormat;
          setDraft({ ...draft, [key]: text });
          onChange({ ...config, [key]: value, labelFormat });
        }}
      />
    </label>
  ));
}
