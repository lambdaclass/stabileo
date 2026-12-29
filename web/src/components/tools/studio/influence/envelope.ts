import { STEEL, type Section } from '../kit/catalog';
import type { Engine } from '../kit/engine.svelte';
import { WORKING } from '../beam/pick';
import { solveBeam, type BeamResult } from '../beam/solve';
import type { BeamState } from '../beam/state';
import { axles, track, type InfluenceState } from './state';

/** The beam with the vehicle where it is; the lane's load, which depends on the effect watched, is left out. */
export function crossed(s: InfluenceState, front: number, back = s.back): BeamState {
  const points = axles({ ...s, back }, front).filter(a => a.x >= 0 && a.x <= s.length);
  return { length: s.length, supports: s.supports, left: 'simple', right: 'simple', dead: 0, live: 0, on: s.supports.map(() => true).concat(true), points, code: s.code, section: s.section };
}

export type Envelope = {
  /** The largest sagging and hogging moment at each place as the vehicle crosses in both directions, kN·m. */
  points: [x: number, high: number, low: number][];
  high: { x: number; v: number }; low: { x: number; v: number };
  /** The largest deflection over what is allowed, with the section it was solved with. */
  sag: number;
};

const PLACES = 60, STOPS = 72;

/** Moments of every place of the beam while the vehicle crosses it. */
export function* envelopeOf(engine: Engine, s: InfluenceState, section: Section): Generator<void, Envelope> {
  const xs = Array.from({ length: PLACES + 1 }, (_, k) => s.length * k / PLACES), high = xs.map(() => 0), low = xs.map(() => 0);
  let sag = 0, top = { x: 0, v: 0 }, bottom = { x: 0, v: 0 };
  for (const back of s.vehicle === 'truck' ? [false, true] : [s.back]) {
    const [from, to] = track({ ...s, back });
    for (let j = 0; j <= STOPS; j++) {
      const r = solveBeam(engine, crossed(s, from + (to - from) * j / STOPS, back), section);
      sag = Math.max(sag, r.sagUse);
      if (r.sagging.v > top.v) top = r.sagging;
      if (r.hogging.v < bottom.v) bottom = r.hogging;
      momentsAt(r, xs).forEach((m, k) => { high[k] = Math.max(high[k], m); low[k] = Math.min(low[k], m); });
      yield;
    }
  }
  return { points: xs.map((x, k) => [x, high[k], low[k]]), high: top, low: bottom, sag };
}

function momentsAt(r: BeamResult, xs: readonly number[]): number[] {
  let k = 0;
  return xs.map(x => {
    while (k < r.moment.length - 2 && r.moment[k + 1][0] < x) k++;
    const [a, b] = [r.moment[k], r.moment[k + 1]];
    return b[0] - a[0] < 1e-12 ? a[1] : a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  });
}

/** The lightest section for the crossing vehicle, by its own effect: the lane and the weight of the deck are not in it. */
export function pickCrossing(s: InfluenceState, e: Envelope, by: Section, sections: readonly Section[]): Section | null {
  const most = Math.max(e.high.v, -e.low.v), limit = WORKING * STEEL[s.code].beam.fy;
  return sections.find(c => most / c.w / 1000 <= limit && e.sag * by.i / c.i <= 1) ?? null;
}
