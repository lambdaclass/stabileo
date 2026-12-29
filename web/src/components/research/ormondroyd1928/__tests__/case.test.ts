import { describe, expect, it } from 'vitest';
import reference from '../../../../../../research/benchmarks/ormondroyd-1928/reference-results/reference.json';
import {
  benchmark, brockZeta, curves, defaults, displaced, drawing, fixedPoints, FRAMES, history, isDefaultSystem, live, model, modes, optimum,
  optimumTuning, peaks, replay, replayRun, response, system, withGamma, type System, type Wasm,
} from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
const D = benchmark.page.default as System;

describe('Ormondroyd and Den Hartog (1928), the absorber in the page', () => {
  it('builds every sample model exactly as model.py wrote it for the native test', () => {
    for (const sample of benchmark.samples) expect(model(sample.system as System)).toEqual(sample.solver);
  });

  it('maps the default parameters back to the paper’s system of Fig. 12 with c = 0.32', () => {
    const s = system(defaults());
    expect(rel(s.c, D.c)).toBeLessThan(1e-14);
    expect(s.p).toBeCloseTo(D.p, 12);
    expect(isDefaultSystem(defaults())).toBe(true);
    expect(isDefaultSystem({ ...defaults(), zeta: 0.2 })).toBe(false);
  });

  it('gives the replay from the production WASM: curves, peaks, modes, frames and the start from rest', async () => {
    const w = await engine();
    const c = curves(w, D);
    for (const key of ['damped', 'undamped', 'locked', 'none'] as const) {
      c[key].forEach((v, k) => expect(Math.abs(v - replay.frf[key][k])).toBeLessThan(2e-6 * Math.max(1, v)));
    }
    peaks(w, D).forEach(([r, v], k) => {
      expect(Math.abs(r - replay.peaks[k][0])).toBeLessThan(1e-8);
      expect(rel(v, replay.peaks[k][1])).toBeLessThan(1e-8);
    });
    modes(w, D).forEach(([r, x], k) => {
      expect(Math.abs(r - replay.modes[k][0])).toBeLessThan(1e-8);
      expect(Math.abs(x - replay.modes[k][1])).toBeLessThan(1e-8);
    });
    const x1 = response(w, D, FRAMES, 2);
    const x2 = response(w, D, FRAMES, 3);
    replay.frames.forEach((f, k) => {
      [x1[k][0], x1[k][1], x2[k][0], x2[k][1]].forEach((v, i) => expect(Math.abs(v - f[i])).toBeLessThan(2e-6));
    });
    const h = history(w, D, benchmark.page.forcing);
    h.forEach((v, k) => expect(Math.abs(v - replay.history.with[k])).toBeLessThan(2e-4));
    expect(h.length).toBe(reference.page.history.with.length);
  }, 60_000);

  it('finds the optimum damping of the default case as the native test does', async () => {
    const w = await engine();
    const o = await optimum(w, D);
    expect(o).not.toBeNull();
    expect(rel(o![0], replay.optimum[0])).toBeLessThan(1e-7);
    expect(rel(o![1], replay.optimum[1])).toBeLessThan(1e-9);
    expect(rel(o![1], reference.fig13.optimum.amplitude)).toBeLessThan(1e-9);
  }, 120_000);

  it('runs the whole live computation for a new case, and its curves pass through the fixed points', async () => {
    const w = await engine();
    const p = { ...defaults(), mu: 0.1, tuning: optimumTuning(0.1), zeta: brockZeta(0.1) };
    const t0 = performance.now();
    const run = await live(w, p, () => false);
    const ms = performance.now() - t0;
    expect(run).not.toBeNull();
    expect(ms).toBeLessThan(30_000);
    const [P, Q] = fixedPoints(0.1, optimumTuning(0.1));
    for (const g of [0.05, 0.5, 2]) {
      const [a, b] = response(w, withGamma(system(p), g), [P[0], Q[0]]).map(([x, y]) => Math.hypot(x, y));
      expect(rel(a, P[1])).toBeLessThan(1e-8);
      expect(rel(b, Q[1])).toBeLessThan(1e-8);
    }
    expect(run!.optimum![1]).toBeGreaterThan(P[1] * (1 - 1e-9));
  }, 120_000);

  it('draws the masses moving with their nodes and the springs stretching between them', () => {
    const d = drawing({ ...defaults(), mainZeta: 0.02 });
    const u = displaced(d, 1, -2);
    d.part.forEach((pt, i) => {
      const v = u[2 * i + 1];
      if (pt === 0) expect(v).toBe(0);
      else if (pt === 1) expect(v).toBe(1);
      else if (pt === 2) expect(v).toBe(-2);
      else expect(v).toBeGreaterThanOrEqual(-2);
    });
    expect(d.cells.length % 2).toBe(0);
    expect(Math.max(...d.cells)).toBeLessThan(d.part.length);
    const b = drawing({ ...defaults(), location: 'absolute' });
    expect(b.part.some((pt) => pt === 100 + 20)).toBe(true);
  });

  it('starts from the replay', () => {
    const r = replayRun();
    expect(r.params).toEqual(defaults());
    expect(r.optimum![1]).toBe(replay.optimum[1]);
  });
});
