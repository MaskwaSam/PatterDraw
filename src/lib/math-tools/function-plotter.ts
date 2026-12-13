import { escapeMathSvgText, mathSvgToDataUrl } from "./svg";
import type { FunctionPlotMathToolMetadata, MathToolAsset } from "./types";

type Fraction = { numerator: bigint; denominator: bigint };
type Linear = { slope: Fraction; intercept: Fraction };
type Evaluator = ((x: number) => number) & {
  exact?: Fraction;
  // Track a proven endpoint through powers, absolute values and continuous
  // affine operations. Never infer continuity from sampled points alone.
  linear?: Linear;
  endpoints?: readonly number[];
  // A product can inherit roots from either factor when both are known
  // to be continuous on their real domains. A variable divisor is excluded.
  continuousOnDomain?: boolean;
  // Unlike a continuous endpoint, a denominator zero must split the path.
  breaks?: readonly number[];
};
type Token = { type: "identifier" | "number" | "operator" | "paren"; value: string };

const MAX_EXPRESSION_LENGTH = 160;
const MAX_TOKENS = 200;
const FUNCTIONS: Record<string, (value: number) => number> = {
  abs: Math.abs,
  cbrt: Math.cbrt,
  cos: Math.cos,
  exp: Math.exp,
  ln: Math.log,
  log: Math.log10,
  sin: Math.sin,
  sqrt: Math.sqrt,
  tan: Math.tan,
};

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (/\s/.test(character)) { index += 1; continue; }
    if (/[+\-*/^]/.test(character)) { tokens.push({ type: "operator", value: character }); index += 1; continue; }
    if (character === "(" || character === ")") { tokens.push({ type: "paren", value: character }); index += 1; continue; }
    if (character === "π") { tokens.push({ type: "identifier", value: "pi" }); index += 1; continue; }
    if (character === "²" || character === "³") {
      if (/[²³\d.]/.test(source[index + 1] ?? "")) throw new Error("Use ^ for a multi-digit superscript.");
      tokens.push({ type: "operator", value: "^" }, { type: "number", value: character === "²" ? "2" : "3" });
      index += 1;
      continue;
    }
    const number = source.slice(index).match(/^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?/i)?.[0];
    if (number) { tokens.push({ type: "number", value: number }); index += number.length; continue; }
    const identifier = source.slice(index).match(/^[a-z]+/i)?.[0];
    if (identifier) { tokens.push({ type: "identifier", value: identifier.toLowerCase() }); index += identifier.length; continue; }
    throw new Error(`Unsupported character "${character}" in function.`);
  }
  if (!tokens.length) throw new Error("Enter a function of x.");
  // Insert multiplication only at unambiguous token boundaries. Keep sin(x)
  // as a call and never turn adjacent numbers (including a second dot) into a product.
  const explicit: Token[] = [];
  for (const token of tokens) {
    const previous = explicit[explicit.length - 1];
    if (previous && (previous.type === "number" || [")", "x", "pi", "e"].includes(previous.value))
      && (token.type === "identifier" || token.value === "(")) {
      explicit.push({ type: "operator", value: "*" });
    }
    explicit.push(token);
  }
  if (explicit.length > MAX_TOKENS) throw new Error("That function is too complex.");
  return explicit;
}

// Track exact constants only while parsing. A rounded double cannot tell
// 1/3 (a real root of a negative base) from the decimal 0.3333333333333333.
// Limit each component to a finite Number conversion, including after arithmetic.
const MAX_FRACTION_PART = 10n ** 308n;

function reduce(n: bigint, d: bigint): Fraction | undefined {
  if (d === 0n) return undefined;
  if (d < 0n) { n = -n; d = -d; }
  let a = n < 0n ? -n : n;
  let b = d;
  while (b) [a, b] = [b, a % b];
  n /= a;
  d /= a;
  if (n > MAX_FRACTION_PART || n < -MAX_FRACTION_PART || d > MAX_FRACTION_PART) return undefined;
  return { numerator: n, denominator: d };
}

