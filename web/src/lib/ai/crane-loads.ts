/**
 * Overhead cranes' loads on a generated shed's runway beams (CIRSOC 101-2025 §4.9, the same as
 * ASCE 7-16 §4.9 that the AISC Design Guide 7 applies).
 *
 * Each crane rides its own span, on that span's two runway lines, and moves on its own: which rail
 * its trolley stands at (that rail's wheels take the largest loads with impact, §4.9.1–4.9.2, the
 * other's the least), the sense of its lateral force (§4.9.3) and the sense of its braking (§4.9.4)
 * are three independent choices, eight states per crane. The cases enumerate them exactly:
 *  - over a frame (one wheel on it, the other a wheel base away, on either side of a frame inside the
 *    runway and inwards at its ends): at each station frame given, every non-empty group of the
 *    cranes, each crane of the group in each of its eight states, the others away from that frame:
 *    (9ⁿ − 1) cases per wheel position for n cranes;
 *  - for a runway beam's largest moment: each crane alone in each of its eight states, its wheels
 *    where the middle beam's moment is largest within the reach of the rail, and that position
 *    mirrored about the runway's middle (one, when it is its own mirror image).
 * That is not every physical state: cranes over different frames at once, one over a column and
 * another between columns, other inner frames and several runway beams at their largest moment at
 * once are not taken. Nothing taken is dropped as dominated; the draft says what was and was not.
 *
 * A wheel is a load where it stands: on a frame, at the runway seat node; between frames, over a
 * short patch of the beam. The lateral and braking forces act at the top of the rail: the beam takes
 * them at its axis, and the couple of that offset goes to the beam's two seats by the lever rule.
 * Lateral force: 20 % of the lifted load and trolley, half on each rail (the rails' lateral stiffness
 * is not read), half of that at each wheel. Braking: 10 % of the largest static wheel load at each
 * wheel. Not modelled: the rail's eccentricity on the beam's web, the end-stop impact, fatigue.
 * Pure: no store.
 */
import type { PlannedDistributed, PlannedNodal } from '../engine/loads/load-plan';
import type { EngineMessage } from '../codes/message';

export interface CraneInput {
  /** Rated capacity, t. */
  capacityT: number;
  /** Largest static wheel load, kN. */
  wheelLoadKn: number;
  /** The largest wheel load was estimated from the capacity (`estimatedWheelLoadKn`), not given. */
  wheelLoadEstimated?: boolean;
  /** Least static wheel load, kN, from the manufacturer; estimated when absent (`leastWheelLoadKn`). */
  leastWheelLoadKn?: number;
  /** Trolley and hoist, t. Absent: not known, and the lateral force is short of 20 % of it. */
  trolleyT?: number;
  /** End-truck wheel base, m. Absent: 3 m is assumed and said. */
  wheelBaseM?: number;
  /** How it is run: from a cab or by radio, from a pendant, or by hand (hand-geared bridge, trolley and hoist). Default cab. */
  operation?: 'cab' | 'pendant' | 'hand';
  /** The code the loads are written by: CIRSOC 101-2025 reads the impact from the operation, ASCE 7-22 from the service class. Default CIRSOC. */
  code?: 'cirsoc' | 'asce7';
  /** CMAA service class, A to F: ASCE 7-22 §4.9.3.1 reads the vertical impact from it. */
  serviceClass?: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
}

export interface Runway {
  elementId: number;
  y0: number;
  y1: number;
  x: number;
  nodeAtY0: number;
  nodeAtY1: number;
  /** The span the runway serves, 1-based from the lower x, as the building numbers it. */
  span: number;
  side: 'low' | 'high';
  /** Top of rail above the beam's axis, m: where the lateral and braking forces act. */
  railAboveM: number;
}

export interface CraneState {
  span: number;
  /** The rail the trolley stands at. */
  heavy: 'low' | 'high';
  /** The sense of the lateral force along X. */
  lateral: 1 | -1;
  /** The sense of the braking force along Y. */
  along: 1 | -1;
}

