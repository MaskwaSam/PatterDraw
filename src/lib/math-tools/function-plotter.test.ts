import { describe, expect, it } from "vitest";
import { DEFAULT_FUNCTION_PLOT, compileFunctionExpression, createFunctionPlotAsset, formatGraphExpression, functionPlotConfigurationFromMetadata } from "./function-plotter";

describe("safe local function plotter", () => {
  function endpointPath(expression: string, xMin = -2, xMax = 2) {
    const { asset } = createFunctionPlotAsset({
      ...DEFAULT_FUNCTION_PLOT, expression, xMin, xMax, yMin: -1, yMax: 3,
    });
    return new DOMParser().parseFromString(asset.svg, "image/svg+xml")
      .querySelector('[data-part="function"]')!.getAttribute("d")!;
  }

  it.each([
    "(x^2-1)^0.01", "((x-1)*(x+1))^0.01", "(x*x-1)^(1/20)", "((2*x^2-2)/3)^0.01",
    "(x^2-1e16+9999999999999999)^0.01",
  ])(
    "keeps both intercepts of %s and the empty interval between them", (expression) => {
      const path = endpointPath(expression);
      expect(path.match(/M /g)).toHaveLength(2);
      expect(path).toContain("162.00 374.00 M 382.00 374.00");
    },
  );

  it.each(["(1+x^0.01)^2", "sqrt(1+x^0.01)", "cbrt(1+x^0.01)", "(1+x^0.01)^-1", "1/(1+x^0.01)"])(
    "retains the finite point at (0, 1) through %s", (expression) => {
      const path = endpointPath(expression);
      expect(path.match(/M /g)).toHaveLength(1);
      expect(path).toMatch(/^M 272\.00 264\.00 /);
    },
  );

  it("preserves irrational boundaries, repeated roots and true quadratic poles", () => {
    const irrational = endpointPath("(x^2-2)^0.01");
    expect(irrational).toContain("116.44 374.00 M 427.56 374.00");
    const repeated = endpointPath("(x^2-2*x+1)^0.01");
    expect(repeated.match(/M /g)).toHaveLength(1);
    expect(repeated).toContain("382.00 374.00");
    expect(endpointPath("0.1/(x^2-1)").match(/M /g)).toHaveLength(3);
    expect(endpointPath("0.1/abs(x^2-1)^0.01").match(/M /g)).toHaveLength(3);
    expect(endpointPath("((x^2-1)*(x+3))^0.01")).toContain("162.00 374.00 M 382.00 374.00");
  });

  it.each([
    ["((x-sqrt(2))*(x+sqrt(2)))^0.01", "(x^2-2)^0.01"],
    ["(x^3-x)^0.01", "(x*(x^2-1))^0.01"],
    ["(x*x*x-x)^0.01", "(x*(x^2-1))^0.01"],
    ["(1-3/(x^2+1))^0.01", "((x^2-2)/(x^2+1))^0.01"],
    ["(x^3-1)^0.01", "((x-1)*(x^2+x+1))^0.01"],
    ["(x*x*x-1)^0.01", "(x^3-1)^0.01"],
    ["(x^2*x-1)^0.01", "(x^3-1)^0.01"],
    ["(x*x^2-1)^0.01", "(x^3-1)^0.01"],
    ["((x+1)*(x+1)*(x+1)-2)^0.01", "((x+1)^3-2)^0.01"],
    ["(x^(1/2)-1)^0.01", "(sqrt(x)-1)^0.01"],
    ["(x^0.5-1)^0.01", "(sqrt(x)-1)^0.01"],
    ["(x^(2/3)-1)^0.01", "(cbrt(x)^2-1)^0.01"],
    ["(x^2-1)^0.01+pi/4", "(x^2-1)^0.01+0.7853981633974483"],
    ["(x^2-1)^0.01+e/2", "(x^2-1)^0.01+1.3591409142295225"],
  ])("preserves the same branch endpoints for %s and %s", (expression, equivalent) => {
    const boundaries = (source: string) => endpointPath(source).split("M ").slice(1).map((branch) => {
      const points = branch.trim().split(" L ");
      return [points[0], points.at(-1)];
    });
    expect(boundaries(expression)).toEqual(boundaries(equivalent));
  });

  it("evaluates the roots and preserves the real domain in either form", () => {
    expect(endpointPath("(x^3-x)^0.01")).toMatch(/^M 162\.00 374\.00 .*272\.00 374\.00 M 382\.00 374\.00 /);
    expect(endpointPath("(1-3/(x^2+1))^0.01")).toContain("116.44 374.00 M 427.56 374.00");
    for (const source of ["(x^3-x)^0.01", "(x*(x^2-1))^0.01"]) {
      const { evaluator } = compileFunctionExpression(source);
      for (const x of [-1, 0, 1]) expect(evaluator(x)).toBe(0);
      for (const x of [-1.01, 0.99]) expect(evaluator(x)).toBeNaN();
      for (const x of [-0.99, 1.01]) expect(evaluator(x)).toBeGreaterThan(0);
    }
    for (const source of ["(1-3/(x^2+1))^0.01", "((x^2-2)/(x^2+1))^0.01"]) {
      const { evaluator } = compileFunctionExpression(source);
      for (const sign of [-1, 1]) {
        const root = Math.sqrt(2);
        expect(evaluator(sign * root)).toBe(0);
        expect(evaluator(sign * (root - Number.EPSILON))).toBeNaN();
        expect(evaluator(sign * (root + Number.EPSILON))).toBeGreaterThan(0);
      }
    }
  });

  it.each(["x^2-5", "(x-sqrt(5))*(x+sqrt(5))", "1e155*(x^2-5)"])(
    "keeps the boundary and pole of %s on the correct double", (base) => {
      const root = Math.sqrt(5);
      // In [2, 4) the spacing between adjacent doubles is 2^-51.
      const below = root - 2 ** -51;
      const above = root + 2 ** -51;
      const expression = `(${base})^0.01`;
      const { evaluator } = compileFunctionExpression(expression);
      expect(evaluator(below)).toBeNaN();
      expect(evaluator(root)).toBe(0);
      expect(evaluator(above)).toBeGreaterThan(0);
      const path = endpointPath(expression, 0, 4);
      expect(path).toMatch(/^M 297\.97 374\.00 /);
      expect(path.match(/M /g)).toHaveLength(1);

      const shifted = `(1-1e-20/(${base}))^0.01`;
      const reciprocal = compileFunctionExpression(shifted).evaluator;
      expect(reciprocal(root)).toBeNaN();
      const denominator = compileFunctionExpression(base).evaluator;
      for (const x of [below, above]) {
        expect(reciprocal(x)).toBe((1 - 1e-20 / denominator(x)) ** 0.01);
      }
      const branches = endpointPath(shifted, 0, 4);
      expect(branches.match(/M /g)).toHaveLength(2);
      expect(branches).not.toContain(" 374.00");
    },
  );

  it.each(["x^2-2x+0.99999999999999999998", "1e180*(x^2-2x+0.99999999999999999998)"])(
    "keeps two distinct boundaries of %s when the constant rounds to one", (base) => {
      const expression = `(${base})^0.01`;
      const { evaluator } = compileFunctionExpression(expression);
      const offset = Math.sqrt(2e-20);
      expect(evaluator(1 - offset)).toBe(0);
      expect(evaluator(1)).toBeNaN();
      expect(evaluator(1 + offset)).toBe(0);
      expect(evaluator(1 + 2 * offset)).toBeGreaterThan(0);
      const path = endpointPath(expression, 0.999999, 1.000001);
      expect(path.match(/M /g)).toHaveLength(2);
      expect(path).toContain("191.98 374.00 M 192.02 374.00");
    },
  );

  it("preserves exact positive values where coefficient cancellation would round to zero", () => {
    expect(compileFunctionExpression("(x^3-2*x^2+1.00000000000000000001*x)^0.01").evaluator(1))
      .toBeCloseTo(10 ** -0.2, 12);
    expect(compileFunctionExpression("(1-1/(x^2+1.00000000000000000001))^0.01").evaluator(0))
      .toBeCloseTo(10 ** -0.2, 12);
  });

  it("preserves holes and poles at the discovered roots and original denominator zeros", () => {
    expect(endpointPath("(x^3-x)/(x^3-x)").match(/M /g)).toHaveLength(4);
    expect(endpointPath("(1-3/(x^2+1))/(1-3/(x^2+1))").match(/M /g)).toHaveLength(3);
    const hole = "(1-0/(x^2-2))^0.01";
    expect(compileFunctionExpression(hole).evaluator(Math.sqrt(2))).toBeNaN();
    expect(endpointPath(hole).match(/M /g)).toHaveLength(3);
    expect(endpointPath("0.01*(1-3/(x^2-2))").match(/M /g)).toHaveLength(3);
  });

  it.each([
    ["3-0/(x^2-2)", 3],
    ["0/(x^2-2)+0.3", 0.3],
    ["1e-300+0/(x^2-2)", 1e-300],
    ["0/(x^2-2)-(-3)", 3],
  ] as const)("keeps %s constant on both sides of each hole", (base, height) => {
    const expression = `(${base})^0.01`;
    const expected = height ** 0.01;
    const { evaluator } = compileFunctionExpression(expression);
    for (const root of [-Math.sqrt(2), Math.sqrt(2)]) {
      expect(evaluator(root)).toBeNaN();
      expect([evaluator(root - Number.EPSILON), evaluator(root + Number.EPSILON)])
        .toEqual([expected, expected]);
    }
    const path = endpointPath(expression);
    expect(path.match(/M /g)).toHaveLength(3);
    const heights = Array.from(path.matchAll(/[ML] \S+ (\S+)/g), (point) => point[1]);
    expect(new Set(heights)).toEqual(new Set([(374 - 110 * expected).toFixed(2)]));
  });

  it.each([
    "(15-150/(x^2+5))/(x^2-5)",
    "(225-2250/(x^2+5))/(15*x^2-75)",
  ])("keeps both removable holes of %s aligned across quadratic scales", (expression) => {
    const { evaluator } = compileFunctionExpression(expression);
    const path = endpointPath(expression, -4, 4);
    expect(path.match(/M /g)).toHaveLength(3);
    for (const root of [-Math.sqrt(5), Math.sqrt(5)]) {
      expect.soft(evaluator(root)).toBeNaN();
      for (const x of [root - 2 ** -51, root + 2 ** -51]) {
        expect.soft(evaluator(x)).toBeCloseTo(15 / (x * x + 5), 12);
      }
      // Both branches approach y = 1.5 without a vertical segment at the hole.
      const pixel = (272 + 55 * root).toFixed(2);
      expect.soft(path.includes(`${pixel} 149.00 M ${pixel} 149.00`)).toBe(true);
      const heights = Array.from(path.matchAll(/[ML] (\S+) (\S+)/g))
        .filter((point) => point[1] === pixel).map((point) => Number(point[2]));
      expect.soft(heights.every((y) => Math.abs(y - 149) < 0.02)).toBe(true);
    }
  });

  it.each([
    ["(-150/(x^2+5)+15)/(x^2-5)", "(-(150/(x^2+5))+15)/(x^2-5)", 5, 5, 15, 2 ** -51],
    ["(-3/(x^2+1)+1)/(x^2-2)", "(-(3/(x^2+1))+1)/(x^2-2)", 2, 1, 1, Number.EPSILON],
  ] as const)("keeps both removable holes aligned in %s and %s", (direct, grouped, squaredRoot, offset, scale, step) => {
    const root = Math.sqrt(squaredRoot);
    const limit = scale / (squaredRoot + offset);
    const holeHeight = (44 + 70 * (3 - limit)).toFixed(2);
    const directPath = endpointPath(direct, -4, 4);
    const groupedPath = endpointPath(grouped, -4, 4);

    for (const [expression, path] of [[direct, directPath], [grouped, groupedPath]]) {
      const { evaluator } = compileFunctionExpression(expression);
      expect.soft(path.match(/M /g), expression).toHaveLength(3);
      for (const hole of [-root, root]) {
        expect.soft(evaluator(hole), `${expression} at ${hole}`).toBeNaN();
        for (const x of [hole - step, hole + step]) {
          expect.soft(evaluator(x), `${expression} at ${x}`).toBeCloseTo(scale / (x * x + offset), 12);
        }
        const pixel = (272 + 55 * hole).toFixed(2);
        expect.soft(path.includes(`${pixel} ${holeHeight} M ${pixel} ${holeHeight}`), expression).toBe(true);
      }
    }
    expect(groupedPath === directPath, "both syntactic forms produce the same SVG path").toBe(true);
  });

  it("does not snap a shifted reciprocal root across an adjacent pole", () => {
    const expression = "(3-1e-20/(x^2-2))^0.01";
    const { evaluator } = compileFunctionExpression(expression);
    for (const pole of [-Math.SQRT2, Math.SQRT2]) {
      for (const direction of [-1, 1]) {
        const x = pole + direction * Number.EPSILON;
        const expected = (3 - 1e-20 / (x * x - 2)) ** 0.01;
        expect(evaluator(x)).toBeCloseTo(expected, 6);
        expect(evaluator(x)).toBeGreaterThan(0);
      }
    }
    const path = endpointPath(expression);
    expect(path.match(/M /g)).toHaveLength(3);
    expect(path).not.toContain(" 374.00");
  });

  it("preserves shifted reciprocal values when denominator coefficients are extremely scaled", () => {
    const expression = "(3e-155-1e-20/(1e155*(x^2-2)))^0.001";
    const { evaluator } = compileFunctionExpression(expression);
    for (const pole of [-Math.SQRT2, Math.SQRT2]) {
      for (const direction of [-1, 1]) {
        const x = pole + direction * Number.EPSILON;
        const expected = (3e-155 - 1e-20 / (1e155 * (x * x - 2))) ** 0.001;
        expect(evaluator(x)).toBeCloseTo(expected, 6);
        expect(evaluator(x)).toBeGreaterThan(0);
      }
    }
    const path = endpointPath(expression);
    expect(path.match(/M /g)).toHaveLength(3);
    expect(path).not.toContain(" 374.00");
  });

  it.each([
    ["(sqrt(x)-1)^0.01", 1],
    ["(x^(1/3)+1)^0.01", -1],
    ["(x*x*x*x*x-2)^0.01", 2 ** 0.2],
    ["((x+0.25)^5-3)^0.01", 3 ** 0.2 - 0.25],
    ["((2*x+1)^7-2)^0.01", (2 ** (1 / 7) - 1) / 2],
    ["((2*x+1)^(1/3)-1.5)^0.01", 1.1875],
    ["(2*x^3-4)^0.01", Math.cbrt(2)],
    ["(x^3+3)^0.01", -Math.cbrt(3)],
    ["(cbrt(x)-0.5)^0.01", 0.125],
    ["(x-pi/3)^0.01", Math.PI / 3],
  ] as const)("starts %s at its real boundary, even between sample points", (expression, root) => {
    const path = endpointPath(expression);
    expect(path.match(/M /g)).toHaveLength(1);
    expect(path.startsWith("M " + (272 + 110 * root).toFixed(2) + " 374.00 ")).toBe(true);
  });

  it("reaches both intercepts of a shifted sixth power without drawing back into the gap", () => {
    const path = endpointPath("((2*x+1)^6-2)^0.01");
    expect(path).toContain("155.26 374.00 M 278.74 374.00");
  });

  it("keeps a translated root just beyond the origin outside the domain at zero", () => {
    const source = "((x+1)^3-1.0000000000000002)^0.01";
    expect(compileFunctionExpression(source).evaluator(0)).toBeNaN();
    expect(endpointPath(source)).toMatch(/^M 272\.00 374\.00 /);
  });

  it.each([1_000_000, 1_000_000_000_000])("retains a thin interior peak when the scale is %i", (scale) => {
    const path = endpointPath("sqrt(1-" + scale + "*abs(sin(x)))");
    expect(path).toContain("272.00 264.00");
    expect(path.match(/M /g)).toHaveLength(1);
  });

  it("keeps missing points and poles separate from finite translated roots", () => {
    for (const base of ["x-sqrt(2)", "x^3-1", "x^3+3", "sqrt(x)-1", "x*x*x-1", "x^0.5-1"]) {
      const hole = endpointPath("(" + base + ")/(" + base + ")");
      expect(hole.match(/M /g), base).toHaveLength(2);
      expect(endpointPath("0.1/abs(" + base + ")^0.01").match(/M /g), base).toHaveLength(2);
    }
    expect(endpointPath("1/((x^3-1)^0.01+pi/4)")).toMatch(/^M 382\.00 233\.94 /);
    expect(endpointPath("(sqrt(x)+1)^0.01")).not.toContain("382.00 374.00");
    expect(compileFunctionExpression("(-8)^(sqrt(2)/3)").evaluator(0)).toBeNaN();
  });

  it("keeps an expanded quadratic's exact positive minimum above the axis", () => {
    const expression = "(x^2-0.6*x+0.09000000000000000001)^0.005";
    const { evaluator } = compileFunctionExpression(expression);
    expect(evaluator(0.3)).toBeCloseTo(10 ** -0.1, 10);
    expect(evaluator(0.300000001)).toBeGreaterThan(evaluator(0.3));
    const path = endpointPath(expression);
    expect(path.match(/M /g)).toHaveLength(1);
    expect(path).not.toContain("305.00 374.00");
  });

  it("keeps a narrow negative minimum outside the real domain of an even root", () => {
    const expression = "(x^2-0.6*x+0.08999999999999999999)^0.005";
    const { evaluator } = compileFunctionExpression(expression);
    expect(evaluator(0.3)).toBeNaN();
    expect(evaluator(0.30000000005)).toBeNaN();
    expect(evaluator(0.3000000002)).toBeGreaterThan(0);
    expect(endpointPath(expression).match(/M /g)).toHaveLength(2);
  });

  it("keeps exact coefficients away from irrational roots and through cancellation", () => {
    expect(compileFunctionExpression("x^2+x-1").evaluator(0)).toBe(-1);
    expect(endpointPath("(sqrt(x)+1-abs(x^2+x-1))^0.01")).toMatch(/^M 272\.00 374\.00 /);
    const zero = endpointPath("(x^2-2-x^2+2)^0.01");
    expect(zero.match(/M /g)).toHaveLength(1);
    expect(zero).toMatch(/^M 52\.00 374\.00 .*492\.00 374\.00$/);
  });

  it("evaluates documented arithmetic, constants, powers, and functions", () => {
    expect(compileFunctionExpression("2*x + 3").evaluator(4)).toBe(11);
    expect(compileFunctionExpression("x^2 - 4").evaluator(3)).toBe(5);
    expect(compileFunctionExpression("sin(pi/2) + cos(0)").evaluator(0)).toBeCloseTo(2, 12);
    expect(compileFunctionExpression("abs(-x) + sqrt(4) + ln(e)").evaluator(-3)).toBeCloseTo(6, 12);
    expect(compileFunctionExpression("2^3^2").evaluator(0)).toBe(512);
  });

  it.each([
    ["x = 2", /Assignments/],
    ["window.alert(1)", /Assignments/],
    ["unknown(x)", /Unknown/],
    ["sin x", /parentheses/],
    ["x +", /ended unexpectedly/],
    ["2 3", /Unexpected token/],
    ["1.2.3", /Unexpected token/],
    ["x.name", /property|Unsupported/],
    ["constructor(x)", /Assignments/],
    ["1e999", /invalid number/],
    ["x.5", /Unexpected token/],
    ["x²³", /superscript|Unsupported/],
    ["2(x)".repeat(40), /160 characters/],
  ])("rejects code and unsupported syntax", (source, message) => {
    expect(() => compileFunctionExpression(source)).toThrow(message);
  });

  it.each([
    ["-x^2", 3, -9],
    ["(-x)^2", -3, 9],
    ["2^-3", 0, 0.125],
    ["-2^-2^2", 0, -1 / 16],
    ["2x + 0.5", 2, 4.5],
    ["−x² + 4", 3, -5],
    ["−.5(x + 1)(x − 1)", 3, -4],
    ["2sin(π ÷ 2) × x³", -2, -16],
    ["3 · (x + 2)", 2, 12],
    ["2e-3x", 5, 0.01],
    ["x(x + 1)", 2, 6],
    ["log(100) + ln(e)", 0, 3],
    ["2x³ − 4x² + 2x", -2, -36],
    ["x^20+pi/2", 1, 1 + Math.PI / 2],
    ["x^2E-1", 2, 2 ** 0.2],
    ["x^3E+1", 2, 2 ** 30],
    ["πx", 2, 2 * Math.PI],
  ] as const)("parses classroom notation %s and reopens it unambiguously", (source, x, expected) => {
    const { evaluator, expression } = compileFunctionExpression(source);
    expect(evaluator(x)).toBeCloseTo(expected, 12);
    expect(compileFunctionExpression(expression).evaluator(x)).toBeCloseTo(expected, 12);
    expect(compileFunctionExpression(formatGraphExpression(expression)).expression).toBe(expression);
  });

  it.each([
    ["x^(1/3)", -8, -2],
    ["(-8)^(2/6)", 0, -2],
    ["(-8)^(2/3)", 0, 4],
    ["(-8)^(-1/3)", 0, -0.5],
    ["(-8)^(1/-3)", 0, -0.5],
    ["(-8)^(1/6+1/6)", 0, -2],
    ["x^(3^-1)", -8, -2],
    ["x^(1/3)^2", -512, -2],
    ["x^((-3)^-1)", -8, -0.5],
    ["(-32)^0.2", 0, -2],
    ["(-32)^(2e-1)", 0, -2],
    ["cbrt(x)", -27, -3],
    ["(-2)^x", 2, 4],
  ] as const)("uses the real branch of %s and retains it on reopening", (source, x, expected) => {
    const { evaluator, expression } = compileFunctionExpression(source);
    expect(evaluator(x)).toBeCloseTo(expected, 12);
    expect(compileFunctionExpression(formatGraphExpression(expression)).evaluator(x)).toBeCloseTo(expected, 12);
  });

  it("never guesses an odd denominator from a rounded exponent or an undefined fraction", () => {
    for (const exponent of [
      "1/2", "2/4", "0.3333333333333333", "abs(-0.3333333333333333)",
      "1/sqrt(9.00000000000000001)", "1/cbrt(26.99999999999999999)", "x", "0/0",
    ]) {
      expect(compileFunctionExpression(`(-8)^(${exponent})`).evaluator(1 / 3), exponent).toBeNaN();
    }
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: "(-8)^(1/2)" })).toThrow(/no visible/);
    expect(compileFunctionExpression("1e-9999999").evaluator(0)).toBe(0);
    expect(compileFunctionExpression("x^(2^1e30)").evaluator(2)).toBe(Infinity);
    expect(compileFunctionExpression("0^-1").evaluator(0)).toBe(Infinity);
  });

  it.each([
    ["1/sqrt(9)", -2, 2],
    ["sqrt(4)/3", 4, 4],
    ["1/abs(-3)", -2, 2],
    ["1/cbrt(27)", -2, 2],
    ["sqrt(1/9)", -2, 2],
    ["cbrt(-1/27)", -0.5, 0.5],
    ["9^(-1/2)", -2, 2],
    ["(-27)^(-1/3)", -0.5, 0.5],
  ] as const)("saves and reopens the full real curve for x^(%s)", (exponent, negative, positive) => {
    const plot = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: `x^(${exponent})` });
    const reopened = createFunctionPlotAsset(functionPlotConfigurationFromMetadata({
      ...plot.metadata, schemaVersion: 1, kind: "function-plot", category: "graphs", naturalWidth: plot.asset.width, naturalHeight: plot.asset.height,
    }));
    const path = (svg: string) => new DOMParser().parseFromString(svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    const original = path(plot.asset.svg);
    // The default window maps x = -8 and 8 to pixel columns 96 and 448.
    expect(original).toContain(`96.00 ${(264 - 22 * negative).toFixed(2)}`);
    expect(original).toContain(`448.00 ${(264 - 22 * positive).toFixed(2)}`);
    expect(path(reopened.asset.svg)).toBe(original);
  });

  it.each([
    ["x^(1/21)", -1, "272.00 264.00"],
    ["x^(1/21)+x", -1, "272.00 264.00"],
    ["x-x^(1/21)", -1, "272.00 264.00"],
    ["abs(x)^(1/21)", -1, "272.00 264.00"],
    ["abs(x^(1/21))", -1, "272.00 264.00"],
    ["(x^2)^0.005", -1, "272.00 264.00"],
    ["(x*x)^0.005", -1, "272.00 264.00"],
    ["(x*x*(x-0.3))^0.01", 0, "184.00 484.00"],
    ["(x^2*(x-0.3))^0.01", 0, "184.00 484.00"],
    ["(abs(x)*(x-0.3))^0.01", 0, "184.00 484.00"],
    ["((x*x/2)*(x-0.3))^0.01", 0, "184.00 484.00"],
    ["((x*x+1)*(x-0.3))^0.01", 0, "184.00 484.00"],
    ["(((x-0.25)^2)*((x-0.75)^2))^0.01", 0, "162.00 484.00"],
    ["((3*x-0.9)*(x*x))^0.01", 0, "184.00 484.00"],
    ["sqrt(x*x)^0.01", -1, "272.00 264.00"],
    ["(3*x-0.9)^0.01", 0, "184.00 484.00"],
    ["(3*(x-0.3))^0.01", 0, "184.00 484.00"],
    ["(2*x-0.4-0.2)^0.01", 0, "184.00 484.00"],
    ["(x/2-3/20)^0.01", 0, "184.00 484.00"],
    ["((3*x-0.9)*(3*x-0.9))^0.005", 0, "184.00 484.00"],
    ["(3*x-0.9)^0.01+0.1", 0, "184.00 440.00"],
    ["(x-0.3)^0.01", -1, "338.00 264.00"],
    ["x^0.01", 0, "52.00 484.00"],
    ["(x-0.123)^(1/21)+0.1", -1, "299.06 242.00"],
    ["(x-0.123)^0.01", 0, "106.12 484.00"],
  ] as const)("keeps the steep root of %s on a continuous path", (expression, min, root) => {
    const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression, xMin: min, yMin: min, xMax: 1, yMax: 1 });
    const path = new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(path.match(/M /g)).toHaveLength(1);
    expect(path).toContain(root);
  });

  it("keeps a positive minimum above the axis even when it is very small", () => {
    const expression = "((3*x-0.9)^2+1e-20)^0.005";
    const { evaluator } = compileFunctionExpression(expression);
    expect(evaluator(0.3)).toBeCloseTo(10 ** -0.1, 10);
    const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression, xMin: 0, xMax: 1, yMin: 0, yMax: 1 });
    const path = new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(path).not.toContain("184.00 484.00");
  });

  it("keeps both endpoints of the two disjoint real intervals in a product", () => {
    const expression = "((x-0.25)*(x-0.75))^0.01";
    const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression, xMin: 0, xMax: 1, yMin: 0, yMax: 1 });
    const path = new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(path.match(/M /g)).toHaveLength(2);
    expect(path).toContain("162.00 484.00");
    expect(path).toContain("382.00 484.00");
  });

  it.each([
    "0.1/x", "0.1/(3*x-0.9)", "0.1/(x*x)", "0.1/(x*x)^0.005",
    "0.1/((x-0.121)*(x-0.121))^0.005", "0.1*((x-0.121)^2)^-0.005",
    "-abs(0.1/((x-0.121)^2)^0.005)+0.2",
  ])(
    "keeps the pole in %s even when two tails clip to the same pixel",
    (expression) => {
      const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression, xMin: -1, yMin: -1, xMax: 1, yMax: 1 });
      const path = new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
      expect(path.match(/M /g)).toHaveLength(2);
      expect(path).not.toMatch(/NaN|Infinity/);
    },
  );

  it("draws both halves of the cube root continuously through the origin", () => {
    const plot = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: "x^(1/3)" });
    const svg = new DOMParser().parseFromString(plot.asset.svg, "image/svg+xml");
    const d = svg.querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(d.match(/M /g)).toHaveLength(1);
    for (const point of ["96.00 308.00", "272.00 264.00", "448.00 220.00"]) expect(d).toContain(point);
  });

  it("samples the turning point of a very thin curve without drawing an estimated value", () => {
    const narrow = "1e10*(x-0.040123)^2";
    const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: narrow + "-1" });
    const path = new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(path.match(/M /g)).toHaveLength(1);
    expect(path).toContain("272.88 286.00");
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: narrow + "+11" })).toThrow(/no visible/);
  });

  it.each([0.04, 0.04375, -7.45625])("finds narrow minima and maxima between samples at x = %s", (centre) => {
    for (const sign of [1, -1]) {
      const expression = `${sign}*(1000000*(x-(${centre}))^2-1)`;
      const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression });
      const svg = new DOMParser().parseFromString(asset.svg, "image/svg+xml");
      const d = svg.querySelector('[data-part="function"]')!.getAttribute("d")!;
      expect(d.match(/M /g)).toHaveLength(1);
      const ys = d.split(" ").filter((_, index) => index % 3 === 2).map(Number);
      expect(ys[0]).toBe(sign === 1 ? 44 : 484);
      expect(ys.at(-1)).toBe(ys[0]);
      expect(sign === 1 ? Math.max(...ys) : Math.min(...ys)).toBeCloseTo(264 + sign * 22, 0);
    }
  });

  it.each([
    ["sqrt(sin(12*x))", 39],
    ["20*tan(9*x)", 57],
  ] as const)("retains the full refinement budget for existing plots of %s", (expression, branches) => {
    const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression });
    const path = new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(path.match(/M /g)).toHaveLength(branches);
  });

  it("draws a numbered, equal-scale classroom parabola with independently hideable guides", () => {
    const window = { ...DEFAULT_FUNCTION_PLOT, expression: "−x² + 4", xMin: -4, xMax: 4, yMin: -2, yMax: 6 };
    const plot = createFunctionPlotAsset(window);
    const svg = new DOMParser().parseFromString(plot.asset.svg, "image/svg+xml");
    const coordinate = (selector: string, attr: string) => Number(svg.querySelector(selector)!.getAttribute(attr));
    expect(plot.metadata).toMatchObject({ expression: "-x^2+4", parserVersion: 2, showNumbers: true });
    const leftRoot = coordinate('[data-grid-x="-2"]', "x1");
    const rightRoot = coordinate('[data-grid-x="2"]', "x1");
    const vertex = coordinate('[data-grid-y="4"]', "y1");
    const axis = coordinate('[data-grid-y="0"]', "y1");
    expect(rightRoot - leftRoot).toBeCloseTo(axis - vertex, 5);
    const path = svg.querySelector('[data-part="function"]')!.getAttribute("d");
    for (const [x, y] of [[leftRoot, axis], [rightRoot, axis], [(leftRoot + rightRoot) / 2, vertex]]) {
      expect(path).toContain(`${x.toFixed(2)} ${y.toFixed(2)}`);
    }
    expect(svg.querySelectorAll("[data-number-axis]")).toHaveLength(17);
    // Students need to be able to read the intercepts underneath a steep curve.
    expect(coordinate('[data-number-axis="x"][data-value="-2"]', "x")).toBeGreaterThan(leftRoot + 6);
    expect(coordinate('[data-number-axis="x"][data-value="2"]', "x")).toBeLessThan(rightRoot - 4);
    expect(coordinate('[data-number-axis="y"][data-value="4"]', "y")).toBeLessThan(vertex - 1);
    const hidden = createFunctionPlotAsset({ ...window, showGrid: false, showAxes: false, showNumbers: false });
    expect(hidden.asset.svg).not.toMatch(/data-(grid-|axis=|number-axis)/);
    expect(hidden.asset.svg).toContain(`d="${path}"`);
  });

  it("breaks the curve at poles between samples without losing steep continuous crossings", () => {
    const path = (expression: string) => {
      const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression });
      return new DOMParser().parseFromString(asset.svg, "image/svg+xml").querySelector('[data-part="function"]')!.getAttribute("d")!;
    };
    for (const expression of [
      "1/(40*x-1)", "1/(40*x-0.8)", "0.01*tan(x)", "(x-1/3)/abs(x-1/3)", "(x-0.01)/abs(x-0.01)",
      "1/(x-0.123)^(1/21)", "(x-0.123)^(1/21)+(x-0.123)/abs(x-0.123)",
    ]) {
      const curve = path(expression);
      expect(curve.match(/M /g)?.length, expression).toBeGreaterThan(1);
      expect(curve).not.toMatch(/NaN|Infinity/);
    }
    // A plateau jumping out of the window has no vertical tail to draw.
    for (const jump of ["10+10*(x-1/3)/abs(x-1/3)", "10+2*abs(x-1/3)/(x-1/3)"]) {
      const ys = path(jump).split(" ").filter((_, index) => index % 3 === 2);
      expect(new Set(ys).size).toBe(1);
    }
    // At x = 1/3 the rising branch ends at -9 2/3. The next branch
    // lies wholly above the window, even though every probe increases.
    const slopedJump = "x+10*(x-1/3)/abs(x-1/3)";
    for (const expression of [slopedJump, `-(${slopedJump})`]) {
      const ys = path(expression).split(" ").filter((_, index) => index % 3 === 2).map(Number);
      if (expression === slopedJump) expect(Math.min(...ys)).toBeCloseTo(476.67, 1);
      else expect(Math.max(...ys)).toBeCloseTo(51.33, 1);
    }
    const steepLine = path("1000*(x-0.025)");
    expect(steepLine.match(/M /g)).toHaveLength(1);
    expect(steepLine).toContain("L ");
  });

  it.each([
    ["ln(x)", -10], ["log(x)", -10], ["log(x)", -20], ["0.5*log(x)", -10], ["0.1*ln(x+1)", -10],
  ] as const)("traces %s down to the lower edge %s of the visible window", (expression, yMin) => {
    const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression, yMin, yMax: -yMin });
    const svg = new DOMParser().parseFromString(asset.svg, "image/svg+xml");
    const bottom = Number(svg.querySelector(`[data-grid-y="${yMin}"]`)!.getAttribute("y1"));
    const path = svg.querySelector('[data-part="function"]')!.getAttribute("d")!;
    expect(Number(path.split(" ")[2])).toBeCloseTo(bottom, 1);
    expect(path.match(/M /g)).toHaveLength(1);
  });

  it("moves tick numbers above a shallow graph running through the usual label row", () => {
    for (const expression of ["-0.5", "0.01*x - 0.5"]) {
      const { asset } = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression });
      const svg = new DOMParser().parseFromString(asset.svg, "image/svg+xml");
      const axis = Number(svg.querySelector('[data-grid-y="0"]')!.getAttribute("y1"));
      const numbers = svg.querySelectorAll('[data-number-axis="x"]');
      expect(numbers).toHaveLength(11);
      for (const number of numbers) expect(Number(number.getAttribute("y"))).toBeLessThan(axis);
    }
  });

  it("asks for a closer window instead of rendering unresolved oscillations as a horizontal line", () => {
    expect(() => createFunctionPlotAsset({
      ...DEFAULT_FUNCTION_PLOT, xMin: -50, xMax: 50, expression: "sin(8π×x)",
    })).toThrow(/smaller x range/);
  });

  it("plots deterministic linear, quadratic, trigonometric, and discontinuous functions", () => {
    for (const expression of ["2*x+1", "x^2-4", "sin(x)", "1/x"]) {
      const plot = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression });
      expect(plot.asset.dataUrl).toMatch(/^data:image\/svg\+xml;base64,/);
      expect(plot.asset.svg).toContain('data-part="function"');
      expect(plot.metadata.expression).toBe(expression);
      expect(plot.metadata.sampleCount).toBe(401);
      expect(plot.metadata).toMatchObject({ plotStrokeColor: "#2457d6", plotStrokeWidth: 2.8 });
    }
    const rationalPath = new DOMParser().parseFromString(createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: "1/x" }).asset.svg, "image/svg+xml").querySelector('[data-part="function"]')?.getAttribute("d") || "";
    expect((rationalPath.match(/M /g) || []).length).toBeGreaterThan(1);
    const source = createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: "cos(x)", showGrid: false });
    expect(createFunctionPlotAsset(functionPlotConfigurationFromMetadata({ ...source.metadata, schemaVersion: 1, kind: "function-plot", category: "graphs", naturalWidth: source.asset.width, naturalHeight: source.asset.height })).asset.svg).toBe(source.asset.svg);
  });

  it("rejects invalid ranges and functions with no visible finite samples", () => {
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, xMin: 5, xMax: 5 })).toThrow(/minimum/);
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, xMin: -100, xMax: 100 })).toThrow(/100 units/);
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, expression: "sqrt(-1)" })).toThrow(/no visible/);
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, xMin: 101, xMax: 103 })).toThrow(/100/);
    expect(() => createFunctionPlotAsset({ ...DEFAULT_FUNCTION_PLOT, yMin: 0, yMax: 1e-20 })).toThrow(/span/);
  });
});
