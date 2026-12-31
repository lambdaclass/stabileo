import { heldStrip, netField, pressureField, type PressureField } from '../engine/foundation/pressure-field';
import { criticalGeometry, eccentricShear, type Side } from '../engine/detailing/punching-moment';
import { ALPHA_S, PHI_SHEAR, sqrtFcCapped, type ColumnPosition } from '../engine/detailing/punching-shear';
import type { FootingAction, FootingSoil } from './footing-types';

export const CONCRETE_WEIGHT = 25;
export const ASSUMED_FILL_WEIGHT = 18;
/** The share of the base that must stay in contact under service loads: under one-axis eccentricity, contact 3·(B/2 − e) = B/2 puts the resultant at e = B/3, past the middle third's B/6 where contact first opens. */
export const MIN_CONTACT = 0.5;

/** A footing's plan and where its column stands, m: the column centre at (xc, yc) from the centroid, b along X, h along Y. */
export const ceilTo = (v: number, step = 0.05): number => Math.ceil(v / step - 1e-9) * step;
export const r3 = (v: number): number => Math.round(v * 1000) / 1000;

export interface FootingPlan { B: number; L: number; xc: number; yc: number; b: number; h: number; /** What bears on the footing where it is less than b × h (a pier's section), m². */ area?: number }

export const centred = (a: Pick<FootingPlan, 'B' | 'L'>): FootingPlan => ({ B: a.B, L: a.L, xc: 0, yc: 0, b: 0, h: 0 });

/** The longer cantilever past a column's faces across a strip W wide, m, axes from the strip's centre line. */
export const cantileverAcross = (p: { x: number; y: number; b: number; h: number }, across: 'x' | 'y', W: number): number => {
  const s = across === 'x' ? p.x : p.y, half = (across === 'x' ? p.b : p.h) / 2;
  return Math.max(W / 2 - (s + half), s - half + W / 2, 0);
};

/** The soil's push inside a rectangle of the plan, kN. */
/** Either sense punches: a column loaded less than the soil or piles inside its perimeter is punched upward. */
export const punchingShear = (N: number, inside: number): number => Math.abs(N - inside);

export function soilInside(f: PressureField, r: { x0: number; x1: number; y0: number; y1: number }): number {
  const n = 12, w = r.x1 - r.x0, l = r.y1 - r.y0;
  if (!(w > 0) || !(l > 0)) return 0;
  let q = 0;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) q += f.at(r.x0 + ((i + 0.5) * w) / n, r.y0 + ((j + 0.5) * l) / n);
  return (q / (n * n)) * w * l;
}

/** vc of Table 22.6.5.2 with λs = 1 (§13.2.6.2(b)), MPa. */
export const plainPunchingVc = (fc: number, beta: number, alphaS: number, d: number, bo: number): number =>
  Math.min(0.33, 0.17 * (1 + 2 / beta), 0.083 * (2 + (alphaS * d) / bo)) * sqrtFcCapped(fc);

/** αs of Table 22.6.5.2 for a critical section of this many sides. */
export const alphaOfSides = (sides: number): number => (sides >= 4 ? 40 : sides === 3 ? 30 : 20);

/**
 * The resultant on the base of an action given at the support node, `lever` above the base, as
 * pressure-field moments: `my` moves the resultant along +X and `mx` along +Y.
 */
export function atBase(a: Pick<FootingAction, 'N' | 'Mx' | 'My' | 'Vx' | 'Vy'>, p: Pick<FootingPlan, 'xc' | 'yc'>, lever: number, extra = 0): { N: number; my: number; mx: number } {
  const MyBase = a.My + lever * a.Vx + a.N * p.xc;
  const MxBase = a.Mx - lever * a.Vy - a.N * p.yc;
  return { N: a.N + extra, my: MyBase, mx: -MxBase };
}

export function fieldOf(p: FootingPlan, a: FootingAction, lever: number, extra = 0): PressureField {
  const r = atBase(a, p, lever, extra);
  return pressureField(p.B, p.L, r.N, r.my, r.mx);
}

/** The pressure a factored combination leaves under the base, held down past its edge by `held` kN of the base and its fill (`netField`). */
export function factoredField(p: FootingPlan, a: FootingAction, lever: number, held: number): PressureField {
  const r = atBase(a, p, lever);
  return netField(p.B, p.L, r.N, r.my, r.mx, held);
}

