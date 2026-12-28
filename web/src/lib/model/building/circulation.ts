/**
 * A stair or a ramp drawn on the plan as its walking line, from one level to another: each side of
 * the line is a flight of steps or a stretch of ramp, each corner a landing. The rise is shared out
 * as the generator of the meetings' audit does: the steps get equal risers near the target (the
 * first and last may be set apart, for finishes), the ramps the slope that is left, and each flight
 * its treads from its length. Pure: the layout and its checks, no model.
 */
import type { P2 } from './draw-on-plan';
import { BLONDEL_MAX, BLONDEL_MIN, RISER_MAX, TREAD_MIN } from '../stair';

export type PieceKind = 'stairs' | 'ramp';

export interface CirculationSpec {
  /** The walking line, corner by corner. */
  path: P2[];
  /** What each side of the path is (one fewer than the corners); a missing one is stairs. */
  kinds?: PieceKind[];
  /** Clear width, m. */
  width: number;
  /** Finished level at the foot and at the head, m. */
  zFrom: number;
  zTo: number;
  /** The riser aimed at, m. */
  riserTarget: number;
  /** Risers of each flight set by hand (by the side's index); the others share the rest. */
  risers?: Record<number, number>;
  /** The first and the last riser, when the finishes make them differ, m. */
  firstRiser?: number;
  lastRiser?: number;
  /** Steepest ramp before it is flagged: 0.08 for accessibility, up to 0.12; vehicular ramps 0.15–0.20. */
  maxSlope: number;
  /** How deep each landing is along the flights that meet it head on, m; as deep as the stair is wide when absent. */
  landingRun?: number;
}

export interface Flight {
  index: number;
  kind: PieceKind;
  /** Where it starts and ends in plan, between the landings. */
  a: P2; b: P2;
  zA: number; zB: number;
  length: number;
  risers?: number;
  riser?: number;
  tread?: number;
  slope?: number;
}

export interface Landing {
  at: P2; z: number;
  /** Its outline in plan. */
  corners: P2[];
  /** The quadrilaterals it is built of, sharing their corners with the flights that land on it. */
  parts: P2[][];
  /** Its length along the walking line, m: round the turn, on a half landing. */
  run: number;
}

/** How far a landing goes on past the end of a flight that meets it, along the flight, m: what it adds to the flight's span. */
export function landingDepth(f: { a: P2; b: P2 }, landing: { parts: ReadonlyArray<readonly P2[]> }): number {
  const L = Math.hypot(f.b.x - f.a.x, f.b.y - f.a.y) || 1, u = { x: (f.b.x - f.a.x) / L, y: (f.b.y - f.a.y) / L };
  const along = landing.parts.flat().map((p) => (p.x - f.a.x) * u.x + (p.y - f.a.y) * u.y);
  if (!along.length) return 0;
  const lo = Math.min(...along), hi = Math.max(...along);
  return Math.max(0, (lo + hi) / 2 > L / 2 ? hi - L : -lo);
}

/** The fewest risers a flight may have (CTE DB-SUA 4.2.2, DIN 18065); fewer between two square turns join the landings. */
export const MIN_RISERS = 3;

export type CirculationIssue =
  | { kind: 'riserHigh'; flight: number; value: number }
  | { kind: 'treadShort'; flight: number; value: number }
  | { kind: 'blondel'; flight: number; value: number }
  | { kind: 'slopeSteep'; flight: number; value: number }
  | { kind: 'tooShort'; flight: number }
  | { kind: 'noRise' };

export interface CirculationLayout { flights: Flight[]; landings: Landing[]; issues: CirculationIssue[]; risers: number }

const dist = (a: P2, b: P2) => Math.hypot(b.x - a.x, b.y - a.y);
const lerp = (a: P2, b: P2, t: number): P2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** The landing at a corner of the walking line: `run` long along the line in, `w` across it. */
function landingAt(at: P2, from: P2, run: number, w: number): P2[] {
  const L = dist(from, at) || 1;
  const u = { x: (at.x - from.x) / L, y: (at.y - from.y) / L }, v = { x: -u.y, y: u.x };
  const hu = run / 2, hv = w / 2;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => ({ x: at.x + u.x * i! * hu + v.x * j! * hv, y: at.y + u.y * i! * hu + v.y * j! * hv }));
}

/** Whether two sides of the walking line run the same way or opposite ways. */
function parallel(p: P2, q: P2, r: P2, t: P2): boolean {
  const a = dist(p, q), b = dist(r, t);
  return a > 1e-9 && b > 1e-9 && Math.abs((q.x - p.x) * (t.x - r.x) + (q.y - p.y) * (t.y - r.y)) / (a * b) > 0.9;
}

