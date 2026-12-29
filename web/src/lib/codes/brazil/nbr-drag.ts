/** Ca of NBR 6123:2023 Figura 4, low-turbulence wind, read off the chart as CBCA's 2026 wind manual redraws it. */
const PLAN = [0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1, 1.25, 1.5, 2, 3, 4];
const TABLE: ReadonlyArray<readonly [number, readonly number[]]> = [
  [0.5, [0.7, 0.7, 0.71, 0.77, 0.83, 0.9, 0.95, 1.02, 1.08, 1.12, 1.16, 1.22, 1.27]],
  [0.75, [0.7, 0.7, 0.75, 0.81, 0.89, 0.95, 1, 1.08, 1.14, 1.18, 1.22, 1.27, 1.3]],
  [1, [0.7, 0.71, 0.78, 0.85, 0.93, 1, 1.05, 1.13, 1.19, 1.23, 1.27, 1.31, 1.33]],
  [1.5, [0.7, 0.74, 0.82, 0.9, 0.98, 1.05, 1.11, 1.2, 1.25, 1.29, 1.33, 1.37, 1.38]],
  [2, [0.72, 0.76, 0.85, 0.94, 1.02, 1.1, 1.16, 1.24, 1.3, 1.34, 1.37, 1.4, 1.42]],
  [3, [0.75, 0.79, 0.89, 0.99, 1.09, 1.16, 1.23, 1.32, 1.37, 1.4, 1.43, 1.46, 1.47]],
  [4, [0.77, 0.81, 0.92, 1.02, 1.13, 1.21, 1.29, 1.37, 1.42, 1.44, 1.48, 1.51, 1.52]],
  [6, [0.79, 0.85, 0.97, 1.09, 1.19, 1.3, 1.37, 1.44, 1.49, 1.52, 1.58, 1.6, 1.6]],
  [8, [0.81, 0.87, 1, 1.13, 1.25, 1.37, 1.42, 1.49, 1.57, 1.62, 1.67, 1.68, 1.66]],
  [10, [0.83, 0.89, 1.04, 1.17, 1.3, 1.41, 1.46, 1.56, 1.64, 1.7, 1.74, 1.74, 1.72]],
  [15, [0.88, 0.95, 1.1, 1.25, 1.41, 1.48, 1.56, 1.69, 1.79, 1.84, 1.88, 1.87, 1.82]],
  [20, [0.91, 1, 1.15, 1.31, 1.45, 1.54, 1.63, 1.78, 1.88, 1.93, 1.97, 1.96, 1.91]],
  [30, [0.97, 1.06, 1.24, 1.41, 1.53, 1.64, 1.75, 1.9, 2.02, 2.06, 2.09, 2.08, 2.03]],
  [40, [1.01, 1.1, 1.3, 1.46, 1.59, 1.72, 1.8, 1.98, 2.08, 2.15, 2.19, 2.15, 2.1]],
];

function locate(xs: readonly number[], x: number): [number, number] {
  let i = 0;
  while (i < xs.length - 2 && x > xs[i + 1]!) i++;
  return [i, Math.log(x / xs[i]!) / Math.log(xs[i + 1]! / xs[i]!)];
}

/** Ca for a face `across` wide on a building `along` deep, or null where the chart does not reach. */
export function dragCoefficient(h: number, across: number, along: number): number | null {
  if (!(h > 0 && across > 0 && along > 0)) return null;
  const slender = h / across, plan = across / along, tol = 1e-9;
  if (slender < 0.5 - tol || slender > 40 + tol || plan < 0.25 - tol || plan > 4 + tol) return null;
  const [i, t] = locate(TABLE.map((r) => r[0]), slender), [j, u] = locate(PLAN, plan);
  const at = (row: number) => TABLE[row]![1][j]! * (1 - u) + TABLE[row]![1][j + 1]! * u;
  return at(i) * (1 - t) + at(i + 1) * t;
}
