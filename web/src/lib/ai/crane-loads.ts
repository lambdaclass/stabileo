/**
 * An overhead crane's loads on a generated shed's runway beams (ASCE 7-16 §4.9, as the AISC Design
 * Guide 7 applies them). The crane stands at one frame, in physical positions of the one bridge:
 * the trolley with its load at one rail, so that rail's wheels take the largest loads with impact and
 * the other rail's the least; one wheel over the frame (the column's largest reaction) or the wheels
 * placed for the runway's largest moment; the trolley at either rail. Each position carries a lateral
 * force of 20 % of the lifted load and trolley, half on each rail and half of that at each wheel, and
 * a longitudinal force of 10 % of the largest static wheel load at each wheel, both in either sense
 * together (the lateral one governs the frames, the longitudinal one the runway bracing). Each
 * pattern is taken on its own. Each wheel loads whichever beams it stands on.
 *
 * Not modelled: the torsion of the rail's eccentricity on the runway, the lateral force shared by the
 * runways' stiffness, the crane at other frames, the end-stop impact, fatigue. Pure: no store.
 */
import type { PlannedDistributed, PlannedNodal } from '../engine/loads/load-plan';
import type { EngineMessage } from '../codes/message';

export interface CraneInput {
  /** Rated capacity, t. */
  capacityT: number;
  /** Largest static wheel load, kN. */
  wheelLoadKn: number;
  /** Least static wheel load, kN, from the manufacturer; estimated when absent (`leastWheelLoadKn`). */
  leastWheelLoadKn?: number;
  /** Trolley and hoist, t. Default 0. */
  trolleyT?: number;
  /** End-truck wheel base, m. Default 3. */
  wheelBaseM?: number;
  /** A crane run from a cab or by radio takes 25 % impact; one from a pendant, 10 %. Default cab. */
  operation?: 'cab' | 'pendant';
}

export interface Runway { elementId: number; y0: number; y1: number; x: number; nodeAtY0: number; nodeAtY1: number }

export interface CranePattern {
  /** Where the crane stands: a wheel over the frame, or placed for the runway's largest moment. */
  key: 'column' | 'runway';
  /** The sense of the lateral force along X, and of the longitudinal one along Y. */
  sense: 1 | -1;
  /** The rail of each span the trolley stands at, whose wheels take the largest loads: the lower x or the higher. */
  heavy: 'low' | 'high';
  /** The wheels' positions along Y. */
  wheelsY: [number, number];
  distributed: Array<Omit<PlannedDistributed, 'caseType' | 'caseIndex'>>;
  nodal: Array<Omit<PlannedNodal, 'caseType' | 'caseIndex'>>;
}

export interface CranePlan { patterns: CranePattern[]; refusal?: EngineMessage }

const G = 9.81;
/** A wheel as a load over this length of beam, m: short enough to read as a point. */
export const WHEEL_PATCH = 0.1;
const EPS = 1e-6;
/** Two equal loads give a simply supported beam its largest moment astride the middle below this ratio of their spacing to the span; above it, one load at the middle (2 − √2). */
const PAIR_RATIO = 2 - Math.SQRT2;

/** Largest static wheel load estimated from the capacity alone: 0.95 kN per kN lifted, as in the AISC Design Guide 7 example (20 t, 21 m, cab). */
export function estimatedWheelLoadKn(capacityT: number): number {
  return Math.round(0.95 * capacityT * G);
}

export function craneImpact(op: CraneInput['operation']): number {
  return op === 'pendant' ? 0.1 : 0.25;
}

/**
 * The least wheel load, kN: the manufacturer's when given; else the largest less the lifted load and
 * trolley moved to the far rail and shared by its two wheels, which with no bridge weight given takes
 * the whole lifted load as the difference.
 */
export function leastWheelLoadKn(input: CraneInput): number {
  if (input.leastWheelLoadKn !== undefined) return input.leastWheelLoadKn;
  return Math.max(input.wheelLoadKn - ((input.capacityT + (input.trolleyT ?? 0)) * G) / 2, 0);
}