export function layoutCirculation(s: CirculationSpec): CirculationLayout {
  const issues: CirculationIssue[] = [];
  const n = s.path.length - 1;
  if (n < 1) return { flights: [], landings: [], issues, risers: 0 };
  const rise = s.zTo - s.zFrom;
  if (Math.abs(rise) < 1e-6) issues.push({ kind: 'noRise' });
  const kinds = Array.from({ length: n }, (_, i) => s.kinds?.[i] ?? 'stairs');
  const run = s.landingRun !== undefined && s.landingRun > 0 ? s.landingRun : s.width;
  // Each side loses half a landing at an inner corner, its depth along the side: the flight runs between
  // the landings. A landing lies along the side that comes into it, or the one before when that side
  // is crossed on the landing itself (`joined`).
  const cutSides = (joined: ReadonlySet<number>) => Array.from({ length: n }, (_, i) => {
    const p = s.path[i]!, q = s.path[i + 1]!, L = dist(p, q);
    const along = (corner: number) => {
      const into = joined.has(corner - 1) && corner >= 2 ? corner - 2 : corner - 1;
      return parallel(s.path[into]!, s.path[into + 1]!, p, q) ? run / 2 : s.width / 2;
    };
    const cut0 = i > 0 ? along(i) : 0, cut1 = i < n - 1 ? (joined.has(i) ? s.width / 2 : along(i + 1)) : 0;
    const a = L > 1e-9 ? lerp(p, q, Math.min(cut0 / L, 0.5)) : p, b = L > 1e-9 ? lerp(p, q, Math.max(1 - cut1 / L, 0.5)) : q;
    return { a, b, length: dist(a, b) };
  });
  let sides = cutSides(new Set());
  const share = (joined: ReadonlySet<number>) => {
    const steps = (i: number) => kinds[i] === 'stairs' && !joined.has(i);
    const rampLen = sides.reduce((t, x, i) => t + (kinds[i] === 'ramp' ? x.length : 0), 0);
    const stairsLen = sides.reduce((t, x, i) => t + (steps(i) ? x.length : 0), 0);
    // The ramps take their slope from what the steps leave: all the rise when there are no steps.
    const rampRise = stairsLen > 0 ? Math.sign(rise) * Math.min(Math.abs(rise) * rampLen / (rampLen + stairsLen), s.maxSlope * rampLen) : rise;
    const stairsRise = rise - rampRise;
    const fixed = Object.entries(s.risers ?? {}).filter(([k]) => steps(Number(k))).reduce((t, [, v]) => t + v, 0);
    const special = (s.firstRiser ?? 0) + (s.lastRiser ?? 0);
    const plain = Math.abs(stairsRise) - special;
    let total = stairsLen > 0 ? Math.max(1, Math.round(plain / s.riserTarget) + (s.firstRiser ? 1 : 0) + (s.lastRiser ? 1 : 0)) : 0;
    total = Math.max(total, fixed);
    // Risers per flight: the hand-set ones, the rest by length.
    const free = sides.map((x, i) => (steps(i) && s.risers?.[i] === undefined ? x.length : 0));
    const freeLen = free.reduce((t, x) => t + x, 0);
    const left = total - fixed;
    const per = sides.map((_, i) => (!steps(i) ? 0 : s.risers?.[i] ?? 0));
    let given = 0;
    free.forEach((l, i) => { if (l > 0) { per[i] = Math.max(1, Math.round(left * l / freeLen)); given += per[i]!; } });
    const lastFree = free.map((l, i) => (l > 0 ? i : -1)).filter((i) => i >= 0).pop();
    if (lastFree !== undefined) per[lastFree] = Math.max(1, per[lastFree]! + (left - given));
    if (stairsLen > 0) total = per.reduce((t, x) => t + x, 0);
    const evenCount = total - (s.firstRiser ? 1 : 0) - (s.lastRiser ? 1 : 0);
    const riser = evenCount > 0 ? plain / evenCount : 0;
    return { rampLen, rampRise, total, riser, per };
  };
  const square = (i: number) => {
    const p = s.path[i - 1]!, c = s.path[i]!, q = s.path[i + 1]!;
    const la = dist(p, c), lb = dist(c, q);
    return la > 1e-9 && lb > 1e-9 && Math.abs((c.x - p.x) * (q.x - c.x) + (c.y - p.y) * (q.y - c.y)) / (la * lb) < 1e-3;
  };
  // A side between two square turns too short for a flight is crossed on one landing, as a U stair's half landing.
  const joined = new Set<number>();
  const first = share(joined);
  for (let i = 1; i < n - 1; i++) {
    if (kinds[i] === 'stairs' && s.risers?.[i] === undefined && !joined.has(i - 1) && first.per[i]! < MIN_RISERS && square(i) && square(i + 1)) joined.add(i);
  }
  if (joined.size) sides = cutSides(joined);
  const { rampLen, rampRise, total, riser, per } = joined.size ? share(joined) : first;

  const sgn = Math.sign(rise) || 1;
  let z = s.zFrom, count = 0;
  const flights: Flight[] = [];
  const landings: Landing[] = [];
  sides.forEach((x, i) => {
    const zA = z;
    if (joined.has(i)) {
      const land = landings[landings.length - 1]!, p = s.path[i]!, q = s.path[i + 1]!, L = dist(p, q);
      const u = { x: (q.x - p.x) / L, y: (q.y - p.y) / L }, v = { x: -u.y * run / 2, y: u.x * run / 2 }, h = s.width / 2;
      const strip = x.length > 1e-6 ? [[{ x: x.a.x - v.x, y: x.a.y - v.y }, { x: x.b.x - v.x, y: x.b.y - v.y }, { x: x.b.x + v.x, y: x.b.y + v.y }, { x: x.a.x + v.x, y: x.a.y + v.y }]] : [];
      land.parts = [...land.parts, ...strip, landingAt(q, p, s.width, run)];
      land.corners = [
        { x: p.x - u.x * h - v.x, y: p.y - u.y * h - v.y }, { x: q.x + u.x * h - v.x, y: q.y + u.y * h - v.y },
        { x: q.x + u.x * h + v.x, y: q.y + u.y * h + v.y }, { x: p.x - u.x * h + v.x, y: p.y - u.y * h + v.y },
      ];
      land.run += L;
      return;
    }
    if (kinds[i] === 'ramp') {
      const dz = rampLen > 0 ? rampRise * x.length / rampLen : 0;
      z += dz;
      const slope = x.length > 1e-9 ? Math.abs(dz) / x.length : 0;
      if (slope > s.maxSlope + 1e-9) issues.push({ kind: 'slopeSteep', flight: i, value: slope });
      flights.push({ index: i, kind: 'ramp', a: x.a, b: x.b, zA, zB: z, length: x.length, slope });
    } else {
      const k = per[i]!;
      let dz = 0;
      for (let r = 0; r < k; r++) {
        const isFirst = count === 0 && s.firstRiser !== undefined, isLast = count === total - 1 && s.lastRiser !== undefined;
        dz += isFirst ? s.firstRiser! : isLast ? s.lastRiser! : riser;
        count++;
      }
      z += sgn * dz;
      const tread = k > 1 ? x.length / (k - 1) : x.length;
      const r = k > 0 ? dz / k : 0;
      if (x.length < 0.2) issues.push({ kind: 'tooShort', flight: i });
      if (r > RISER_MAX + 1e-9) issues.push({ kind: 'riserHigh', flight: i, value: r });
      if (k > 1 && tread < TREAD_MIN - 1e-9) issues.push({ kind: 'treadShort', flight: i, value: tread });
      const bl = 2 * r + tread;
      if (k > 1 && (bl < BLONDEL_MIN - 1e-9 || bl > BLONDEL_MAX + 1e-9)) issues.push({ kind: 'blondel', flight: i, value: bl });
      flights.push({ index: i, kind: 'stairs', a: x.a, b: x.b, zA, zB: z, length: x.length, risers: k, riser: r, tread });
    }
    if (i < n - 1) { const c = landingAt(s.path[i + 1]!, s.path[i]!, run, s.width); landings.push({ at: s.path[i + 1]!, z, corners: c, parts: [c], run }); }
  });
  return { flights, landings, issues, risers: total };
}

/** A flight's four corners in space, bottom edge first, as wide as the stair. */
export function flightCorners3(f: Flight, width: number): [P2 & { z: number }, P2 & { z: number }, P2 & { z: number }, P2 & { z: number }] {
  const L = dist(f.a, f.b) || 1;
  const v = { x: -(f.b.y - f.a.y) / L * width / 2, y: (f.b.x - f.a.x) / L * width / 2 };
  return [
    { x: f.a.x - v.x, y: f.a.y - v.y, z: f.zA }, { x: f.a.x + v.x, y: f.a.y + v.y, z: f.zA },
    { x: f.b.x + v.x, y: f.b.y + v.y, z: f.zB }, { x: f.b.x - v.x, y: f.b.y - v.y, z: f.zB },
  ];
}
