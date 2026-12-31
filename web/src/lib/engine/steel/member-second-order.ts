/**
 * The moment a compressed member adds with its own deflection (P-δ).
 *
 * The analysis carries compression at the nodes: between them it gives the moment on the straight
 * member, M₁. The member bends, and its compression acts on that deflection. With the end moments
 * the analysis found, equilibrium on the bent member gives M₂ = M₁ + δ, δ″ + k²·δ = −k²·M₁,
 * δ(0) = δ(L) = 0, k² = N/EI. The length is the one between two nodes of the analysis, so a member
 * divided in the model, or by the solver, adds nothing it already has; where the member declares
 * closer supports, δ is zero at them too (`divisionsOf`).
 */
import type { ConcurrentDemand } from '../concurrent-demand';
import { angleSection } from './angle-section';

/** EI about each axis of the member, kN·m². */
export interface BendingStiffness { strong: number; weak: number }

/** Where the member does not deflect between its ends: `cuts`, the nodes the solver put along it (t), and the length between supports against each axis, m. */
export interface DeflectionHolds {
  cuts?: readonly number[]; strong?: number; weak?: number;
  /** The share of EI a combination's analysis took, where it is not the same for all. */
  share?: (comboId: number) => number;
}

/** The nodes the solver put along an element it analysed in pieces, as t. */
export const cutsOf = (ef: { length: number; pieces?: ReadonlyArray<{ x1: number }> } | undefined): number[] => ef?.pieces?.slice(0, -1).map((p) => p.x1 / ef.length) ?? [];

/** The most parts a declared length divides a member into: closer supports than these are read as these, which is the side that adds more. */
const MOST_PARTS = 40;
const PLACES = 8;

/**
 * The ways the member may be held along it: the ends of each part that deflects on its own. A declared
 * length says how far apart the supports are and not where they are. One that divides the member is read
 * as equal parts; for any other a whole length is tried along the member, and at `peak`, where the
 * moment is largest, and the worst of them governs.
 */
function divisionsOf(length: number, cuts: readonly number[] = [], own?: number, peak = 0.5): number[][] {
  const ends = [0, ...cuts.filter((t) => t > 1e-9 && t < 1 - 1e-9).sort((a, b) => a - b), 1];
  if (!(own && own > 0)) return [ends];
  let everyPartDivides = true;
  /** `first`: how far into a part its first support is, for whole lengths of `step` in a part of `part` that starts at `from`. */
  const held = (first: (from: number, part: number, step: number) => number) => ends.flatMap((t, i) => {
    const next = ends[i + 1];
    if (next === undefined) return [t];
    const part = (next - t) * length, step = Math.max(own, part / MOST_PARTS), whole = Math.floor(part / step + 1e-6);
    if (whole < 1) return [t];
    if (part / whole <= step * 1.01) return Array.from({ length: whole }, (_, k) => t + ((next - t) * k) / whole);
    everyPartDivides = false;
    const offset = ((first(t * length, part, step) % step) + step) % step, at = [t];
    for (let x = offset; x < part - 1e-9 * length; x += step) if (x > 1e-9 * length) at.push(t + x / length);
    return at;
  });
  const centred = held((from, _part, step) => peak * length - step / 2 - from);
  if (everyPartDivides) return [centred];
  return [centred, held((_from, part) => part), ...Array.from({ length: PLACES }, (_, k) => held((_from, _part, step) => (step * k) / PLACES))];
}

const longest = (ends: readonly number[], length: number) => length * Math.max(...ends.slice(1).map((t, i) => t - ends[i]!));

interface BendingSection { iy?: number; iz?: number; shape?: string; h?: number; b?: number; t?: number; c?: number; composition?: { profileName: string; arrangement: string; gapMm: number } }

/**
 * EI of `section` with E in MPa. An angle and a Z bend about inclined axes, so the weak axis reads
 * their least inertia, and so does the strong one unless the weak one is held along the member.
 */
export function bendingStiffness(section: BendingSection, e: number, reduction = 1, weakHeld = false): BendingStiffness {
  const iy = section.iy ?? 0, iz = section.iz ?? 0, k = e * 1000 * reduction;
  const iyz = productOfInertia(section);
  if (!iyz) return { strong: k * iy, weak: k * iz };
  const least = k * ((iy + iz) / 2 - Math.hypot((iy - iz) / 2, iyz));
  return { strong: weakHeld ? k * iy : least, weak: least };
}