export interface CranePattern {
  /** A wheel over the frame at `at`, or the wheels placed for the largest moment of the beam that starts at `at`. */
  key: 'column' | 'runway';
  at: number;
  /** The cranes on this pattern; a crane not listed is away. */
  cranes: CraneState[];
  wheelsY: [number, number];
  distributed: Array<Omit<PlannedDistributed, 'caseType' | 'caseIndex'>>;
  nodal: Array<Omit<PlannedNodal, 'caseType' | 'caseIndex'>>;
}

export interface CraneCoverage {
  cranes: number[];
  /** States each crane takes: trolley side times the senses of the horizontal forces it has. */
  states: number;
  stations: number[];
  column: number;
  runway: number;
}

export interface CranePlan {
  patterns: CranePattern[];
  coverage?: CraneCoverage;
  /** The beam's largest moment the rail lets two unit wheels reach, against the one they would with room beyond it, when short of it. */
  runwayReach?: { reached: number; ideal: number };
  refusal?: EngineMessage;
}

const G = 9.81;
/** A wheel as a load over this length of beam, m: short enough to read as a point. */
export const WHEEL_PATCH = 0.1;
export const DEFAULT_WHEEL_BASE_M = 3;
const EPS = 1e-6;
const SIDES = ['low', 'high'] as const;
const SENSES = [1, -1] as const;

/** Largest static wheel load estimated from the capacity alone: 0.95 kN per kN lifted, as in the AISC Design Guide 7 example (20 t, 21 m, cab). */
export function estimatedWheelLoadKn(capacityT: number): number {
  return Math.round(0.95 * capacityT * G);
}

/**
 * The vertical impact on the largest wheel loads. CIRSOC 101-2025 §4.9.2: 25 % run from a cab or by
 * remote control, 10 % by an electric pendant. ASCE 7-22 §4.9.3: none for a hand-geared crane, else by
 * service class (§4.9.3.1), 10 % for A, B and C, 25 % for D, E and F. The class is not read from the
 * operation: without it an ASCE 7 crane has no impact to take (`impactProblem`).
 */
export function craneImpact(input: Pick<CraneInput, 'operation' | 'code' | 'serviceClass'>): number {
  if (input.code === 'asce7') {
    if (input.operation === 'hand') return 0;
    return input.serviceClass && 'DEF'.includes(input.serviceClass) ? 0.25 : 0.1;
  }
  return input.operation === 'pendant' ? 0.1 : 0.25;
}

/** What keeps a crane's impact from being read under its code: the service class ASCE 7-22 needs, or a hand-run crane CIRSOC 101-2025 does not list. */
export function impactProblem(input: Pick<CraneInput, 'operation' | 'code' | 'serviceClass'>): 'serviceClass' | 'handCirsoc' | null {
  if (input.code === 'asce7') return input.operation !== 'hand' && !input.serviceClass ? 'serviceClass' : null;
  return input.operation === 'hand' ? 'handCirsoc' : null;
}

/**
 * The least wheel load, kN: the manufacturer's when given; else the largest less the lifted load and
 * trolley moved to the far rail and shared by its two wheels, which with no bridge weight given takes
 * the whole lifted load as the difference.
 */
export function leastWheelLoadKn(input: CraneInput): number {
  if (input.leastWheelLoadKn !== undefined) return input.leastWheelLoadKn;
  // Figures that leave nothing on the far rail are refused before the crane is drawn (`craneConsistent`).
  return input.wheelLoadKn - ((input.capacityT + (input.trolleyT ?? 0)) * G) / 2;
}

/**
 * The crane's own weight, bridge and trolley, kN: its four static wheel loads with the trolley at one
 * rail less the lifted load, which is what the wheel loads hold (§4.9.1). Estimated unless the maker
 * gave both wheel loads.
 */
export function craneSelfWeightKn(input: CraneInput): { kn: number; estimated: boolean } {
  const kn = 2 * (input.wheelLoadKn + leastWheelLoadKn(input)) - input.capacityT * G;
  return { kn, estimated: input.leastWheelLoadKn === undefined || !!input.wheelLoadEstimated };
}

/** How many cases the enumeration gives for n cranes over the wheel positions at frames given, before any is built. */
export function craneCaseCount(cranes: number, positions: number, runwayPlacements = 2, states = 8): { column: number; runway: number } {
  return { column: positions * ((states + 1) ** cranes - 1), runway: runwayPlacements * states * cranes };
}

