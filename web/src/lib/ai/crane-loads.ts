/**
 * Overhead cranes' loads on a generated shed's runway beams (ASCE 7-16 §4.9, as the AISC Design
 * Guide 7 applies them). One crane rides each span that has one (all by default), on its two
 * runway lines, and each moves on its own. A crane stands at one frame with its trolley at either
 * rail, so that rail's wheels take the largest loads with impact and the other rail's the least.
 * Lateral force: 20 % of the lifted load and trolley, half on each rail, half of that at each wheel.
 * Longitudinal force: 10 % of the largest static wheel load at each wheel.
 *
 * The positions taken, each a pattern on its own:
 *  - over a column (one wheel on the frame): every combination of the cranes' trolley sides (with two
 *    spans: both towards the central column, both towards the ends, and the two mixed), and, where
 *    there are several cranes, each crane alone at the frame with the others away; lateral and
 *    longitudinal forces in all four combinations of their senses, the same for every crane (forces
 *    of one sense add in the frame and the bracing, which those patterns govern);
 *  - for the runway's largest moment: every rail with the largest wheels once (all trolleys at the
 *    lower x, all at the higher x), lateral and longitudinal in either sense (a simply supported
 *    runway reads the magnitude).
 *
 * Not modelled: the torsion of the rail's eccentricity on the runway, the lateral force shared by
 * the runways' stiffness, the cranes at other frames, the end-stop impact, fatigue. Pure: no store.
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
  /** Where the cranes stand: a wheel over the frame, or placed for the runway's largest moment. */
  key: 'column' | 'runway';
  /** The sense of the lateral force along X. */
  sense: 1 | -1;
  /** The sense of the longitudinal force along Y. */
  along: 1 | -1;
  /** Each crane at the frame (by span, 1-based) and the rail its trolley stands at; a crane not listed is away. */
  trolleys: Array<{ span: number; heavy: 'low' | 'high' }>;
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

/** Every combination of trolley sides for the cranes listed. */
function sideSets(spans: readonly number[]): Array<Array<{ span: number; heavy: 'low' | 'high' }>> {
  let out: Array<Array<{ span: number; heavy: 'low' | 'high' }>> = [[]];
  for (const span of spans) out = out.flatMap((set) => (['low', 'high'] as const).map((heavy) => [...set, { span, heavy }]));
  return out;
}

/**
 * The patterns with the cranes at the frame station `y`, over the runway lines given (paired by x
 * into spans, one crane per span listed in `spans`, 1-based; all spans when absent). A wheel base no
 * runway can carry, or one no longer than a wheel's patch, is refused with the reason and no pattern.
 */
export function cranePatterns(input: CraneInput, runways: readonly Runway[], y: number, spans?: readonly number[]): CranePlan {
  const base = input.wheelBaseM ?? 3;
  if (!(base > WHEEL_PATCH)) return { patterns: [], refusal: { key: 'ai.crane.refused.wheelBase', params: { base, min: WHEEL_PATCH } } };
  const xs = [...new Set(runways.map((r) => r.x.toFixed(3)))].sort((a, b) => +a - +b);
  if (!xs.length) return { patterns: [] };
  if (xs.length % 2 === 1) return { patterns: [], refusal: { key: 'ai.crane.refused.lines', params: { n: xs.length } } };
  const lines = xs.map((x, k) => ({ span: Math.floor(k / 2) + 1, side: k % 2 === 0 ? 'low' as const : 'high' as const, beams: runways.filter((r) => r.x.toFixed(3) === x).sort((p, q) => p.y0 - q.y0) }));
  const all = [...new Set(lines.map((l) => l.span))];
  const cranes = (spans?.length ? spans : all).filter((n) => all.includes(n));
  if (!cranes.length) return { patterns: [], refusal: { key: 'ai.crane.refused.spans', params: { spans: (spans ?? []).join(', '), n: all.length } } };
  const at = placements(base, lines[0]!.beams, y);
  if ('key' in at) return { patterns: [], refusal: at };
  const heavyWheel = input.wheelLoadKn * (1 + craneImpact(input.operation));
  const lightWheel = leastWheelLoadKn(input);
  const lateralPerWheel = (0.2 * (input.capacityT + (input.trolleyT ?? 0)) * G) / 2 / 2;
  const longitudinalPerWheel = 0.1 * input.wheelLoadKn;
  const q = (v: number) => v / WHEEL_PATCH;
  const layout = (key: CranePattern['key'], trolleys: CranePattern['trolleys'], sense: 1 | -1, along: 1 | -1): CranePattern => {
    const p: CranePattern = { key, sense, along, trolleys, wheelsY: at[key], distributed: [], nodal: [] };
    for (const line of lines) {
      const crane = trolleys.find((tr) => tr.span === line.span);
      if (!crane) continue;
      const wheel = line.side === crane.heavy ? heavyWheel : lightWheel;
      for (const yy of at[key]) {
        // The wheel's patch, kept on the runway, is shared by the beams it covers: over a frame, half on each.
        const lo = line.beams[0]!.y0, hi = line.beams[line.beams.length - 1]!.y1;
        const from = Math.min(Math.max(yy - WHEEL_PATCH / 2, lo), hi - WHEEL_PATCH), to = from + WHEEL_PATCH;
        for (const beam of line.beams) {
          const a = Math.max(from, beam.y0) - beam.y0, b = Math.min(to, beam.y1) - beam.y0;
          if (b - a <= EPS) continue;
          p.distributed.push({
            elementId: beam.elementId, frame: 'global', a, b,
            q: q(-wheel), qJ: q(-wheel),
            qX: q(sense * lateralPerWheel), qXJ: q(sense * lateralPerWheel),
            qY: q(along * longitudinalPerWheel), qYJ: q(along * longitudinalPerWheel),
          });
        }
      }
    }
    return p;
  };
  const signs: Array<[1 | -1, 1 | -1]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const out: CranePattern[] = [];
  const columnSets = [...sideSets(cranes), ...(cranes.length > 1 ? cranes.flatMap((n) => sideSets([n])) : [])];
  for (const set of columnSets) for (const [sense, along] of signs) out.push(layout('column', set, sense, along));
  for (const heavy of ['low', 'high'] as const) for (const [sense, along] of [[1, 1], [-1, -1]] as Array<[1 | -1, 1 | -1]>) out.push(layout('runway', cranes.map((span) => ({ span, heavy })), sense, along));
  return { patterns: out };
}
