/**
 * The soil pressure under a rigid rectangular base that cannot pull the ground: a plane
 * q = a + b·x + c·y where it is positive and nothing where it would be negative, in equilibrium with
 * the axial load and the two moments about the base's centroid. With the resultant in the kern the
 * plane is the familiar linear distribution; outside it part of the base lifts and the plane is
 * found by Newton iteration on the contact area (a 60 × 60 grid of cells), or in closed form where
 * only a small corner or a narrow strip along an edge is left in contact. When the resultant leaves
 * the base there is no equilibrium and the base overturns.
 *
 * Local axes: x along B, y along L, origin at the centroid. Moments: My about y (it moves the
 * resultant along x, eB = My/N), Mx about x (along y, eL = Mx/N).
 */

export interface PressureField {
  /** Pressure at a point, kPa (0 where the base has lifted). */
  at(x: number, y: number): number;
  qMax: number;
  /** Share of the base in contact, 0 to 1. */
  contact: number;
  /** The plane where it is in contact. */
  plane: { a: number; b: number; c: number };
  /** Resultant offsets, m. */
  eB: number; eL: number;
  overturns: boolean;
  /** The soil's force between two lines across `dir`, kN, where it is known without a grid: a corner's contact can be narrower than any. */
  between?(dir: 'x' | 'y', lo: number, hi: number): number;
  /** The base's weight is taken off: below zero where the base lifts. */
  net?: true;
}

/** Contact on a corner triangle alone, its resultant a quarter of each leg in from the corner: what is left where the load stands out past a quarter of both sides. */
function cornerField(B: number, L: number, N: number, eB: number, eL: number): PressureField {
  const a = 4 * (B / 2 - Math.abs(eB)), b = 4 * (L / 2 - Math.abs(eL)), qMax = (6 * N) / (a * b);
  const plane = { a: qMax * (1 - B / 2 / a - L / 2 / b), b: (Math.sign(eB) * qMax) / a, c: (Math.sign(eL) * qMax) / b };
  const inward = (dir: 'x' | 'y', s: number) => { const [half, sign, leg] = dir === 'x' ? [B / 2, Math.sign(eB), a] : [L / 2, Math.sign(eL), b]; return Math.min(1, Math.max(0, (half - sign * s) / leg)); };
  const between = (dir: 'x' | 'y', lo: number, hi: number) => N * Math.abs((1 - inward(dir, lo)) ** 3 - (1 - inward(dir, hi)) ** 3);
  return { at: (x, y) => Math.max(0, plane.a + plane.b * x + plane.c * y), qMax, contact: (a * b) / 2 / (B * L), plane, eB, eL, overturns: false, between };
}

/** Past this share of the half side the strip in contact is too narrow for the iteration's grid. */
const NARROW = 0.9;

/** Contact on a strip along one edge, three times as wide as the resultant stands in from it: a load with a moment about one axis alone, close to that edge. */
function edgeField(B: number, L: number, N: number, eB: number, eL: number): PressureField {
  const along = Math.abs(eB) > 0 ? 'x' : 'y', [half, e, W] = along === 'x' ? [B / 2, eB, L] : [L / 2, eL, B];
  const sign = Math.sign(e), wide = 3 * (half - Math.abs(e)), qMax = (2 * N) / (wide * W), slope = (sign * qMax) / wide;
  const plane = { a: qMax * (1 - half / wide), b: along === 'x' ? slope : 0, c: along === 'y' ? slope : 0 };
  const inward = (s: number) => Math.min(1, Math.max(0, (half - sign * s) / wide));
  const between = (dir: 'x' | 'y', lo: number, hi: number) => (dir === along ? N * Math.abs((1 - inward(lo)) ** 2 - (1 - inward(hi)) ** 2) : (N * (hi - lo)) / W);
  return { at: (x, y) => Math.max(0, plane.a + plane.b * x + plane.c * y), qMax, contact: wide / (2 * half), plane, eB, eL, overturns: false, between };
}

/** The moments a weight off the base's middle gives about it, in the field's axes. */
export interface WeightMoments { my: number; mx: number }
const AT_MIDDLE: WeightMoments = { my: 0, mx: 0 };

/**
 * The pressure, net of the base's own weight, that a factored load leaves under it. The load alone gives it
 * while its resultant stays on the base; past the edge the base is held down by `held` kN of weight, its
 * moments `off` about the middle, and the pressure is that of both less the straight-line pressure of the
 * weight, so it answers the load alone. Overturns where not even the weight holds it.
 */
export function netField(B: number, L: number, N: number, My: number, Mx: number, held: number, off: WeightMoments = AT_MIDDLE): PressureField {
  const own = pressureField(B, L, N, My, Mx);
  if (N > 0 && !own.overturns) return own;
  const both = pressureField(B, L, N + held, My + off.my, Mx + off.mx);
  if (!(N + held > 0) || both.overturns) return { ...both, at: () => 0, qMax: Infinity, overturns: true };
  const w = (x: number, y: number) => held / (B * L) + (12 * off.my * x) / (L * B ** 3) + (12 * off.mx * y) / (B * L ** 3);
  const at = (x: number, y: number) => both.at(x, y) - w(x, y);
  return {
    ...both, at, net: true, qMax: Math.max(...[-1, 1].flatMap((u) => [-1, 1].map((v) => at((u * B) / 2, (v * L) / 2)))),
    ...(both.between ? { between: (dir: 'x' | 'y', lo: number, hi: number) => { const m = (lo + hi) / 2; return both.between!(dir, lo, hi) - (hi - lo) * (dir === 'x' ? L * w(m, 0) : B * w(0, m)); } } : {}),
  };
}