function literalFraction(token: string): Fraction | undefined {
  const [mantissa, exponent = "0"] = token.split(/e/i);
  const [whole, decimals = ""] = mantissa.split(".");
  const scale = decimals.length - Number(exponent);
  // Check the shift before doing any BigInt exponentiation on user input.
  if (Math.abs(scale) > 308) return undefined;
  const digits = BigInt(whole + decimals);
  return scale >= 0 ? reduce(digits, 10n ** BigInt(scale)) : reduce(digits * 10n ** BigInt(-scale), 1n);
}

function perfectRoot(value: bigint, degree: bigint): bigint | undefined {
  if (value < 0n && degree % 2n === 0n) return undefined;
  const magnitude = value < 0n ? -value : value;
  if (magnitude <= 1n) return value;
  // Fraction components have at most 1024 bits. Search only that many
  // bits divided by the degree, and prove the result with integer arithmetic.
  if (degree > 1023n) return undefined;
  let low = 1n;
  let high = 1n << BigInt(Math.ceil(magnitude.toString(2).length / Number(degree)));
  while (low <= high) {
    const candidate = (low + high) / 2n;
    const power = candidate ** degree;
    if (power === magnitude) return value < 0n ? -candidate : candidate;
    if (power < magnitude) low = candidate + 1n;
    else high = candidate - 1n;
  }
  return undefined;
}

function combineFractions(left: Fraction | undefined, operator: string, right: Fraction | undefined) {
  if (!left || !right) return undefined;
  const { numerator: a, denominator: b } = left;
  const { numerator: c, denominator: d } = right;
  switch (operator) {
    case "+": return reduce(a * d + b * c, b * d);
    case "-": return reduce(a * d - b * c, b * d);
    case "*": return reduce(a * c, b * d);
    case "/": return reduce(a * d, b * c);
    case "^": {
      const power = c < 0n ? -c : c;
      if (power > 1023n) return undefined;
      const n = d === 1n ? a : perfectRoot(a, d);
      const divisor = d === 1n ? b : perfectRoot(b, d);
      if (n === undefined || divisor === undefined) return undefined;
      const largestPart = Math.max(Math.abs(Number(n)), Number(divisor));
      if (!Number.isFinite(largestPart ** Number(power))) return undefined;
      return c < 0n ? reduce(divisor ** power, n ** power) : reduce(n ** power, divisor ** power);
    }
  }
}

const ZERO = { numerator: 0n, denominator: 1n };
const ONE = { numerator: 1n, denominator: 1n };

function negateFraction(value: Fraction): Fraction {
  return { numerator: -value.numerator, denominator: value.denominator };
}

function asLinear(value: Evaluator): Linear | undefined {
  return value.linear ?? (value.exact && { slope: ZERO, intercept: value.exact });
}

function linearArithmetic(left: Evaluator, operator: string, right: Evaluator): Linear | undefined {
  const a = asLinear(left);
  const b = asLinear(right);
  if (!a || !b) return;
  let slope: Fraction | undefined;
  let intercept: Fraction | undefined;
  if (operator === "+" || operator === "-") {
    slope = combineFractions(a.slope, operator, b.slope);
    intercept = combineFractions(a.intercept, operator, b.intercept);
  } else {
    // Scaling by a constant preserves a line. A variable divisor can
    // introduce a pole even where both operands have the same zero.
    const factor = right.exact ?? (operator === "*" ? left.exact : undefined);
    if (!factor) return;
    const line = right.exact ? a : b;
    slope = combineFractions(line.slope, operator, factor);
    intercept = combineFractions(line.intercept, operator, factor);
  }
  return slope && intercept && { slope, intercept };
}

function linearZero({ slope, intercept }: Linear): number | undefined {
  const zero = combineFractions(negateFraction(intercept), "/", slope);
  return zero && Number(zero.numerator) / Number(zero.denominator);
}