const GRID = 48;

export interface Strips { lo: number; du: number; centres: number[]; force: number[] }

/** The field summed in strips across `dir`, each strip's resultant at its centre. */
export function strips(f: PressureField, p: Pick<FootingPlan, 'B' | 'L'>, dir: 'x' | 'y'): Strips {
  const [S, W] = dir === 'x' ? [p.B, p.L] : [p.L, p.B];
  const du = S / GRID, dw = W / GRID;
  const centres = Array.from({ length: GRID }, (_, i) => -S / 2 + (i + 0.5) * du);
  const ws = Array.from({ length: GRID }, (_, j) => -W / 2 + (j + 0.5) * dw);
  const force = centres.map((u) => ws.reduce((s, w) => s + (dir === 'x' ? f.at(u, w) : f.at(w, u)) * du * dw, 0));
  return { lo: -S / 2, du, centres, force };
}

/** The soil's resultant on one side of the section at `s` (toward +u when `side` is 1) and its moment about it. */
export function beyond(st: Strips, s: number, side: 1 | -1): { V: number; M: number } {
  let V = 0, M = 0;
  st.centres.forEach((u, i) => {
    const a = u - st.du / 2, b = u + st.du / 2;
    const [x0, x1] = side === 1 ? [Math.max(a, s), b] : [a, Math.min(b, s)];
    if (x1 <= x0) return;
    const F = (st.force[i]! * (x1 - x0)) / st.du;
    V += F;
    M += F * Math.abs((x0 + x1) / 2 - s);
  });
  return { V, M };
}

export interface FaceReading { mu: number; vu: number; atFace: 1 | -1 | 0; cantilevers: [number, number] }

/** §13.2.6.6 and §13.2.7: the moment at each column face and the one-way shear at d beyond it, the larger of the two sides. */
export function faceReading(f: PressureField, p: FootingPlan, dir: 'x' | 'y', d: number): FaceReading {
  const st = strips(f, p, dir);
  const S = dir === 'x' ? p.B : p.L, c = dir === 'x' ? p.xc : p.yc, half = (dir === 'x' ? p.b : p.h) / 2;
  const faces: Array<[1 | -1, number]> = [[1, c + half], [-1, c - half]];
  let mu = 0, vu = 0, atFace: 1 | -1 | 0 = 0;
  for (const [side, s] of faces) {
    if (side * s >= S / 2 - 1e-6) continue;
    const m = beyond(st, s, side).M;
    if (m > mu) { mu = m; atFace = side; }
    const sv = s + side * d;
    if (side * sv < S / 2 - 1e-6) vu = Math.max(vu, beyond(st, sv, side).V);
  }
  return { mu, vu, atFace, cantilevers: [Math.max(0, S / 2 - (c + half)), Math.max(0, c - half + S / 2)] };
}

export type Rect = { x0: number; x1: number; y0: number; y1: number };

export const columnRect = (p: FootingPlan): Rect => ({ x0: p.xc - p.b / 2, x1: p.xc + p.b / 2, y0: p.yc - p.h / 2, y1: p.yc + p.h / 2 });
export const grow = (r: Rect, a: number): Rect => ({ x0: r.x0 - a, x1: r.x1 + a, y0: r.y0 - a, y1: r.y1 + a });
export const clip = (r: Rect, X: number, Y: number): Rect => ({ x0: Math.max(r.x0, -X), x1: Math.min(r.x1, X), y0: Math.max(r.y0, -Y), y1: Math.min(r.y1, Y) });

/** A rectangle's sides as a critical section inside the plan less `inset`: a side at or past an edge is left out, the others cut at the edges. */
export function sidesIn(r: Rect, B: number, L: number, inset = 0): Side[] {
  const X = B / 2 - inset, Y = L / 2 - inset;
  const c = clip(r, X, Y);
  if (c.x1 - c.x0 < 1e-9 || c.y1 - c.y0 < 1e-9) return [];
  const out: Side[] = [];
  if (r.y0 > -Y + 1e-6) out.push({ x0: c.x0, y0: r.y0, x1: c.x1, y1: r.y0 });
  if (r.y1 < Y - 1e-6) out.push({ x0: c.x0, y0: r.y1, x1: c.x1, y1: r.y1 });
  if (r.x0 > -X + 1e-6) out.push({ x0: r.x0, y0: c.y0, x1: r.x0, y1: c.y1 });
  if (r.x1 < X - 1e-6) out.push({ x0: r.x1, y0: c.y0, x1: r.x1, y1: c.y1 });
  return out;
}

