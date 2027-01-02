import { netField, pressureField, stripField, type PressureField, type WeightMoments } from '../engine/foundation/pressure-field';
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

/** Either sense punches: a column loaded less than the soil or piles inside its perimeter is punched upward. */
export const punchingShear = (N: number, inside: number): number => Math.abs(N - inside);

/** A force across the plan, kN, and its moments about the plan's middle, kN·m: how far towards +x and towards +y it acts, times it. */
export interface PlanForce { N: number; x: number; y: number }

/** The soil's push inside a rectangle of the plan. */
export function soilOn(f: PressureField, r: { x0: number; x1: number; y0: number; y1: number }): PlanForce {
  const n = 12, w = r.x1 - r.x0, l = r.y1 - r.y0, out = { N: 0, x: 0, y: 0 };
  if (!(w > 0) || !(l > 0)) return out;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const x = r.x0 + ((i + 0.5) * w) / n, y = r.y0 + ((j + 0.5) * l) / n, q = f.at(x, y);
    out.N += q; out.x += q * x; out.y += q * y;
  }
  const cell = (w * l) / (n * n);
  return { N: out.N * cell, x: out.x * cell, y: out.y * cell };
}

/**
 * What punches the section around a column, `stub` below its node: the column's force less what
 * pushes up inside, in the sense that punches, with its moments about the plan's middle, and the
 * column's `own` moments. `held` where a strap beam crosses the
 * section and takes part of the moment: the statics of column and soil do not close there.
 */
export interface Punch extends PlanForce { at: { x: number; y: number }; own: { x: number; y: number }; held: boolean }

