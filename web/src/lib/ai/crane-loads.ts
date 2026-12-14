/**
 * An overhead crane's loads on a generated shed's runway beams, from the manufacturer's wheel load:
 * vertical with impact (25 % cab or radio, 10 % pendant), lateral 20 % of the lifted load and trolley
 * shared by the two runways, longitudinal 10 % of the wheel loads (ASCE 7-16 §4.9, as the AISC
 * Design Guide 7 applies them). The crane stands at one frame in two positions, each a pattern taken
 * on its own: one wheel over the frame (the column's largest reaction) and the two wheels astride the
 * bay's middle (the runway's largest moment), each with the lateral thrust in either sense.
 * Pure: no store.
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
 * The patterns at one frame station `y`, over the runway lines given (two per span: the crane of a
 * span rides on its two lines). Lines without a beam in the bay after `y` are skipped.
 */
export function cranePatterns(input: CraneInput, runways: readonly Runway[], y: number): CranePattern[] {
  const wheel = input.wheelLoadKn * (1 + craneImpact(input.operation));
  const base = input.wheelBaseM ?? 3;
  const lateralPerLine = (0.2 * (input.capacityT + (input.trolleyT ?? 0)) * G) / 2;
  const longitudinalPerLine = 0.1 * 2 * input.wheelLoadKn;
  const lines = [...new Set(runways.map((r) => r.x.toFixed(3)))].map((x) => runways.filter((r) => r.x.toFixed(3) === x));
  const out: CranePattern[] = [];
  for (const key of ['column', 'runway'] as const) {
    for (const sense of [1, -1] as const) {
      const p: CranePattern = { key, sense, distributed: [], nodal: [] };
      for (const line of lines) {
        const bay = line.find((r) => Math.abs(r.y0 - y) < 1e-3);
        if (!bay) continue;
        const L = bay.y1 - bay.y0;
        const at = key === 'column' ? [0, base] : [L / 2 - base / 4, L / 2 + (3 * base) / 4];
        for (const s of at) {
          if (s < 0 || s > L) continue;
          const a = Math.min(Math.max(s - WHEEL_PATCH / 2, 0), L - WHEEL_PATCH);
          p.distributed.push({ elementId: bay.elementId, q: -wheel / WHEEL_PATCH, qJ: -wheel / WHEEL_PATCH, a, b: a + WHEEL_PATCH, frame: 'global' });
        }
        p.nodal.push({ nodeId: bay.nodeAtY0, fx: sense * lateralPerLine, fy: longitudinalPerLine, fz: 0 });
      }
      if (p.distributed.length) out.push(p);
    }
  }
  return out;
}