export interface FootingPunching { vu: number; Vu: number; phiVc: number; vc: number; utilization: number; bo: number; beta: number; position: ColumnPosition; sectionChecked: boolean }

/**
 * Two-way shear at d/2 from the column (§22.6.4.1): the column load less the soil inside the
 * perimeter, its moments by eccentric shear (§8.4.4.2), vc of Table 22.6.5.2 with λs = 1
 * (§13.2.6.2(b)). A face within d/2 of an edge cuts the perimeter there.
 */
const SIDES_OF: Record<ColumnPosition, number> = { interior: 4, edge: 3, corner: 2 };

export function footingPunching(f: PressureField, p: FootingPlan, d: number, a: FootingAction, stub: number, fc: number): FootingPunching {
  const nearX = Math.min(p.B / 2 - (p.xc + p.b / 2), p.xc - p.b / 2 + p.B / 2) <= d / 2 + 1e-6;
  const nearY = Math.min(p.L / 2 - (p.yc + p.h / 2), p.yc - p.h / 2 + p.L / 2) <= d / 2 + 1e-6;
  const position: ColumnPosition = nearX && nearY ? 'corner' : nearX || nearY ? 'edge' : 'interior';
  const edgeAxis = nearX ? 'x' as const : 'y' as const;
  const g = criticalGeometry(p.b, p.h, d, position, edgeAxis);
  const inside = soilInside(f, { x0: Math.max(-p.B / 2, p.xc - (p.b + d) / 2), x1: Math.min(p.B / 2, p.xc + (p.b + d) / 2), y0: Math.max(-p.L / 2, p.yc - (p.h + d) / 2), y1: Math.min(p.L / 2, p.yc + (p.h + d) / 2) });
  const Vu = punchingShear(a.N, inside);
  const ecc = eccentricShear({ b: p.b, h: p.h, d, position, edgeAxis, Vu, Mx: a.Mx - stub * a.Vy, My: a.My + stub * a.Vx });
  const beta = Math.max(p.b, p.h) / Math.max(1e-9, Math.min(p.b, p.h));
  const vc = plainPunchingVc(fc, beta, ALPHA_S[position], d, g.bo);
  const phiVc = PHI_SHEAR * vc;
  const laid = sidesIn(grow(columnRect(p), d / 2), p.B, p.L);
  const sectionChecked = laid.length === SIDES_OF[position] && Math.abs(laid.reduce((t, s) => t + Math.hypot(s.x1 - s.x0, s.y1 - s.y0), 0) - g.bo) <= 1e-6;
  return { vu: ecc.vu, Vu, phiVc, vc, utilization: ecc.vu / phiVc, bo: g.bo, beta, position, sectionChecked };
}

/** §22.8.3: φ·0,85·f'c·A1, times √(A2/A1) ≤ 2 on the footing, A2 the largest area like the column's and concentric with it that the top holds. */
export function bearingStrength(p: FootingPlan, fcColumn: number, fcFooting: number): { column: number; footing: number; root: number } {
  const A1 = p.area ?? p.b * p.h;
  const k = Math.max(1, Math.min((p.B / 2 - Math.abs(p.xc)) / (p.b / 2), (p.L / 2 - Math.abs(p.yc)) / (p.h / 2)));
  const root = Math.min(2, k);
  return { column: 0.65 * 0.85 * fcColumn * A1 * 1000, footing: 0.65 * 0.85 * fcFooting * A1 * root * 1000, root };
}

export interface ServiceBearing { qMax: number; qMin: number; qMean: number; contact: number; ex: number; ey: number; overturns: boolean; weight: number; /** The least contact the soil's code sets, else `MIN_CONTACT`. */ least?: number }