export function punched(a: Pick<FootingAction, 'N' | 'Mx' | 'My' | 'Vx' | 'Vy'>, stub: number, at: { x: number; y: number }, inside: PlanForce, held: boolean): Punch {
  const N = a.N - inside.N, sense = N < 0 ? -1 : 1, own = { x: a.My + stub * a.Vx, y: stub * a.Vy - a.Mx };
  return { N: sense * N, x: sense * (own.x + a.N * at.x - inside.x), y: sense * (own.y + a.N * at.y - inside.y), at, own, held };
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

/** What holds a base down: its weight and its fill's, kN, and the moments about the middle of what stands off it. */
export interface BaseWeight extends WeightMoments { N: number }
export const centredWeight = (N: number): BaseWeight => ({ N, my: 0, mx: 0 });

/** The pressure a factored combination leaves under the base, held down past its edge by the weight it counts (`netField`). */
export function factoredField(p: FootingPlan, a: FootingAction, lever: number, weight: BaseWeight): PressureField {
  const r = atBase(a, p, lever), k = weightFactor(a);
  return netField(p.B, p.L, r.N, r.my, r.mx, k * weight.N, { my: k * weight.my, mx: k * weight.mx });
}

const GRID = 48;

export interface Strips { lo: number; du: number; centres: number[]; force: number[] }

/** The field summed in strips across `dir`, each strip's resultant at its centre. */
export function strips(f: PressureField, p: Pick<FootingPlan, 'B' | 'L'>, dir: 'x' | 'y'): Strips {
  const [S, W] = dir === 'x' ? [p.B, p.L] : [p.L, p.B];
  const du = S / GRID, dw = W / GRID;
  const centres = Array.from({ length: GRID }, (_, i) => -S / 2 + (i + 0.5) * du);
  const ws = Array.from({ length: GRID }, (_, j) => -W / 2 + (j + 0.5) * dw);
  const force = centres.map((u) => f.between?.(dir, u - du / 2, u + du / 2) ?? ws.reduce((s, w) => s + (dir === 'x' ? f.at(u, w) : f.at(w, u)) * du * dw, 0));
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

/** Below this moment, kN·m, or shear, kN, nothing lifts. */
export const LIFTS = 1e-6;

/** The moment and the shear of the side the soil presses, and `top` and `up` those of the side that lifts, which pull its top and shear it upward; `room` is the least length of a top bar either way of a section it lifts at, m: every column face is one (§13.2.8.3), not only the face with the largest moment. */
export interface BandReading { mu: number; vu: number; top: number; up: number; room: number }
export const UNLOADED: BandReading = { mu: 0, vu: 0, top: 0, up: 0, room: Infinity };
/** The worse of two readings. */
export const worseOf = (p: BandReading, q: BandReading): BandReading =>
  ({ mu: Math.max(p.mu, q.mu), vu: Math.max(p.vu, q.vu), top: Math.max(p.top, q.top), up: Math.max(p.up, q.up), room: Math.min(p.room, q.room) });

export interface FaceReading extends BandReading { atFace: 1 | -1 | 0; cantilevers: [number, number] }

/** §13.2.6.6 and §13.2.7: the moment at each column face and the one-way shear at d beyond it, the larger of the two sides; and past them out to the edge where the weight takes part, since the pressure then changes sign. */
export function faceReading(f: PressureField, p: FootingPlan, dir: 'x' | 'y', d: number): FaceReading {
  const st = strips(f, p, dir);
  const S = dir === 'x' ? p.B : p.L, c = dir === 'x' ? p.xc : p.yc, half = (dir === 'x' ? p.b : p.h) / 2;
  const faces: Array<[1 | -1, number]> = [[1, c + half], [-1, c - half]];
  let atFace: 1 | -1 | 0 = 0;
  const out = { ...UNLOADED };
  for (const [side, s] of faces) {
    if (side * s >= S / 2 - 1e-6) continue;
    const own = { ...UNLOADED };
    const past = (from: number) => (side * from >= S / 2 - 1e-6 ? [] : [from, ...(f.net ? st.centres.map((u) => u - (side * st.du) / 2).filter((u) => side * u > side * from) : [])]);
    for (const cut of past(s)) {
      const m = beyond(st, cut, side).M;
      if (m > out.mu) { out.mu = m; atFace = side; }
      if (-m > Math.max(own.top, LIFTS)) { own.top = -m; own.room = Math.min(S / 2 - side * cut, S / 2 + side * cut); }
    }
    Object.assign(out, worseOf(out, own));
    for (const cut of past(s + side * d)) { const V = beyond(st, cut, side).V; out.vu = Math.max(out.vu, V); out.up = Math.max(out.up, -V); }
  }
  return { ...out, atFace, cantilevers: [Math.max(0, S / 2 - (c + half)), Math.max(0, c - half + S / 2)] };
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
 * (§13.2.6.2(b)). A face within d/2 of an edge cuts the perimeter there, and the moment about what
 * is left is the statics of the column and the soil inside, unless the footing is `held`.
 */
const SIDES_OF: Record<ColumnPosition, number> = { interior: 4, edge: 3, corner: 2 };
/** `criticalGeometry` draws a cut section with its edges on the + side. */
const towards = (v: number, side: number): number => (side < 0 ? -v : v);

export function footingPunching(f: PressureField, p: FootingPlan, d: number, a: FootingAction, stub: number, fc: number, held = false): FootingPunching {
  const nearX = Math.min(p.B / 2 - (p.xc + p.b / 2), p.xc - p.b / 2 + p.B / 2) <= d / 2 + 1e-6;
  const nearY = Math.min(p.L / 2 - (p.yc + p.h / 2), p.yc - p.h / 2 + p.L / 2) <= d / 2 + 1e-6;
  const position: ColumnPosition = nearX && nearY ? 'corner' : nearX || nearY ? 'edge' : 'interior';
  const edgeAxis = nearX ? 'x' as const : 'y' as const;
  const g = criticalGeometry(p.b, p.h, d, position, edgeAxis);
  const inside = soilOn(f, { x0: Math.max(-p.B / 2, p.xc - (p.b + d) / 2), x1: Math.min(p.B / 2, p.xc + (p.b + d) / 2), y0: Math.max(-p.L / 2, p.yc - (p.h + d) / 2), y1: Math.min(p.L / 2, p.yc + (p.h + d) / 2) });
  const Vu = punchingShear(a.N, inside.N);
  const s = punched(a, stub, { x: p.xc, y: p.yc }, inside, held);
  const ecc = eccentricShear({ b: p.b, h: p.h, d, position, edgeAxis, Vu, Mx: a.Mx - stub * a.Vy, My: a.My + stub * a.Vx, ...(position === 'interior' || held ? {} : { resultant: { x: towards(s.x - Vu * p.xc, p.xc), y: towards(s.y - Vu * p.yc, p.yc), inside: 0 } }) });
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

/** The share of its weight a combination counts to hold the base down. */
export const weightFactor = (k: Pick<FootingAction, 'dead'>): number => k.dead?.least ?? UPLIFT_WEIGHT_FACTOR;

/** Where a combination's resultant falls with the weight it counts, of the half side each way; null where it presses nothing. */
export function leanOf(p: FootingPlan, a: FootingAction, lever: number, weight: BaseWeight): { x: number; y: number } | null {
  const r = atBase(a, p, lever), k = weightFactor(a), N = r.N + k * weight.N;
  return N > 0 ? { x: Math.abs((r.my + k * weight.my) / N) / (p.B / 2), y: Math.abs((r.mx + k * weight.mx) / N) / (p.L / 2) } : null;
}

/** One combination's resultant on the base: null while its own load keeps it there, or where the weight does not even hold its pull (`upliftOf`). */
export function standingOf(p: FootingPlan, a: FootingAction, lever: number, weight: BaseWeight): StandingReading | null {
  const own = leanOf(p, a, lever, centredWeight(0)), held = leanOf(p, a, lever, weight);
  if (!held || (own && Math.max(own.x, own.y) < 1 - 1e-9)) return null;
  const halfX = p.B / 2, halfY = p.L / 2, ratio = Math.max(held.x, held.y);
  return ratio > 1e-9 ? { combo: a.combo, ex: held.x * halfX, ey: held.y * halfY, halfX, halfY, weight: weight.N, factor: weightFactor(a), ratio } : null;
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
 * A band whose resultant leaves it is held by its `weight` and by the rest of a base that stands, which it
 * leans with (`stripField`); `top` is then the moment that pulls its top on the side it lifts from.
 */
export function bandAcross(N: number, Mt: number, W: number, at: number, half: number, d: number, weight: number, lean: number | null): BandReading {
  if (!(W > 0) || !(Math.abs(N) + Math.abs(Mt) > 1e-9)) return UNLOADED;
  const f = stripField(W, 1, N, Mt, weight, lean);
  if (f.overturns) return UNLOADED;
  const past = (s: number, side: 1 | -1, arm: boolean) => {
    const end = side * W / 2, n = 400, h = (end - s) / n;
    const outside = f.between && ((t: number) => f.between!('x', Math.min(t, end), Math.max(t, end)));
    if (outside && !arm) return outside(s);
    let sum = 0;
    for (let k = 0; k <= n; k++) {
      const t = s + k * h, w = k === 0 || k === n ? 1 : k % 2 ? 4 : 2;
      sum += w * (outside ? outside(t) : f.at(t, 0) * (arm ? Math.abs(t - s) : 1));
    }
    return side * sum * h / 3;
  };
  const out = { ...UNLOADED };
  for (const side of [-1, 1] as const) {
    const own = { ...UNLOADED };
    const cuts = (from: number) => (side * from >= W / 2 ? [] : [from, ...(f.net ? Array.from({ length: CUTS }, (_, i) => from + ((i + 1) * (side * W / 2 - from)) / (CUTS + 1)) : [])]);
    for (const s of cuts(at + side * half)) { const m = past(s, side, true); out.mu = Math.max(out.mu, m); if (-m > Math.max(own.top, LIFTS)) { own.top = -m; own.room = Math.min(W / 2 - side * s, W / 2 + side * s); } }
    Object.assign(out, worseOf(out, own));
    for (const s of cuts(at + side * (half + d))) { const V = past(s, side, false); out.vu = Math.max(out.vu, V); out.up = Math.max(out.up, -V); }
  }
  return out;
}

/** Sections read between a face and the edge where the pressure changes sign. */
const CUTS = 24;

/** The length each column takes of a base `S` long, from halfway to its neighbours or to the edge, m. */
export function reachesAlong(at: readonly number[], S: number): number[] {
  const order = at.map((_, i) => i).sort((p, q) => at[p]! - at[q]!), out = at.map(() => 0);
  order.forEach((i, k) => {
    const lo = k ? (at[order[k - 1]!]! + at[i]!) / 2 : -S / 2, hi = k < order.length - 1 ? (at[i]! + at[order[k + 1]!]!) / 2 : S / 2;
    out[i] = Math.max(0, hi - lo);
  });
  return out;
}

/** Whether a section stands `d` or more clear of every column, where the shear is read past the critical ones when the pressure changes sign. */
export const clearOf = (spans: ReadonlyArray<readonly [number, number]>, d: number) => (s: number): boolean => spans.every(([a, b]) => s <= a - d || s >= b + d);

/** A column's moment across a footing about its centre line, as `bandAcross` takes it: its load (plus `extra` at the column) at `t` and its own moment and base shear across. */
export const transverseMoment = (a: Pick<FootingAction, 'N' | 'Mx' | 'My' | 'Vx' | 'Vy'>, t: number, cross: 'x' | 'y', lever: number, extra = 0): number =>
  (a.N + extra) * t + (cross === 'x' ? a.My + lever * a.Vx : -(a.Mx - lever * a.Vy));