/** The wheels' positions along Y for each placement at the frame `y`, or why the runway cannot carry them. */
function placements(base: number, line: readonly Runway[], y: number): { column: [number, number]; runway: [number, number] } | EngineMessage {
  const lo = line[0]!.y0, hi = line[line.length - 1]!.y1;
  const pair = (a: number): [number, number] | null => (a + base <= hi + EPS ? [a, a + base] : a - base >= lo - EPS ? [a - base, a] : null);
  const bay = line.find((r) => Math.abs(r.y0 - y) < 1e-3) ?? line[0]!;
  const L = bay.y1 - bay.y0;
  const column = pair(y);
  const runway = base < PAIR_RATIO * L ? [bay.y0 + L / 2 - base / 4, bay.y0 + L / 2 + (3 * base) / 4] as [number, number] : pair(bay.y0 + L / 2);
  if (!column || !runway) return { key: 'ai.crane.refused.runway', params: { base, length: +(hi - lo).toFixed(2) } };
  return { column, runway };
}

/**
 * The patterns with the crane at the frame station `y`, over the runway lines given (two per span,
 * paired by x: the crane of a span rides on its two lines). A wheel base no runway can carry, or one
 * shorter than a wheel's patch, is refused with the reason and no pattern.
 */
export function cranePatterns(input: CraneInput, runways: readonly Runway[], y: number): CranePlan {
  const base = input.wheelBaseM ?? 3;
  if (!(base > WHEEL_PATCH)) return { patterns: [], refusal: { key: 'ai.crane.refused.wheelBase', params: { base, min: WHEEL_PATCH } } };
  const xs = [...new Set(runways.map((r) => r.x.toFixed(3)))].sort((a, b) => +a - +b);
  const lines = xs.map((x, k) => ({
    // A line left without a partner (an odd count) takes the largest loads in every pattern.
    side: k % 2 === 1 ? 'high' as const : k + 1 < xs.length ? 'low' as const : 'alone' as const,
    beams: runways.filter((r) => r.x.toFixed(3) === x).sort((p, q) => p.y0 - q.y0),
  }));
  if (!lines.length) return { patterns: [] };
  const at = placements(base, lines[0]!.beams, y);
  if ('key' in at) return { patterns: [], refusal: at };
  const heavyWheel = input.wheelLoadKn * (1 + craneImpact(input.operation));
  const lightWheel = leastWheelLoadKn(input);
  const lateralPerWheel = (0.2 * (input.capacityT + (input.trolleyT ?? 0)) * G) / 2 / 2;
  const longitudinalPerWheel = 0.1 * input.wheelLoadKn;
  const sides: Array<'low' | 'high'> = lines.some((l) => l.side === 'high') ? ['low', 'high'] : ['low'];
  const out: CranePattern[] = [];
  for (const key of ['column', 'runway'] as const) {
    for (const heavy of sides) {
      for (const sense of [1, -1] as const) {
        const p: CranePattern = { key, sense, heavy, wheelsY: at[key], distributed: [], nodal: [] };
        for (const line of lines) {
          const wheel = line.side === 'alone' || line.side === heavy ? heavyWheel : lightWheel;
          for (const yy of at[key]) {
            // The wheel's patch, kept on the runway, is shared by the beams it covers: over a frame, half on each.
            const lo = line.beams[0]!.y0, hi = line.beams[line.beams.length - 1]!.y1;
            const from = Math.min(Math.max(yy - WHEEL_PATCH / 2, lo), hi - WHEEL_PATCH), to = from + WHEEL_PATCH;
            const q = (v: number) => v / WHEEL_PATCH;
            for (const beam of line.beams) {
              const a = Math.max(from, beam.y0) - beam.y0, b = Math.min(to, beam.y1) - beam.y0;
              if (b - a <= EPS) continue;
              p.distributed.push({
                elementId: beam.elementId, frame: 'global', a, b,
                q: q(-wheel), qJ: q(-wheel),
                qX: q(sense * lateralPerWheel), qXJ: q(sense * lateralPerWheel),
                qY: q(sense * longitudinalPerWheel), qYJ: q(sense * longitudinalPerWheel),
              });
            }
          }
        }
        out.push(p);
      }
    }
  }
  return { patterns: out };
}