/** The service pressure under the base, kPa: the column's gravity loads and the weight of the footing and of the fill over it. */
export function serviceBearing(p: FootingPlan, a: FootingAction, h: number, lever: number, fillWeight: number, soil?: Pick<FootingSoil, 'leastContact'> | null): ServiceBearing {
  const weight = baseWeight(p.B, p.L, h, lever, fillWeight);
  const f = fieldOf(p, a, lever, weight);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => f.plane.a + f.plane.b * (u! * p.B) / 2 + f.plane.c * (v! * p.L) / 2);
  return { qMax: f.qMax, qMin: Math.max(0, Math.min(...corners)), qMean: (a.N + weight) / (p.B * p.L), contact: f.contact, ex: f.eB, ey: f.eL, overturns: f.overturns, weight, ...(soil?.leastContact ? { least: soil.leastContact.share } : {}) };
}

export const bearingUse = (s: ServiceBearing, allowable: number, edgeFactor: number): number =>
  s.overturns || !(allowable > 0) || !Number.isFinite(allowable) ? Infinity : Math.max(s.qMean / allowable, s.qMax / (edgeFactor * allowable));

export const edgeFactorOf = (soil: Pick<FootingSoil, 'edgeFactor'> | null | undefined): number => (soil?.edgeFactor && soil.edgeFactor > 1 ? soil.edgeFactor : 1);

export const touches = (s: Pick<ServiceBearing, 'overturns' | 'contact' | 'least'>): boolean => !s.overturns && s.contact >= (s.least ?? MIN_CONTACT) - 1e-9;

export const bearingHolds = (s: ServiceBearing, allowable: number, edgeFactor: number): boolean =>
  touches(s) && bearingUse(s, allowable, edgeFactor) <= 1 + 1e-9;

/** A service bearing read against the soil's allowable pressure; failing where the soil states none. */
export function bearingReading(s: ServiceBearing, soil: Pick<FootingSoil, 'allowable' | 'edgeFactor'> | null | undefined): ServiceBearing & { allowable: number | null; edgeFactor: number; use: number; ok: boolean } {
  const allowable = soil?.allowable ?? null, k = edgeFactorOf(soil);
  return { ...s, allowable, edgeFactor: k, use: bearingUse(s, allowable ?? 0, k), ok: allowable ? bearingHolds(s, allowable, k) : false };
}

/** The share of a base's own weight, and of the fill over it, counted to hold it down where the combination gives no dead-load factor: the 0,9 the combinations give the dead load. */
export const UPLIFT_WEIGHT_FACTOR = 0.9;

export interface UpliftReading { combo: string; N: number; weight: number; factor: number }

/** The combination that pulls the base up the most past its weight at that combination's least dead-load factor; a combination without an axial force counts as one, so it never passes. */
export function upliftOf(combos: readonly { combo: string; N: number; dead?: { least: number } }[], weight: number): UpliftReading | null {
  let worst: UpliftReading | null = null;
  const margin = (u: UpliftReading) => (Number.isFinite(u.N) ? -u.N - u.factor * u.weight : Infinity);
  for (const k of combos) {
    if (k.N > 0) continue;
    const u = { combo: k.combo, N: k.N, weight, factor: k.dead?.least ?? UPLIFT_WEIGHT_FACTOR };
    if (!worst || margin(u) > margin(worst)) worst = u;
  }
  return worst;
}

export const upliftHolds = (u: UpliftReading): boolean => Number.isFinite(u.N) && -u.N <= u.factor * u.weight + 1e-9;

/** Where a factored combination's resultant falls with the base's weight holding it down, m from its middle, against the half sides; `ratio` over 1 leaves the base. */
export interface StandingReading { combo: string; ex: number; ey: number; halfX: number; halfY: number; weight: number; factor: number; ratio: number }

export const heldWeight = (k: Pick<FootingAction, 'dead'>, weight: number): number => (k.dead?.least ?? UPLIFT_WEIGHT_FACTOR) * weight;

/** One combination's resultant on the base: null while its own load keeps it there, or where the weight does not even hold its pull (`upliftOf`). */
export function standingOf(p: FootingPlan, a: FootingAction, lever: number, weight: number): StandingReading | null {
  const r = atBase(a, p, lever), halfX = p.B / 2, halfY = p.L / 2;
  const use = (N: number) => Math.max(Math.abs(r.my / N) / halfX, Math.abs(r.mx / N) / halfY);
  if (!Number.isFinite(r.N) || (r.N > 0 && use(r.N) < 1 - 1e-9)) return null;
  const N = r.N + heldWeight(a, weight);
  if (!(N > 0) || !(Math.abs(r.my) + Math.abs(r.mx) > 1e-9)) return null;
  return { combo: a.combo, ex: Math.abs(r.my / N), ey: Math.abs(r.mx / N), halfX, halfY, weight, factor: a.dead?.least ?? UPLIFT_WEIGHT_FACTOR, ratio: use(N) };
}

