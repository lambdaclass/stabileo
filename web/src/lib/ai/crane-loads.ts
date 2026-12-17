/**
 * An overhead crane's loads on a generated shed's runway beams, from the manufacturer's wheel load
 * (ASCE 7-16 §4.9, as the AISC Design Guide 7 applies them): the largest wheel loads with impact
 * (25 % cab or radio, 10 % pendant) on one rail of the span and the least on the other, with the
 * trolley and the lifted load at the far end; a lateral 20 % of the lifted load and trolley, half on
 * each rail, at its wheels; and a longitudinal 10 % of the largest wheel loads on each rail. The
 * crane stands at one frame: one wheel over the frame with the largest loads on either rail (the
 * columns and the frame), and the two wheels astride the bay's middle with the largest loads on
 * both rails (each runway's largest moment); each with the lateral force in either sense, each a
 * pattern taken on its own. Pure: no store.
 */
import type { PlannedDistributed, PlannedNodal } from '../engine/loads/load-plan';

export interface CraneInput {
  /** Rated capacity, t. */
  capacityT: number;
  /** Largest static wheel load, kN, from the manufacturer. */
  wheelLoadKn: number;
  /** Trolley and hoist, t. Default 0. */
  trolleyT?: number;
  /** End-truck wheel base, m. Default 3. */
  wheelBaseM?: number;
  /** A crane run from a cab or by radio takes 25 % impact; one from a pendant, 10 %. Default cab. */
  operation?: 'cab' | 'pendant';
}

export interface Runway { elementId: number; y0: number; y1: number; x: number; nodeAtY0: number; nodeAtY1: number }

export interface CranePattern {
  key: 'column' | 'runway';
  sense: 1 | -1;
  /** Which rail of each span takes the largest wheel loads: the one at the lower x, the higher, or both. */
  heavy: 'low' | 'high' | 'both';
  distributed: Array<Omit<PlannedDistributed, 'caseType' | 'caseIndex'>>;
  nodal: Array<Omit<PlannedNodal, 'caseType' | 'caseIndex'>>;
}

const G = 9.81;
/** A wheel as a load over this length of beam, m: short enough to read as a point. */
const WHEEL_PATCH = 0.1;

/** Largest static wheel load estimated from the capacity alone: 0.95 kN per kN lifted, as in the AISC Design Guide 7 example (20 t, 21 m, cab). */
export function estimatedWheelLoadKn(capacityT: number): number {
  return Math.round(0.95 * capacityT * G);
}

export function craneImpact(op: CraneInput['operation']): number {
  return op === 'pendant' ? 0.1 : 0.25;
}

/**
 * The least wheel load, kN: the largest less the lifted load and trolley moved to the far rail and
 * shared by its two wheels. With no bridge weight given, the difference is the whole lifted load.
 */
export function leastWheelLoadKn(input: CraneInput): number {
  return Math.max(input.wheelLoadKn - ((input.capacityT + (input.trolleyT ?? 0)) * G) / 2, 0);
}

/**
 * The patterns at one frame station `y`, over the runway lines given (two per span, paired by x: the
 * crane of a span rides on its two lines). Lines without a beam in the bay after `y` are skipped.
 */
export function cranePatterns(input: CraneInput, runways: readonly Runway[], y: number): CranePattern[] {
  const heavyWheel = input.wheelLoadKn * (1 + craneImpact(input.operation));
  const lightWheel = leastWheelLoadKn(input);
  const base = input.wheelBaseM ?? 3;
  const lateralPerLine = (0.2 * (input.capacityT + (input.trolleyT ?? 0)) * G) / 2;
  const longitudinalPerLine = 0.1 * 2 * input.wheelLoadKn;
  const xs = [...new Set(runways.map((r) => r.x.toFixed(3)))].sort((a, b) => +a - +b);
  const lines = xs.map((x, k) => ({ low: k % 2 === 0 && k + 1 < xs.length, high: k % 2 === 1, beams: runways.filter((r) => r.x.toFixed(3) === x) }));
  const layouts: Array<[CranePattern['key'], CranePattern['heavy']]> = [['column', 'low'], ['column', 'high'], ['runway', 'both']];
  const out: CranePattern[] = [];
  for (const [key, heavy] of layouts) {
    for (const sense of [1, -1] as const) {
      const p: CranePattern = { key, sense, heavy, distributed: [], nodal: [] };
      for (const line of lines) {
        const bay = line.beams.find((r) => Math.abs(r.y0 - y) < 1e-3);
        if (!bay) continue;
        const isHeavy = heavy === 'both' || (heavy === 'low' ? !line.high : !line.low);
        const wheel = isHeavy ? heavyWheel : lightWheel;
        const L = bay.y1 - bay.y0;
        const at = (key === 'column' ? [0, base] : [L / 2 - base / 4, L / 2 + (3 * base) / 4]).filter((s) => s >= 0 && s <= L);
        for (const s of at) {
          const a = Math.min(Math.max(s - WHEEL_PATCH / 2, 0), L - WHEEL_PATCH);
          const lateral = (sense * lateralPerLine) / at.length / WHEEL_PATCH;
          p.distributed.push({ elementId: bay.elementId, q: -wheel / WHEEL_PATCH, qJ: -wheel / WHEEL_PATCH, qX: lateral, qXJ: lateral, a, b: a + WHEEL_PATCH, frame: 'global' });
        }
        p.nodal.push({ nodeId: bay.nodeAtY0, fx: 0, fy: longitudinalPerLine, fz: 0 });
      }
      if (p.distributed.length) out.push(p);
    }
  }
  return out;
}
