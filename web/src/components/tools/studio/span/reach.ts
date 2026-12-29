import { STEEL, type Section } from '../kit/catalog';
import type { Engine } from '../kit/engine.svelte';
import { WORKING } from '../beam/pick';
import { solveBeam } from '../beam/solve';
import { LENGTH, beamOf, stretch, type SpanId, type SpanState } from './state';

/** At each length, the bending stress and the deflection as shares of what the beam may take. */
export type Reach = { points: { length: number; bending: number; sag: number }[]; /** The longest beam that holds; null when the load is nil. */ longest: number | null };

const SAMPLES = 36;

/** How hard one profile works at every length the tool offers, under the same loads. */
export function* reachOf(engine: Engine, id: SpanId, s: SpanState, section: Section): Generator<void, Reach> {
  const [from, to] = LENGTH[id], working = WORKING * STEEL[s.code].beam.fy;
  const at = (length: number) => { const r = solveBeam(engine, beamOf(id, stretch(s, length)), section); return { length, bending: r.stress / working, sag: r.sagUse }; };
  const use = (p: { bending: number; sag: number }) => Math.max(p.bending, p.sag);
  const points: Reach['points'] = [];
  for (let k = 0; k <= SAMPLES; k++) { points.push(at(from + (to - from) * k / SAMPLES)); yield; }
  if (points.every(p => use(p) === 0)) return { points, longest: null };
  const over = points.findIndex(p => use(p) > 1);
  if (over < 0) return { points, longest: to };
  if (over === 0) return { points, longest: 0 };
  let a = points[over - 1].length, b = points[over].length;
  for (let k = 0; k < 14; k++) { const middle = (a + b) / 2; if (use(at(middle)) > 1) b = middle; else a = middle; yield; }
  return { points, longest: a };
}