/**
 * Which horizontal forces a crane has. CIRSOC 101-2025 §4.9.3 and §4.9.4 give them for electrically
 * driven cranes (cab, remote or electric pendant). ASCE 7-22 gives the lateral force for an electrically
 * powered trolley (§4.9.4) and the longitudinal force except for hand-geared bridges (§4.9.5): a crane
 * run by hand, bridge, trolley and hoist alike, has neither.
 */
export function horizontalForces(input: Pick<CraneInput, 'operation' | 'code'>): { lateral: boolean; braking: boolean } {
  const byHand = input.code === 'asce7' && input.operation === 'hand';
  return { lateral: !byHand, braking: !byHand };
}

/** A crane's states: trolley side, and the senses of the horizontal forces it has (a force it has not gives one state, not two alike). */
export function craneStates(input: Pick<CraneInput, 'operation' | 'code'>): number {
  const h = horizontalForces(input);
  return 2 * (h.lateral ? 2 : 1) * (h.braking ? 2 : 1);
}

/** The wheel positions over the station frames: one at each end of the runway (inwards), two at each frame inside it (either side). */
export function stationPositions(frames: number): number {
  const stations = craneStations(Array.from({ length: frames }, (_, k) => k)).length;
  const ends = Math.min(stations, 2);
  return ends + 2 * (stations - ends);
}

/**
 * The frames a crane stands over: the runway's two ends and the middle one (both middle ones for an
 * even count), a set mirrored about the middle. Where the bays differ, a frame takes its reaction from
 * the two bays beside it, so every pair of neighbouring bays is stood over too, at its first and its
 * last frame: the frames between stations are then alike to one drawn (the bank in crane-bank.test).
 */
export function craneStations(frames: readonly number[]): number[] {
  if (!frames.length) return [];
  const n = frames.length;
  const picks = new Set([0, Math.floor((n - 1) / 2), Math.ceil((n - 1) / 2), n - 1]);
  const bays = frames.slice(1).map((y, k) => y - frames[k]!);
  if (bays.some((b) => Math.abs(b - bays[0]!) > EPS)) {
    const first = new Map<string, number>(), last = new Map<string, number>();
    for (let k = 1; k < n - 1; k++) {
      const key = `${bays[k - 1]!.toFixed(3)}|${bays[k]!.toFixed(3)}`;
      if (!first.has(key)) first.set(key, k);
      last.set(key, k);
    }
    for (const k of [...first.values(), ...last.values()]) picks.add(k);
  }
  return [...picks].sort((a, b) => a - b).map((k) => frames[k]!);
}

function statesOf(span: number, h: { lateral: boolean; braking: boolean } = { lateral: true, braking: true }): CraneState[] {
  return SIDES.flatMap((heavy) => (h.lateral ? SENSES : [1 as const]).flatMap((lateral) => (h.braking ? SENSES : [1 as const]).map((along) => ({ span, heavy, lateral, along }))));
}

/** Every non-empty group of the cranes, each in each of its states. */
function groups(spans: readonly number[], h: { lateral: boolean; braking: boolean }): CraneState[][] {
  const out: CraneState[][] = [];
  for (let mask = 1; mask < 1 << spans.length; mask++) {
    let sets: CraneState[][] = [[]];
    spans.forEach((span, k) => {
      if (mask & (1 << k)) sets = sets.flatMap((set) => statesOf(span, h).map((s) => [...set, s]));
    });
    out.push(...sets);
  }
  return out;
}

/** The largest moment in the bay [b0, b1] of a simply supported beam under two unit loads at a and a + base. */
export function bayMoment(a: number, base: number, b0: number, b1: number): number {
  const L = b1 - b0;
  const on = [a, a + base].filter((y) => y > b0 + EPS && y < b1 - EPS).map((y) => y - b0);
  if (!on.length) return 0;
  const left = on.reduce((r, y) => r + (L - y) / L, 0);
  return Math.max(...on.map((x) => left * x - on.filter((y) => y < x).reduce((m, y) => m + (x - y), 0)));
}