function zerosOf(value: Evaluator): number[] {
  // An endpoint may have been translated vertically. Only an actual zero
  // can become the domain boundary of a surrounding fractional power.
  if (value.linear) {
    const x = linearZero(value.linear);
    return x !== undefined && value(x) === 0 ? [x] : [];
  }
  return value.endpoints?.filter((x) => value(x) === 0) ?? [];
}

function combinedBreaks(left: Evaluator, right: Evaluator, extra: readonly number[] = []) {
  if (!extra.length && !right.breaks) return left.breaks;
  return [...new Set([...(left.breaks ?? []), ...(right.breaks ?? []), ...extra])];
}

function isContinuousFactor(value: Evaluator) {
  return !!(value.exact || value.linear || value.continuousOnDomain);
}

function arithmetic(raw: Evaluator, left: Evaluator, operator: string, right: Evaluator): Evaluator {
  raw.exact = combineFractions(left.exact, operator, right.exact);
  if (raw.exact) return raw;
  const line = linearArithmetic(left, operator, right);
  if (line) {
    // 3 * 0.3 - 0.9 is slightly negative in binary arithmetic. Correct only
    // the exact rational zero of this subexpression, before applying powers
    // or adding an offset. Nearby inputs retain their true domain.
    const root = linearZero(line);
    const result: Evaluator = root === undefined ? raw : (x) => {
      const y = raw(x);
      return x === root && Number.isFinite(y) ? 0 : y;
    };
    result.linear = line;
    return result;
  }
  raw.breaks = combinedBreaks(left, right, operator === "/" ? zerosOf(right) : []);
  if (operator !== "/" || right.exact?.numerator) {
    raw.continuousOnDomain = isContinuousFactor(left) && isContinuousFactor(right);
    if (raw.continuousOnDomain) {
      // x*x, x^2 and abs(x) can each multiply another factor with its
      // own root. Keep translated endpoints too, but never a missing value.
      const candidates = [...(left.endpoints ?? []), ...(right.endpoints ?? [])];
      if (operator === "*") {
        if (left.linear) candidates.push(...zerosOf(left));
        if (right.linear) candidates.push(...zerosOf(right));
      }
      raw.endpoints = [...new Set(candidates)].filter((x) => Number.isFinite(raw(x)));
    } else if (asLinear(left) && operator !== "/") raw.endpoints = right.endpoints;
    else if (asLinear(right)) raw.endpoints = left.endpoints;
  }
  return raw;
}

class Parser {
  private index = 0;
  constructor(private readonly tokens: Token[]) {}

  parse(): Evaluator {
    const evaluator = this.expression();
    if (this.index !== this.tokens.length) throw new Error(`Unexpected token "${this.tokens[this.index].value}".`);
    return evaluator;
  }

  private expression(): Evaluator {
    let left = this.term();
    while (this.matchOperator("+") || this.matchOperator("-")) {
      const operator = this.tokens[this.index - 1].value;
      const right = this.term();
      const previous = left;
      left = operator === "+" ? (x) => previous(x) + right(x) : (x) => previous(x) - right(x);
      left = arithmetic(left, previous, operator, right);
    }
    return left;
  }

  private term(): Evaluator {
    let left = this.unary();
    while (this.matchOperator("*") || this.matchOperator("/")) {
      const operator = this.tokens[this.index - 1].value;
      const right = this.unary();
      const previous = left;
      left = operator === "*" ? (x) => previous(x) * right(x) : (x) => previous(x) / right(x);
      left = arithmetic(left, previous, operator, right);
    }
    return left;
  }

  private power(): Evaluator {
    const left = this.primary();
    if (!this.matchOperator("^")) return left;
    // Powers bind before the leading sign, but the exponent can itself be signed.
    const right = this.unary();
    if (!right.exact) {
      const result: Evaluator = (x) => left(x) ** right(x);
      result.breaks = combinedBreaks(left, right);
      return result;
    }
    const { numerator, denominator } = right.exact;
    const exponent = Number(numerator) / Number(denominator);
    const sign = denominator % 2n === 0n ? Number.NaN : numerator % 2n === 0n ? 1 : -1;
    const result: Evaluator = (x) => {
      const base = left(x);
      return base < 0 ? sign * ((-base) ** exponent) : base ** exponent;
    };
    result.exact = combineFractions(left.exact, "^", right.exact);
    result.breaks = combinedBreaks(left, right, numerator < 0n ? zerosOf(left) : []);
    if (numerator > 0n) {
      result.endpoints = zerosOf(left);
      result.continuousOnDomain = isContinuousFactor(left);
    }
    return result;
  }

