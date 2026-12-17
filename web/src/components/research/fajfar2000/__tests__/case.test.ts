import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/fajfar-2000/reference-results/reference.json';
import {
  benchmark, capacity, demand, demandCurve, drawing, drawn, eventState, floors, hingeOrder, live, plasticInput, PATTERNS, reduction, replay,
  replayPush, spectrum, stateAt, transformation, type PatternKey, type Wasm,
} from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
type RefCase = (typeof reference.patterns.paper.n2)[number];

describe('Fajfar (2000), N2 in the page', () => {
  it('builds the pushover input exactly as model.py wrote it for the native test', () => {
    expect(plasticInput(benchmark.phi.paper)).toEqual(benchmark.sample);
  });

  it('computes the paper’s spectrum and reduction factor as reference.py does', () => {
    reference.spectra.periods.forEach((t, k) => {
      expect(Math.abs(spectrum(t, 1, 0.6) / benchmark.spectrum.g - reference.spectra.elastic[k])).toBeLessThan(1e-9);
      expect(Math.abs(reduction(4, t, 0.6) - reference.spectra.ductility4[k][0])).toBeLessThan(1e-9);
    });
    const { mStar, gamma } = transformation(benchmark.phi.paper);
    expect(rel(mStar, reference.paper.mStar)).toBeLessThan(1e-9);
    expect(rel(gamma, reference.paper.gamma)).toBeLessThan(1e-9);
  });

  it('turns the replay of every pattern into the N2 numbers of reference.py', () => {
    for (const key of PATTERNS) {
      const push = replayPush(key);
      const cap = capacity(push);
      for (const c of reference.patterns[key].n2 as RefCase[]) {
        const d = demand(cap, c.ag, c.tc);
        expect(rel(cap.fy, c.FyStar)).toBeLessThan(1e-8);
        expect(rel(cap.dy, c.DyStar)).toBeLessThan(1e-8);
        expect(rel(cap.tStar, c.TStar)).toBeLessThan(1e-8);
        expect(rel(d.mu, c.mu)).toBeLessThan(1e-8);
        expect(rel(d.dt, c.Dt)).toBeLessThan(1e-8);
        const f = floors(stateAt(push, d.dt).ux);
        f.floors.forEach((v, q) => expect(Math.abs(v - c.floors[q])).toBeLessThan(1e-8 * d.dt));
        f.drifts.forEach((v, q) => expect(Math.abs(v - c.drifts[q])).toBeLessThan(1e-8 * d.dt));
      }
    }
  });

  it('names the regime from the period and the strength', () => {
    const cap = capacity(replayPush('paper'));
    expect(demand(cap, 0.15, 0.6).regime).toBe('elastic');
    expect(demand(cap, 0.6, 0.6).regime).toBe('equal');
    const short = demand(cap, 0.6, 1.0);
    expect(short.regime).toBe('short');
    expect(short.sd).toBeGreaterThan(short.sde);
    expect(rel(short.mu, (short.r - 1) * (1.0 / cap.tStar) + 1)).toBeLessThan(1e-12);
  });

  it('follows the pushover event by event and past the mechanism', () => {
    const push = replayPush('paper');
    const order = hingeOrder(push);
    expect(order.length).toBe(push.events.reduce((s, e) => s + e.formed.length, 0));
    const last = push.events.length - 1;
    expect(eventState(push, last).hinges).toBe(order.length);
    const roof = push.events[last].ux[12];
    const past = stateAt(push, roof + 0.1);
    expect(past.past).toBe(true);
    expect(past.ux[12]).toBeCloseTo(roof + 0.1, 12);
    const { displacement, values } = drawn(past);
    expect(displacement.length).toBe(drawing().xy.length);
    expect(values.length).toBe(drawing().cells.length / 2);
    expect(Math.max(...values)).toBeCloseTo(1, 9);
  });

  it('draws demand spectra that stop at the chart’s edge', () => {
    const curve = demandCurve(0.6, 0.6, 2, 20);
    expect(curve[curve.length - 1][0]).toBeCloseTo(20, 9);
    expect(curve.every(([x]) => x <= 20 + 1e-9)).toBe(true);
    const elastic = demandCurve(0.6, 0.6, 1, 1e9);
    expect(elastic[0]).toEqual([0, 0.6]);
  });

  it('runs every pattern on the production WASM as the native replay did', async () => {
    const w = await engine();
    for (const key of PATTERNS as PatternKey[]) {
      const push = live(w, key);
      const want = replay.patterns[key];
      expect(push.events.length).toBe(want.events.length);
      push.phi.forEach((v, q) => expect(Math.abs(v - want.phi[q])).toBeLessThan(1e-9));
      push.events.forEach((e, k) => {
        const r = want.events[k];
        expect(e.formed).toEqual(r.formed);
        expect(rel(e.lambda, r.lambda)).toBeLessThan(1e-9);
        e.ux.forEach((v, q) => expect(Math.abs(v - r.ux[q])).toBeLessThan(1e-9));
        e.moments.forEach((m, q) => [0, 1].forEach((j) => expect(Math.abs(m[j] - r.moments[q][j])).toBeLessThan(1e-5)));
      });
      push.mechanism.ux.forEach((v, q) => expect(Math.abs(v - want.mechanism.ux[q])).toBeLessThan(1e-9));
    }
  });
});