/** Where the wheels go for the bay's largest moment within the rail [lo, hi], and the largest with room beyond it. */
function runwayPosition(base: number, b0: number, b1: number, lo: number, hi: number): { a: number; reached: number; ideal: number } {
  const L = b1 - b0;
  const analytic = [b0 + L / 2 - base / 4, b0 + L / 2, b0 + L / 2 - base, b0 + L / 2 - (3 * base) / 4];
  const ideal = Math.max(...analytic.map((a) => bayMoment(a, base, b0, b1)));
  const first = lo, last = hi - base;
  // A wheel stands on a frame, or with its patch clear of the runway's ends.
  const fits = (a: number) => [a, a + base].every((y) => Math.abs(y - lo) < EPS || Math.abs(y - hi) < EPS || (y >= lo + WHEEL_PATCH / 2 - EPS && y <= hi - WHEEL_PATCH / 2 + EPS));
  const grid = Array.from({ length: 401 }, (_, k) => first + ((last - first) * k) / 400);
  const candidates = [...analytic.map((a) => Math.min(Math.max(a, first), last)), ...grid].filter(fits);
  let best = { a: candidates[0] ?? first, reached: -1 };
  for (const a of candidates) {
    const m = bayMoment(a, base, b0, b1);
    if (m > best.reached + 1e-12) best = { a, reached: m };
  }
  return { a: best.a, reached: best.reached, ideal };
}

/**
 * The patterns of the cranes in `spans` (1-based; every span with runways when absent) over the
 * runways given, standing over each station frame and placed for the runway beams' largest moment.
 * A wheel base no runway can carry, or one no longer than a wheel's patch, is refused with the reason
 * and no pattern.
 */
