import type { Engine } from '../kit/engine.svelte';
import type { Section } from '../kit/catalog';
import { solveBeam } from './solve';
import { reach, type BeamState } from './state';

export type Goal = 'moment' | 'deflection';
export type Sweep = { support: number; goal: Goal; points: [x: number, v: number][]; best: { x: number; v: number } };

const SAMPLES = 40;
const GOLDEN = (Math.sqrt(5) - 1) / 2;

/** The largest moment (kN·m) or deflection (m) of the beam with one support at each position it can take, and the best of them. */
export function* sweep(engine: Engine, s: BeamState, section: Section, support: number, goal: Goal): Generator<void, Sweep | null> {
  const [from, to] = reach(s, support);
  if (to - from < 1e-9) return null;
  const at = (x: number) => {
    const r = solveBeam(engine, { ...s, supports: s.supports.map((v, k) => (k === support ? x : v)) }, section);
    return Math.abs(goal === 'moment' ? r.peak.v : r.sag.v);
  };
  const points: [number, number][] = [];
  for (let k = 0; k <= SAMPLES; k++) {
    const x = from + (to - from) * k / SAMPLES;
    points.push([x, at(x)]);
    yield;
  }
  const low = points.reduce((best, p, k) => (p[1] < points[best][1] ? k : best), 0);
  let a = points[Math.max(0, low - 1)][0], b = points[Math.min(SAMPLES, low + 1)][0];
  let c = b - GOLDEN * (b - a), d = a + GOLDEN * (b - a), fc = at(c), fd = at(d);
  for (let k = 0; k < 14; k++) {
    if (fc <= fd) { b = d; d = c; fd = fc; c = b - GOLDEN * (b - a); fc = at(c); }
    else { a = c; c = d; fc = fd; d = a + GOLDEN * (b - a); fd = at(d); }
    yield;
  }
  const refined = fc <= fd ? { x: c, v: fc } : { x: d, v: fd };
  const best = refined.v <= points[low][1] ? refined : { x: points[low][0], v: points[low][1] };
  return { support, goal, points, best };
}