  private unary(): Evaluator {
    if (this.matchOperator("+")) return this.unary();
    if (this.matchOperator("-")) {
      const value = this.unary();
      const negate: Evaluator = (x) => -value(x);
      if (value.exact) negate.exact = negateFraction(value.exact);
      if (value.linear) negate.linear = { slope: negateFraction(value.linear.slope), intercept: negateFraction(value.linear.intercept) };
      negate.endpoints = value.endpoints;
      negate.continuousOnDomain = value.continuousOnDomain;
      negate.breaks = value.breaks;
      return negate;
    }
    return this.power();
  }

  private primary(): Evaluator {
    const token = this.tokens[this.index];
    if (!token) throw new Error("Function ended unexpectedly.");
    if (token.type === "number") {
      this.index += 1;
      const value = Number(token.value);
      if (!Number.isFinite(value)) throw new Error("Function contains an invalid number.");
      const constant: Evaluator = () => value;
      constant.exact = literalFraction(token.value);
      return constant;
    }
    if (token.type === "identifier") {
      this.index += 1;
      if (token.value === "x") return Object.assign((x: number) => x, { linear: { slope: ONE, intercept: ZERO } });
      if (token.value === "pi") return () => Math.PI;
      if (token.value === "e") return () => Math.E;
      if (!Object.hasOwn(FUNCTIONS, token.value)) throw new Error(`Unknown function or constant "${token.value}".`);
      const operation = FUNCTIONS[token.value];
      if (!this.matchParen("(")) throw new Error(`${token.value} must be followed by parentheses.`);
      const argument = this.expression();
      if (!this.matchParen(")")) throw new Error(`Close the ${token.value} parentheses.`);
      const result: Evaluator = (x) => operation(argument(x));
      result.breaks = argument.breaks;
      if (["abs", "sqrt", "cbrt"].includes(token.value)) {
        result.continuousOnDomain = isContinuousFactor(argument);
      }
      if (token.value === "abs") {
        result.endpoints = argument.endpoints ?? zerosOf(argument);
        if (argument.exact) {
          const { numerator, denominator } = argument.exact;
          result.exact = { numerator: numerator < 0n ? -numerator : numerator, denominator };
        }
      }
      if (token.value === "sqrt" || token.value === "cbrt") {
        result.exact = combineFractions(argument.exact, "^", { numerator: 1n, denominator: token.value === "sqrt" ? 2n : 3n });
        result.endpoints = zerosOf(argument);
      }
      return result;
    }
    if (this.matchParen("(")) {
      const value = this.expression();
      if (!this.matchParen(")")) throw new Error("Close the function parentheses.");
      return value;
    }
    throw new Error(`Unexpected token "${token.value}".`);
  }

  private matchOperator(value: string): boolean {
    const token = this.tokens[this.index];
    if (token?.type !== "operator" || token.value !== value) return false;
    this.index += 1;
    return true;
  }

  private matchParen(value: string): boolean {
    const token = this.tokens[this.index];
    if (token?.type !== "paren" || token.value !== value) return false;
    this.index += 1;
    return true;
  }
}