export function cranePatterns(input: CraneInput, runways: readonly Runway[], stations: readonly number[], spans?: readonly number[]): CranePlan {
  const base = input.wheelBaseM ?? DEFAULT_WHEEL_BASE_M;
  if (!(base > WHEEL_PATCH)) return { patterns: [], refusal: { key: 'ai.crane.refused.wheelBase', params: { base, min: WHEEL_PATCH } } };
  if (!runways.length) return { patterns: [] };
  const served = [...new Set(runways.map((r) => r.span))].sort((a, b) => a - b);
  const lineOf = (span: number, side: 'low' | 'high') => runways.filter((r) => r.span === span && r.side === side).sort((p, q) => p.y0 - q.y0);
  const incomplete = served.filter((s) => !lineOf(s, 'low').length || !lineOf(s, 'high').length);
  if (incomplete.length) return { patterns: [], refusal: { key: 'ai.crane.refused.lines', params: { spans: incomplete.join(', ') } } };
  const cranes = spans?.length ? [...spans] : served;
  const missing = cranes.filter((s) => !served.includes(s));
  if (missing.length) return { patterns: [], refusal: { key: 'ai.crane.refused.spans', params: { spans: missing.join(', '), served: served.join(', ') } } };
  const reference = lineOf(cranes[0]!, 'low');
  const lo = reference[0]!.y0, hi = reference.at(-1)!.y1;
  if (base > hi - lo + EPS) return { patterns: [], refusal: { key: 'ai.crane.refused.runway', params: { base, length: +(hi - lo).toFixed(2) } } };

  const heavyWheel = input.wheelLoadKn * (1 + craneImpact(input));
  const lightWheel = leastWheelLoadKn(input);
  const h = horizontalForces(input);
  const lateralPerWheel = h.lateral ? (0.2 * (input.capacityT + (input.trolleyT ?? 0)) * G) / 4 : 0;
  const brakingPerWheel = h.braking ? 0.1 * input.wheelLoadKn : 0;

  const wheel = (p: CranePattern, line: readonly Runway[], at: number, fz: number, fx: number, fy: number) => {
    // Within half a patch of the runway's end, the wheel is the end seat's: no part of it falls off the beam.
    const start = line[0]!.y0, end = line.at(-1)!.y1;
    const y = at < start + WHEEL_PATCH / 2 ? start : at > end - WHEEL_PATCH / 2 ? end : at;
    const atFrame = line.flatMap((r) => [[r.y0, r.nodeAtY0], [r.y1, r.nodeAtY1]] as const).find(([yy]) => Math.abs(yy - y) < EPS);
    if (atFrame) {
      const e = line[0]!.railAboveM;
      p.nodal.push({ nodeId: atFrame[1], fx, fy, fz, ...(e ? { mx: -e * fy, my: e * fx } : {}) });
      return;
    }
    const from = y - WHEEL_PATCH / 2, to = y + WHEEL_PATCH / 2;
    for (const r of line) {
      const a = Math.max(from, r.y0) - r.y0, b = Math.min(to, r.y1) - r.y0;
      if (b - a <= EPS) continue;
      const share = (b - a) / WHEEL_PATCH, q = (v: number) => (v * share) / (b - a);
      p.distributed.push({ elementId: r.elementId, frame: 'global', a, b, q: q(fz), qJ: q(fz), qX: q(fx), qXJ: q(fx), qY: q(fy), qYJ: q(fy) });
      const L = r.y1 - r.y0, mid = r.y0 + (a + b) / 2, e = r.railAboveM;
      if (!e) continue;
      for (const [node, lever] of [[r.nodeAtY0, (r.y1 - mid) / L], [r.nodeAtY1, (mid - r.y0) / L]] as const) {
        p.nodal.push({ nodeId: node, fx: 0, fy: 0, fz: 0, mx: -e * fy * share * lever, my: e * fx * share * lever });
      }
    }
  };

  const layout = (key: CranePattern['key'], at: number, wheelsY: [number, number], states: CraneState[]): CranePattern => {
    const p: CranePattern = { key, at, cranes: states, wheelsY, distributed: [], nodal: [] };
    for (const s of states) {
      for (const side of SIDES) {
        const line = lineOf(s.span, side);
        const fz = -(side === s.heavy ? heavyWheel : lightWheel);
        for (const y of wheelsY) wheel(p, line, y, fz, s.lateral * lateralPerWheel, s.along * brakingPerWheel);
      }
    }
    return p;
  };

  const out: CranePattern[] = [];
  const atFrames = [...new Set(stations.map((y) => Math.min(Math.max(y, lo), hi)))];
  const sets = groups(cranes, h);
  // Over a frame inside the runway the other wheel stands on either side of it; at an end, inwards.
  const sides = (y: number): Array<[number, number]> => [
    ...(y + base <= hi + EPS ? [[y, y + base] as [number, number]] : []),
    ...(y - base >= lo - EPS ? [[y - base, y] as [number, number]] : []),
  ].slice(0, Math.abs(y - lo) < EPS || Math.abs(y - hi) < EPS ? 1 : 2);
  const positions = atFrames.flatMap((y) => sides(y).map((w) => [y, w] as const));
  for (const [y, wheelsY] of positions) for (const set of sets) out.push(layout('column', y, wheelsY, set));
  const bays = reference.map((r) => [r.y0, r.y1] as const);
  const middle = (lo + hi) / 2;
  const central = bays.find(([p, q]) => middle >= p - EPS && middle < q - EPS) ?? bays.at(-1)!;
  // The middle bay, and where the bays differ the first bay of each other length: a longer bay's beam bends more.
  const lengths = new Map<string, readonly [number, number]>([[(central[1] - central[0]).toFixed(3), central]]);
  for (const b of bays) if (!lengths.has((b[1] - b[0]).toFixed(3))) lengths.set((b[1] - b[0]).toFixed(3), b);
  const placements: Array<[number, number]> = [];
  let pos = runwayPosition(base, central[0], central[1], lo, hi);
  for (const [b0, b1] of lengths.values()) {
    const at = runwayPosition(base, b0, b1, lo, hi);
    if (b0 === central[0]) pos = at;
    // The position mirrored about the runway's middle as well, so the set is its own mirror image.
    const mirrored = lo + hi - at.a - base;
    for (const [bay, a] of [[b0, at.a], [lo + hi - b1, mirrored]] as const) {
      if (!placements.some(([, q]) => Math.abs(q - a) < EPS)) placements.push([bay, a]);
    }
  }
  for (const [bay, a] of placements) for (const span of cranes) for (const s of statesOf(span, h)) out.push(layout('runway', bay, [a, a + base], [s]));
  const count = craneCaseCount(cranes.length, positions.length, placements.length, craneStates(input));
  return {
    patterns: out,
    coverage: { cranes, states: craneStates(input), stations: atFrames, column: count.column, runway: count.runway },
    ...(pos.reached < pos.ideal * (1 - 1e-9) ? { runwayReach: { reached: pos.reached, ideal: pos.ideal } } : {}),
  };
}