export const worstStanding = (all: ReadonlyArray<StandingReading | null>): StandingReading | null =>
  all.reduce<StandingReading | null>((w, k) => (k && (!w || k.ratio > w.ratio) ? k : w), null);

export const stands = (s: StandingReading | null): boolean => !s || s.ratio < 1 - 1e-9;

/** The side a base that does not stand has to grow. */
export const shortSide = (s: StandingReading): 'x' | 'y' => (s.ex / s.halfX >= s.ey / s.halfY ? 'x' : 'y');

export const baseWeight = (B: number, L: number, h: number, lever: number, fillWeight: number): number =>
  (CONCRETE_WEIGHT * h + fillWeight * Math.max(0, lever - h)) * B * L;

/**
 * The sections where a beam's moment can peak: the samples, each break (with both sides of a couple
 * applied at it, as `s > axis`), and every section between two of them where the shear changes sign.
 */
export function sections(samples: readonly number[], breaks: readonly number[], V: (s: number) => number): number[] {
  const xs = [...samples, ...breaks.flatMap((b) => [b, b + 1e-10])].sort((a, b) => a - b);
  const out = [...xs];
  for (let i = 1; i < xs.length; i++) {
    let a = xs[i - 1]!, b = xs[i]!, va = V(a);
    if (b - a < 1e-12 || va * V(b) >= 0) continue;
    for (let k = 0; k < 60; k++) {
      const m = (a + b) / 2, vm = V(m);
      if (va * vm <= 0) b = m; else { a = m; va = vm; }
    }
    out.push((a + b) / 2);
  }
  return out;
}

/**
 * A column's band across a footing W wide: its soil carries the column's N and Mt (about the footing's
 * centre line, moving the resultant toward +t), linear and lost where it would pull. The moment at each
 * face of the column (centred at `at`, `half` wide each side) and the shear at `d` past it, the larger side.
 * A band whose resultant leaves it is held by the rest of a base that `standsWhole` (`heldStrip`).
 */
export function bandAcross(N: number, Mt: number, W: number, at: number, half: number, d: number, standsWhole: boolean): { mu: number; vu: number } {
  if (!(W > 0) || !(Math.abs(N) + Math.abs(Mt) > 1e-9)) return { mu: 0, vu: 0 };
  const own = pressureField(W, 1, N, Mt, 0);
  if ((!(N > 0) || own.overturns) && !standsWhole) return { mu: 0, vu: 0 };
  const f = N > 0 && !own.overturns ? own : heldStrip(W, N, Mt);
  const past = (s: number, side: 1 | -1, arm: boolean) => {
    const end = side * W / 2, n = 400, h = (end - s) / n;
    let sum = 0;
    for (let k = 0; k <= n; k++) {
      const t = s + k * h, w = k === 0 || k === n ? 1 : k % 2 ? 4 : 2;
      sum += w * f.at(t, 0) * (arm ? Math.abs(t - s) : 1);
    }
    return side * sum * h / 3;
  };
  let mu = 0, vu = 0;
  for (const side of [-1, 1] as const) {
    const face = at + side * half;
    if (Math.abs(face) < W / 2) mu = Math.max(mu, past(face, side, true));
    const cut = face + side * d;
    if (Math.abs(cut) < W / 2) vu = Math.max(vu, Math.abs(past(cut, side, false)));
  }
  return { mu, vu };
}

/** A column's moment across a footing about its centre line, as `bandAcross` takes it: its load (plus `extra` at the column) at `t` and its own moment and base shear across. */
export const transverseMoment = (a: Pick<FootingAction, 'N' | 'Mx' | 'My' | 'Vx' | 'Vy'>, t: number, cross: 'x' | 'y', lever: number, extra = 0): number =>
  (a.N + extra) * t + (cross === 'x' ? a.My + lever * a.Vx : -(a.Mx - lever * a.Vy));