export function compileFunctionExpression(value: string): { evaluator: Evaluator; expression: string } {
  const expression = value.trim();
  if (!expression) throw new Error("Enter a function of x.");
  if (expression.length > MAX_EXPRESSION_LENGTH) throw new Error(`Keep functions under ${MAX_EXPRESSION_LENGTH} characters.`);
  if (/[=;{}\[\]'"`_]|(?:constructor|prototype|window|document|eval|function)/i.test(expression)) throw new Error("Assignments, code, and property access are not allowed.");
  const tokens = tokenize(expression.replaceAll("−", "-").replace(/[×·]/g, "*").replaceAll("÷", "/"));
  const canonical = tokens.map((token) => token.value).join("");
  if (canonical.length > MAX_EXPRESSION_LENGTH) throw new Error(`Keep functions under ${MAX_EXPRESSION_LENGTH} characters after expanding notation.`);
  return { evaluator: new Parser(tokens).parse(), expression: canonical };
}

export interface FunctionPlotConfiguration {
  expression: string;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  showGrid: boolean;
  showAxes: boolean;
  showNumbers: boolean;
}

export const DEFAULT_FUNCTION_PLOT: FunctionPlotConfiguration = {
  expression: "x^2-4",
  xMin: -10,
  xMax: 10,
  yMin: -10,
  yMax: 10,
  showGrid: true,
  showAxes: true,
  showNumbers: true,
};

export function functionPlotConfigurationFromMetadata(metadata: FunctionPlotMathToolMetadata): FunctionPlotConfiguration {
  return {
    expression: metadata.expression,
    xMin: metadata.xMin,
    xMax: metadata.xMax,
    yMin: metadata.yMin,
    yMax: metadata.yMax,
    showGrid: metadata.showGrid,
    showAxes: metadata.showAxes,
    showNumbers: metadata.showNumbers ?? false,
  };
}

const SAMPLE_COUNT = 401;
const PLOT_COLOUR = "#2457d6";

function ticks(min: number, max: number): number[] {
  const ideal = (max - min) / 10;
  const magnitude = 10 ** Math.floor(Math.log10(ideal));
  const step = ([1, 2, 5, 10].find((factor) => factor * magnitude >= ideal) ?? 10) * magnitude;
  const first = Math.ceil(min / step - 1e-8);
  const last = Math.floor(max / step + 1e-8);
  return Array.from({ length: last - first + 1 }, (_, index) => Number(((first + index) * step).toPrecision(12)));
}

export function formatGraphExpression(expression: string): string {
  const formatted = expression.replace(/\^2(?![\d.e^])/gi, "²").replace(/\^3(?![\d.e^])/gi, "³")
    .replaceAll("pi", "π").replaceAll("*", "×").replaceAll("/", "÷").replaceAll("-", "−")
    .replace(/([x)π²³\d])([+−])/g, "$1 $2 ");
  return formatted.length <= MAX_EXPRESSION_LENGTH ? formatted : expression;
}

function curvePath(
  { xMin, xMax, yMin, yMax }: FunctionPlotConfiguration,
  evaluate: Evaluator,
  xFor: (value: number) => number,
  yFor: (value: number) => number,
): string {
  const path: string[] = [];
  const inWindow = (x: number) => xMin <= x && x <= xMax;
  const breaks = new Set(evaluate.breaks?.filter(inWindow));
  const endpoints = (evaluate.endpoints ?? []).filter((x) => inWindow(x) && !breaks.has(x));
  const landmarks = [...new Set([...endpoints, ...breaks])];
  let previousEnd = "";
  let budget = 8192;
  // A periodic curve can land on zero at every endpoint *and* midpoint.
  // Check an irrational fraction of each interval as well.
  const probeFraction = (3 - Math.sqrt(5)) / 2;
  const point = (x: number, y: number) => `${xFor(x).toFixed(2)} ${yFor(y).toFixed(2)}`;
  const segment = (x0: number, y0: number, x1: number, y1: number, depth: number, search = false) => {
    if (!search && --budget < 0) throw new Error("Too much detail in this window. Try a smaller x range.");
    const midX = (x0 + x1) / 2;
    const midY = evaluate(midX);
    const probeY = evaluate(x0 + (x1 - x0) * probeFraction);
    const above = Math.min(y0, probeY, midY, y1) > yMax;
    const below = Math.max(y0, probeY, midY, y1) < yMin;
    if (above || below || ![y0, probeY, midY, y1].some(Number.isFinite)) {
      // For a smooth turn, the parabola through the endpoints and midpoint
      // suggests where to look, even when the visible part is sub-pixel.
      // Only a real function sample may bring the interval back into view.
      const bend = (y0 - midY) + (y1 - midY);
      if (depth < 48 && ((above && bend > 0) || (below && bend < 0))) {
        const fraction = 0.5 + (y0 - y1) / (4 * bend);
        const turnX = x0 + fraction * (x1 - x0);
        if (x0 < turnX && turnX < x1) {
          const turnY = evaluate(turnX);
          if (Number.isFinite(turnY) && (above ? turnY <= yMax : turnY >= yMin)) {
            segment(x0, y0, turnX, turnY, depth + 1);
            segment(turnX, turnY, x1, y1, depth + 1);
            return;
          }
        }
      }
      // A narrow extremum can enter and leave the window between two
      // off-screen samples. Search to 1/4 of a base interval before pruning.
      // These two levels add at most 6 visits per base interval, separate
      // from the refinement budget that existing graphs already depend on.
      if (depth < 2) {
        segment(x0, y0, midX, midY, depth + 1, true);
        segment(midX, midY, x1, y1, depth + 1, true);
        return;
      }
      previousEnd = "";
      return;
    }
    // A pole can sit between two perfectly ordinary samples. Refine curved
    // segments to sub-pixel error and leave an open gap if they never converge.
    const error = Math.max(
      Math.abs(yFor(midY) - yFor((y0 + y1) / 2)),
      Math.abs(yFor(probeY) - yFor(y0 + (y1 - y0) * probeFraction)),
    );
    // At the boundary of log(x + 1), even the next representable input can
    // be inside the window. Clip a monotone tail once it is much thinner
    // than a pixel. Require one visible endpoint and an infinite limit.
    // A finite jump can pass both monotonicity checks, so keep refining it.
    const verticalTail = xFor(x1) - xFor(x0) < 0.001
      && (!Number.isFinite(y0) || !Number.isFinite(y1))
      && ((yMin <= y0 && y0 <= yMax) !== (yMin <= y1 && y1 <= yMax))
      && ((y0 < probeY && probeY < midY && midY < y1)
        || (y0 > probeY && probeY > midY && midY > y1));
    // A continuous root can span many vertical pixels even between adjacent
    // doubles. Its monotone tail lies entirely within this sub-pixel column.
    const rootTail = (endpoints.includes(x0) || endpoints.includes(x1))
      && xFor(x1) - xFor(x0) < 0.001 && Number.isFinite(y0) && Number.isFinite(y1)
      && ((y0 <= probeY && probeY <= midY && midY <= y1)
        || (y0 >= probeY && probeY >= midY && midY >= y1));
    if (!verticalTail && !rootTail && (!Number.isFinite(error) || error > 0.4)) {
      if (depth < 48 && x0 < midX && midX < x1) {
        segment(x0, y0, midX, midY, depth + 1);
        segment(midX, midY, x1, y1, depth + 1);
      } else previousEnd = "";
      return;
    }
    if (Math.min(y0, y1) > yMax || Math.max(y0, y1) < yMin) {
      previousEnd = "";
      return;
    }
    // Clip a straight segment instead of dropping a steep line whose endpoints
    // both fall outside the viewing window.
    const clipped = (x: number, y: number) => {
      const bound = Math.max(yMin, Math.min(yMax, y));
      return bound === y || verticalTail ? point(x, bound) : point(x0 + (bound - y0) / (y1 - y0) * (x1 - x0), bound);
    };
    const start = clipped(x0, y0);
    const end = clipped(x1, y1);
    // A pole may clip both branches to the same rounded boundary point.
    if (!Number.isFinite(y0)) previousEnd = "";
    if (start === end) {
      if (!Number.isFinite(y1)) previousEnd = "";
      return;
    }
    if (start !== previousEnd) path.push(`M ${start}`);
    path.push(`L ${end}`);
    previousEnd = Number.isFinite(y1) ? end : "";
  };
  // Insert the proven endpoints and breaks as knots, replacing any interior grid
  // sample in the same subpixel column. Evaluating both 0.3 and its next
  // representable neighbour can otherwise split a single steep tail.
  const knots = [xMin];
  for (let index = 1; index < SAMPLE_COUNT - 1; index += 1) {
    const x = xMin + index / (SAMPLE_COUNT - 1) * (xMax - xMin);
    if (!landmarks.some((root) => Math.abs(xFor(root) - xFor(x)) < 0.001)) knots.push(x);
  }
  knots.push(xMax);
  if (landmarks.length) {
    knots.push(...landmarks.filter((x) => xMin < x && x < xMax));
    knots.sort((a, b) => a - b);
  }
  let y = evaluate(xMin);
  for (let index = 1; index < knots.length; index += 1) {
    const nextY = evaluate(knots[index]);
    segment(knots[index - 1], y, knots[index], nextY, 0);
    if (breaks.has(knots[index])) previousEnd = "";
    y = nextY;
  }
  if (!path.length) throw new Error("Found no visible curve. Check the domain or try a narrower x range.");
  return path.join(" ");
}

export function createFunctionPlotAsset(input: FunctionPlotConfiguration): { asset: MathToolAsset; metadata: Omit<FunctionPlotMathToolMetadata, "category" | "kind" | "naturalHeight" | "naturalWidth" | "schemaVersion"> } {
  const ranges = [input.xMin, input.xMax, input.yMin, input.yMax];
  if (ranges.some((value) => !Number.isFinite(value))) throw new Error("Plot ranges must be finite numbers.");
  if (input.xMin >= input.xMax || input.yMin >= input.yMax) throw new Error("Each plot minimum must be less than its maximum.");
  if (input.xMax - input.xMin > 100 || input.yMax - input.yMin > 100) throw new Error("Keep each plot span at 100 units or fewer.");
  if (ranges.some((value) => Math.abs(value) > 100)) throw new Error("Use plot bounds between −100 and 100.");
  if (input.xMax - input.xMin < 1e-6 || input.yMax - input.yMin < 1e-6) throw new Error("Each plot span must be at least 0.000001.");
  const { evaluator, expression } = compileFunctionExpression(input.expression);
  const xSpan = input.xMax - input.xMin;
  const ySpan = input.yMax - input.yMin;
  // Keep one unit square for ordinary windows. Bound the shortest side for
  // long, thin windows so that the axis numbers stay legible.
  const unit = 440 / Math.max(xSpan, ySpan);
  const plotWidth = Math.max(280, Math.round(xSpan * unit));
  const plotHeight = Math.max(280, Math.round(ySpan * unit));
  const left = 52;
  const top = 44;
  const right = left + plotWidth;
  const bottom = top + plotHeight;
  const width = right + 52;
  const height = bottom + 36;
  const xFor = (x: number) => left + (x - input.xMin) / xSpan * plotWidth;
  const yFor = (y: number) => top + (input.yMax - y) / ySpan * plotHeight;
  const path = curvePath(input, evaluator, xFor, yFor);
  const grid: string[] = [];
  const axes: string[] = [];
  const labels: string[] = [];
  const axisX = input.showAxes && input.xMin <= 0 && input.xMax >= 0 ? xFor(0) : null;
  const axisY = input.showAxes && input.yMin <= 0 && input.yMax >= 0 ? yFor(0) : null;
  const xTicks = ticks(input.xMin, input.xMax);
  const yTicks = ticks(input.yMin, input.yMax);
  const labelY = (axisY ?? bottom) + 19;
  const xSpacing = plotWidth / Math.max(1, xTicks.length - 1);
  const xStride = Math.max(1, Math.ceil((Math.max(...xTicks.map((x) => String(x).length)) * 8 + 8) / xSpacing));
  const curveY = (pixelX: number) => yFor(evaluator(input.xMin + (pixelX - left) * xSpan / plotWidth));
  for (const [index, x] of xTicks.entries()) {
    const px = xFor(x);
    if (input.showGrid) grid.push(`<line data-grid-x="${x}" x1="${px}" y1="${top}" x2="${px}" y2="${bottom}"/>`);
    if (input.showNumbers && (index % xStride === 0 || x === 0)) {
      // Keep labels next to their ticks while clearing the graph near roots.
      const halfWidth = String(x).length * 4 + 2;
      const before = curveY(Math.max(left, px - halfWidth));
      const after = curveY(Math.min(right, px + halfWidth));
      const crossesLabel = Math.min(before, after) <= labelY + 2 && Math.max(before, after) >= labelY - 13;
      const above = crossesLabel && Math.abs(before - after) < 16 && axisY !== null;
      const offset = x === 0 && axisX !== null ? -11
        : crossesLabel && !above ? Math.sign(before - after) * (halfWidth + 3) : 0;
      labels.push(`<text data-number-axis="x" data-value="${x}" x="${px + offset}" y="${above ? axisY - 8 : labelY}" text-anchor="middle">${x}</text>`);
    }
  }
  for (const y of yTicks) {
    const py = yFor(y);
    if (input.showGrid) grid.push(`<line data-grid-y="${y}" x1="${left}" y1="${py}" x2="${right}" y2="${py}"/>`);
    if (input.showNumbers && !(y === 0 && axisX !== null && axisY !== null)) {
      const labelWidth = String(y).length * 8;
      const inside = (axisX ?? left) - 9 < labelWidth + 1;
      const labelX = (axisX ?? left) + (inside ? 9 : -9);
      const centre = labelX + (inside ? 1 : -1) * labelWidth / 2;
      const delta = centre >= left && centre <= right ? curveY(centre) - py : Infinity;
      const offset = Math.abs(delta) < 10 ? (delta >= 0 ? -11 : 11) : 0;
      labels.push(`<text data-number-axis="y" data-value="${y}" x="${labelX}" y="${py + 5 + offset}" text-anchor="${inside ? "start" : "end"}">${y}</text>`);
    }
  }
  if (axisY !== null) {
    axes.push(`<path data-axis="x" d="M ${left - 6} ${axisY} H ${right + 9} m -6 -5 6 5 -6 5"/>`);
    labels.push(`<text x="${right + 15}" y="${axisY - 8}">x</text>`);
  }
  if (axisX !== null) {
    axes.push(`<path data-axis="y" d="M ${axisX} ${bottom + 6} V ${top - 9} m -5 6 5 -6 5 6"/>`);
    labels.push(`<text x="${axisX + 10}" y="${top - 8}">y</text>`);
  }
  const caption = formatGraphExpression(expression);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Function plot y equals ${escapeMathSvgText(expression)}">`,
    `<rect width="${width}" height="${height}" fill="#fff"/>`,
    `<g data-part="grid" stroke="#d4dfef" stroke-width="1">${grid.join("")}</g>`,
    `<g data-part="axes" fill="none" stroke="#243e61" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">${axes.join("")}</g>`,
    `<g data-part="labels" fill="#334c70" font-family="Arial, Helvetica, sans-serif" font-size="15">${labels.join("")}</g>`,
    `<path data-part="function" d="${path}" fill="none" stroke="${PLOT_COLOUR}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>`,
    caption.length * 10 <= width - 2 * left ? `<text x="${left}" y="20" fill="#204aa5" font-family="Arial, Helvetica, sans-serif" font-size="15" font-weight="700">y = ${escapeMathSvgText(caption)}</text>` : "",
    `</svg>`,
  ].join("");
  return {
    asset: { dataUrl: mathSvgToDataUrl(svg), height, svg, width },
    metadata: {
      calibration: "logical-units", configurationVersion: 1, parserVersion: 2, expression,
      xMin: input.xMin, xMax: input.xMax, yMin: input.yMin, yMax: input.yMax, sampleCount: SAMPLE_COUNT,
      showGrid: input.showGrid, showAxes: input.showAxes, showNumbers: input.showNumbers,
      plotStrokeColor: PLOT_COLOUR, plotStrokeWidth: 2.8,
    },
  };
}