function productOfInertia(section: BendingSection): number {
  const { h = 0, b = 0, t = 0, c = 0 } = section;
  if (section.shape === 'Z') return 2 * (b * t * (b / 2) * (h / 2) + c * t * b * ((h - c) / 2));
  const angle = angleSection(section);
  if (angle.kind !== 'angle' || angle.shape !== 'L') return 0;
  const upright = { a: angle.h * angle.t, y: angle.t / 2, z: angle.h / 2 }, flat = { a: (angle.b - angle.t) * angle.t, y: (angle.b + angle.t) / 2, z: angle.t / 2 };
  return ((upright.a * flat.a) / (upright.a + flat.a)) * Math.abs((upright.y - flat.y) * (upright.z - flat.z));
}

/** What the deflection does to the moment that governs an axis. */
export interface DeflectionReading { comboId: number; comboName: string; axis: 'strong' | 'weak'; ratio: number; first: number; second: number }

/** Why a member whose compression reaches its Euler load between its supports is not passed. */
export const UNBOUNDED_DEFLECTION = 'c301.refuse.memberDeflection';

export interface MemberDeflection {
  demands: readonly ConcurrentDemand[];
  /** δ(t) by combination, for a diagram read between stations. */
  strong: ReadonlyMap<number, (t: number) => number>;
  /** What δ did to each axis, per combination. */
  readings: readonly DeflectionReading[];
  /** A combination compresses the member to its Euler load between its nodes, or past it: no moment bounds it. */
  unbounded?: { comboName: string; ratio: number };
}

export interface MomentStation { t: number; m: number; slope: number }

const NO_MOMENT = 1e-6;
const NO_COMPRESSION = 1e-6;
/** An eccentricity of a millionth of the length: what the solver leaves on an axis nothing bends. */
const NO_ECCENTRICITY = 1e-6;

export const eulerRatio = (compression: number, length: number, ei: number): number => (compression * length * length) / (Math.PI ** 2 * ei);

/**
 * δ(t) of a member under `compression`, kN, or null at its Euler load. `stations` in order, ends
 * included; `ends`, the parts that deflect on their own.
 */
export function addedMoment(stations: readonly MomentStation[], compression: number, length: number, ei: number, ends: readonly number[] = [0, 1]): ((t: number) => number) | null {
  if (!(eulerRatio(compression, longest(ends, length), ei) < 1)) return null;
  const k = Math.sqrt(compression / ei);
  const parts = ends.slice(1).map((t, i) => heldPart(ends.length === 2 ? stations : between(stations, length, ends[i]!, t), k, length));
  return (t) => parts[Math.max(0, ends.findLastIndex((x, i) => i < parts.length && x <= t))]!(t);
}

function between(stations: readonly MomentStation[], length: number, t0: number, t1: number): MomentStation[] {
  const at = (t: number, after: boolean): MomentStation => {
    // A force applied at t leaves two stations there: a part starts on the one after it and ends on the one before.
    const here = stations.filter((s) => Math.abs(s.t - t) < 1e-9);
    if (here.length) return { ...here.at(after ? -1 : 0)!, t };
    const i = Math.max(1, stations.findIndex((s, n) => n > 0 && s.t >= t && s.t > stations[n - 1]!.t)), a = stations[i - 1]!, b = stations[i]!;
    const w = b.t - a.t, u = w > 0 ? (t - a.t) / w : 0;
    return { t, m: a.m + (b.m - a.m) * u + (((a.slope - b.slope) * w * length) / 2) * u * (1 - u), slope: a.slope + (b.slope - a.slope) * u };
  };
  return [at(t0, true), ...stations.filter((s) => s.t > t0 + 1e-9 && s.t < t1 - 1e-9), at(t1, false)];
}

function heldPart(stations: readonly MomentStation[], k: number, length: number): (t: number) => number {
  const start = stations[0]!.t;
  const spans: Array<{ t0: number; a: number; b: number; c: number; p: number; dp: number }> = [];
  const step = (s: (typeof spans)[number], y: number) => {
    const sin = Math.sin(k * y), cos1 = 2 * Math.sin((k * y) / 2) ** 2, lag = y - sin / k;
    return {
      p: s.p * (1 - cos1) + (s.dp * sin) / k - s.a * cos1 - s.b * lag - s.c * ((y * y) / 2 - cos1 / (k * k)),
      dp: -s.p * k * sin + s.dp * (1 - cos1) - s.a * k * sin - s.b * cos1 - s.c * lag,
    };
  };
  let at = { p: 0, dp: 0 };
  for (let i = 1; i < stations.length; i++) {
    const from = stations[i - 1]!, to = stations[i]!, h = (to.t - from.t) * length;
    if (!(h > 0)) continue;
    const c = (to.slope - from.slope) / h;
    const s = { t0: from.t, a: from.m, b: (to.m - from.m) / h - (c * h) / 2, c, ...at };
    spans.push(s);
    at = step(s, h);
  }
  const free = (-at.p * k) / Math.sin(k * length * (stations.at(-1)!.t - start));
  return (t) => {
    const s = spans.findLast((x) => x.t0 <= t) ?? spans[0]!;
    return step(s, (t - s.t0) * length).p + (free * Math.sin(k * (t - start) * length)) / k;
  };
}

