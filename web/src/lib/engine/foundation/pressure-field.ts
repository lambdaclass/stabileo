/**
 * The soil pressure under a rigid rectangular base that cannot pull the ground: a plane
 * q = a + b·x + c·y where it is positive and nothing where it would be negative, in equilibrium with
 * the axial load and the two moments about the base's centroid. With the resultant in the kern the
 * plane is the familiar linear distribution; outside it part of the base lifts and the plane is
 * found by Newton iteration on the contact area (a 60 × 60 grid of cells), or exactly
 * (`contact-plane.ts`) where only a narrow strip or a corner is left in contact. When the resultant
 * leaves the base there is no equilibrium and the base overturns.
 *
 * Local axes: x along B, y along L, origin at the centroid. Moments: My about y (it moves the
 * resultant along x, eB = My/N), Mx about x (along y, eL = Mx/N).
 */

import { contactPlane } from './contact-plane';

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
  /** The soil's force between two lines across `dir`, kN, where the contact is narrow and is read without a grid. */
  between?(dir: 'x' | 'y', lo: number, hi: number): number;
  /** The base's weight is taken off: below zero where the base lifts. */
  net?: true;
}

/** Past this share of a half side, or towards a corner, the contact is too narrow for the iteration's grid of cells. */
const NARROW = 0.9, CORNER = 1.5;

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
  const linear = (x: number, y: number) => lin.a + lin.b * x + lin.c * y;
  const corners = [linear(-B / 2, -L / 2), linear(B / 2, -L / 2), linear(B / 2, L / 2), linear(-B / 2, L / 2)];
  if (!(N > 0)) return { at: () => 0, qMax: 0, contact: 0, plane: { a: 0, b: 0, c: 0 }, eB, eL, overturns: false };
  if (Math.min(...corners) >= -1e-9) {
    return { at: (x, y) => Math.max(0, linear(x, y)), qMax: Math.max(...corners), contact: 1, plane: lin, eB, eL, overturns: false };
  }
  if (Math.abs(eB) >= B / 2 - 1e-9 || Math.abs(eL) >= L / 2 - 1e-9 ) {
    return { at: () => 0, qMax: Infinity, contact: 0, plane: lin, eB, eL, overturns: true };
  }
  const uB = Math.abs(eB) / (B / 2), uL = Math.abs(eL) / (L / 2);
  if (uB + uL >= CORNER || Math.max(uB, uL) > NARROW) {
    const f = contactPlane(B, L, N, eB, eL);
    if (!f) return { at: () => 0, qMax: Infinity, contact: 0, plane: lin, eB, eL, overturns: true };
    return { ...f, at: (x, y) => Math.max(0, f.plane.a + f.plane.b * x + f.plane.c * y), eB, eL, overturns: false };
  }
  // Newton on (a, b, c): the clamped plane's resultant must equal (N, My, Mx).
  const n = 60, dx = B / n, dy = L / n, dA = dx * dy;
  const xs = Array.from({ length: n }, (_, i) => -B / 2 + (i + 0.5) * dx), ys = Array.from({ length: n }, (_, j) => -L / 2 + (j + 0.5) * dy);
  let p = { ...lin };
  for (let it = 0; it < 80; it++) {
    let F0 = 0, F1 = 0, F2 = 0;
    // Each contact cell adds [1, x, y]ᵀ[1, x, y] dA. Accumulate the upper triangle
    // in cell order and mirror it only when a Newton step is needed.
    let j00 = 0, j01 = 0, j02 = 0, j11 = 0, j12 = 0, j22 = 0;
    for (const x of xs) for (const y of ys) {
      const q = p.a + p.b * x + p.c * y;
      if (q <= 0) continue;
      F0 += q * dA; F1 += q * x * dA; F2 += q * y * dA;
      j00 += dA; j01 += x * dA; j02 += y * dA;
      j11 += x * x * dA; j12 += x * y * dA; j22 += y * y * dA;
    }
    const R = [F0 - N, F1 - My, F2 - Mx];
    if (Math.abs(R[0]!) < 1e-6 * N && Math.abs(R[1]!) < 1e-6 * N * B && Math.abs(R[2]!) < 1e-6 * N * L) break;
    const J = [[j00, j01, j02], [j01, j11, j12], [j02, j12, j22]];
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