/** Below this share of its half side a resultant keeps the whole base in contact, and the pressure is one straight line whatever holds it. */
export const SEATED = 1 / 3;

/**
 * A strip of a rigid base, `W` along the pressure and `width` across it. On its own while its load stays on it,
 * then with its weight; where the base leans less than the strip would, the strip leans with it, held down by
 * the strips beside it. `lean` is where the base's own resultant falls, of its half side; null where it overturns.
 */
export function stripField(W: number, width: number, N: number, M: number, weight: number, lean: number | null): PressureField {
  const own = netField(W, width, N, M, 0, weight);
  if ((N > 0 && !own.net && !own.overturns) || lean === null) return own;
  const leaning = Math.abs(M) / (Math.min(LEAN_MOST, Math.max(SEATED, lean)) * (W / 2));
  return netField(W, width, N, M, 0, Math.max(weight, leaning - N, 1e-6 * Math.abs(N) - N));
}
/** Just inside the edge, where a base that stands by less than the reading's own tolerance is read. */
const LEAN_MOST = 1 - 1e-6;

export function pressureField(B: number, L: number, N: number, My: number, Mx: number): PressureField {
  const eB = N > 0 ? My / N : 0, eL = N > 0 ? Mx / N : 0;
  const lin = { a: N / (B * L), b: (12 * My) / (L * B ** 3), c: (12 * Mx) / (B * L ** 3) };
  const plane0 = (p: typeof lin) => (x: number, y: number) => p.a + p.b * x + p.c * y;
  const corners = [[-B / 2, -L / 2], [B / 2, -L / 2], [B / 2, L / 2], [-B / 2, L / 2]].map(([x, y]) => plane0(lin)(x!, y!));
  if (!(N > 0)) return { at: () => 0, qMax: 0, contact: 0, plane: { a: 0, b: 0, c: 0 }, eB, eL, overturns: false };
  if (Math.min(...corners) >= -1e-9) {
    return { at: (x, y) => Math.max(0, plane0(lin)(x, y)), qMax: Math.max(...corners), contact: 1, plane: lin, eB, eL, overturns: false };
  }
  if (Math.abs(eB) >= B / 2 - 1e-9 || Math.abs(eL) >= L / 2 - 1e-9 ) {
    return { at: () => 0, qMax: Infinity, contact: 0, plane: lin, eB, eL, overturns: true };
  }
  if (Math.abs(eB) / (B / 2) + Math.abs(eL) / (L / 2) >= 1.5) return cornerField(B, L, N, eB, eL);
  if (Math.min(Math.abs(eB) / B, Math.abs(eL) / L) < 1e-12 && Math.max(Math.abs(eB) / (B / 2), Math.abs(eL) / (L / 2)) > NARROW) return edgeField(B, L, N, Math.abs(eB) / B < 1e-12 ? 0 : eB, Math.abs(eL) / L < 1e-12 ? 0 : eL);
  // Newton on (a, b, c): the clamped plane's resultant must equal (N, My, Mx).
  const n = 60, dx = B / n, dy = L / n, dA = dx * dy;
  const xs = Array.from({ length: n }, (_, i) => -B / 2 + (i + 0.5) * dx), ys = Array.from({ length: n }, (_, j) => -L / 2 + (j + 0.5) * dy);
  let p = { ...lin };
  for (let it = 0; it < 80; it++) {
    let F0 = 0, F1 = 0, F2 = 0;
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (const x of xs) for (const y of ys) {
      const q = p.a + p.b * x + p.c * y;
      if (q <= 0) continue;
      F0 += q * dA; F1 += q * x * dA; F2 += q * y * dA;
      const v = [1, x, y];
      for (let r = 0; r < 3; r++) for (let s = 0; s < 3; s++) J[r]![s]! += v[r]! * v[s]! * dA;
    }
    const R = [F0 - N, F1 - My, F2 - Mx];
    if (Math.abs(R[0]!) < 1e-6 * N && Math.abs(R[1]!) < 1e-6 * N * B && Math.abs(R[2]!) < 1e-6 * N * L) break;
    const d = solve3(J, R.map((v) => -v));
    if (!d) break;
    p = { a: p.a + d[0]!, b: p.b + d[1]!, c: p.c + d[2]! };
  }
  let qMax = 0, inContact = 0;
  for (const x of xs) for (const y of ys) { const q = p.a + p.b * x + p.c * y; if (q > 0) { inContact++; qMax = Math.max(qMax, q); } }
  for (const [x, y] of [[-B / 2, -L / 2], [B / 2, -L / 2], [B / 2, L / 2], [-B / 2, L / 2]]) qMax = Math.max(qMax, p.a + p.b * x! + p.c * y!);
  const fin = p;
  return { at: (x, y) => Math.max(0, fin.a + fin.b * x + fin.c * y), qMax, contact: inContact / (n * n), plane: fin, eB, eL, overturns: false };
}

function solve3(A: number[][], b: number[]): number[] | null {
  const m = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < 3; c++) {
    let piv = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[piv]![c]!)) piv = r;
    if (Math.abs(m[piv]![c]!) < 1e-14) return null;
    [m[c], m[piv]] = [m[piv]!, m[c]!];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const f = m[r]![c]! / m[c]![c]!;
      for (let k = c; k < 4; k++) m[r]![k]! -= f * m[c]![k]!;
    }
  }
  return [m[0]![3]! / m[0]![0]!, m[1]![3]! / m[1]![1]!, m[2]![3]! / m[2]![2]!];
}