/** The stations' moments with δ; an extreme between two stations goes to the nearer one. */
function deflected(stations: readonly MomentStation[], length: number, added: (t: number) => number): number[] {
  const out = stations.map((s) => s.m + added(s.t));
  for (let i = 1; i < stations.length; i++) {
    const a = stations[i - 1]!, b = stations[i]!, w = b.t - a.t;
    if (!(w > 0)) continue;
    const sag = ((a.slope - b.slope) * w * length) / 2;
    for (let j = 1; j < 8; j++) {
      const u = j / 8, k = u <= 0.5 ? i - 1 : i;
      const m = a.m + (b.m - a.m) * u + sag * u * (1 - u) + added(a.t + w * u);
      if (Math.abs(m) > Math.max(Math.abs(out[i - 1]!), Math.abs(out[i]!))) out[k] = m;
    }
  }
  return out;
}

const AXES = [
  { axis: 'strong', of: (d: ConcurrentDemand): MomentStation => ({ t: d.stationT, m: d.my, slope: d.vz }) },
  { axis: 'weak', of: (d: ConcurrentDemand): MomentStation => ({ t: d.stationT, m: d.mz, slope: -d.vy }) },
] as const;

/**
 * `demands`, one member's forces over its stations, with the moments its deflection adds. Each
 * combination takes its largest compression along the member. A combination without compression,
 * without moment, or not read from end to end comes back as it was.
 */
export function withMemberDeflection(demands: readonly ConcurrentDemand[], length: number, ei: BendingStiffness, held: DeflectionHolds = {}): MemberDeflection {
  const byCombo = new Map<number, number[]>();
  demands.forEach((d, i) => { const at = byCombo.get(d.comboId); if (at) at.push(i); else byCombo.set(d.comboId, [i]); });
  let out: ConcurrentDemand[] | undefined, unbounded: MemberDeflection['unbounded'];
  const readings: DeflectionReading[] = [];
  const strong = new Map<number, (t: number) => number>();
  for (const [comboId, unsorted] of byCombo) {
    const at = [...unsorted].sort((a, b) => demands[a]!.stationT - demands[b]!.stationT), rows = at.map((i) => demands[i]!);
    const compression = Math.max(...rows.map((d) => -d.n));
    if (!(compression > NO_COMPRESSION) || rows[0]!.stationT > 1e-9 || rows.at(-1)!.stationT < 1 - 1e-9) continue;
    const moments: { strong?: number[]; weak?: number[] } = {};
    for (const { axis, of } of AXES) {
      const stations = rows.map(of), first = Math.max(...stations.map((s) => Math.abs(s.m)));
      if (!(first > NO_MOMENT)) continue;
      const k = ei[axis] * (held.share?.(comboId) ?? 1);
      const ways = divisionsOf(length, held.cuts, held[axis], stations.find((s) => Math.abs(s.m) === first)!.t);
      const part = Math.max(...ways.map((ends) => longest(ends, length))), ratio = eulerRatio(compression, part, k);
      if (ratio < NO_COMPRESSION) continue;
      const read = ways.map((ends) => addedMoment(stations, compression, length, k, ends));
      if (read.some((added) => !added)) {
        if (first > NO_ECCENTRICITY * compression * part && (!unbounded || ratio > unbounded.ratio)) unbounded = { comboName: rows[0]!.comboName, ratio };
        continue;
      }
      const placed = read.map((added) => { const values = deflected(stations, length, added!); return { added: added!, values, second: Math.max(...values.map(Math.abs)) }; });
      const { added, second } = placed.reduce((w, p) => (p.second > w.second ? p : w));
      moments[axis] = stations.map((_, n) => placed.reduce((w, p) => (Math.abs(p.values[n]!) > Math.abs(w) ? p.values[n]! : w), placed[0]!.values[n]!));
      if (axis === 'strong') strong.set(comboId, added);
      readings.push({ comboId, comboName: rows[0]!.comboName, axis, ratio, first, second });
    }
    if (!moments.strong && !moments.weak) continue;
    out ??= [...demands];
    at.forEach((i, k) => { out![i] = demands[i]!.withMoments(moments.strong?.[k] ?? demands[i]!.my, moments.weak?.[k] ?? demands[i]!.mz); });
  }
  return { demands: out ?? demands, strong, readings, ...(unbounded ? { unbounded } : {}) };
}
