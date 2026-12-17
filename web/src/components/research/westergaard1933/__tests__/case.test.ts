import { describe, expect, it } from 'vitest';
import shared from '../../../../../../engine/tests/benchmarks/westergaard_1933.json';
import reference from '../../../../../../research/benchmarks/westergaard-1933/reference-results/reference.json';
import {
  addedMass, baseStress, beamPeriod, clamp, combine, DEFAULT, FT, linearBase, live, loadCases, LOADS, phase, pressure, replay, replayRun, resonanceDepth,
  series, solverFor, type Wasm,
} from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.max(Math.abs(b), 1e-300);
const TON_FT = (2000 * shared.units.lbf) / 1000 / FT;
const TON = (2000 * shared.units.lbf) / 1000;

describe('Westergaard (1933) in the page', () => {
  it('builds the slice exactly as model.py wrote it for the native test', () => {
    expect(solverFor(DEFAULT.depth)).toEqual(shared.sample);
  });

  it('builds the four load cases and the body of water as model.py does (the earthquake loads and masses to its ten digits)', () => {
    const cases = loadCases(DEFAULT.depth, DEFAULT.period);
    for (const k of LOADS) {
      const ours = cases[k];
      const theirs = shared.loads[k];
      expect(ours.map((l) => l.data.nodeId)).toEqual(theirs.map((l) => l.data.nodeId));
      const scale = Math.max(...theirs.map((l) => Math.abs(l.data.fx) + Math.abs(l.data.fy)));
      ours.forEach((l, i) => {
        expect(Math.abs(l.data.fx - theirs[i].data.fx) / scale).toBeLessThan(1e-9);
        expect(Math.abs(l.data.fy - theirs[i].data.fy) / scale).toBeLessThan(1e-9);
      });
    }
    const added = addedMass(DEFAULT.depth);
    expect(added.map((a) => a.nodeId)).toEqual(shared.addedMass.map((a) => a.nodeId));
    added.forEach((a, i) => expect(rel(a.massX, shared.addedMass[i].massX)).toBeLessThan(1e-9));
  });

  it('sums the paper\'s series to Table 2 (h = 600 ft, T = 4/3 s) as reference.py does', () => {
    const h = 600 * FT;
    const s = series(h, DEFAULT.period, 200000);
    const col = reference.paper.table2['600'];
    expect(rel(s.q0 / TON_FT / (600 * 600), col['3'])).toBeLessThan(1e-9);
    expect(rel(s.m0 / TON / 600 ** 3, col['5'])).toBeLessThan(1e-9);
    expect(rel(s.p0 / (TON_FT / FT) / 600, col['1'])).toBeLessThan(1e-9);
    expect(rel(pressure(h, DEFAULT.period, h / 2, 200000) / s.p0, reference.paper.halfDepthRatio)).toBeLessThan(1e-6);
    expect(rel(resonanceDepth(1) / FT, reference.paper.quarterWaveFt)).toBeLessThan(1e-9);
    expect(rel(beamPeriod(200 * FT), reference.paper.beamPeriodS)).toBeLessThan(1e-9);
  });

  it('runs live in the engine to the replay, and the replay matches reference.py', async () => {
    const w = await engine();
    const run = live(w, DEFAULT.depth, DEFAULT.period);
    for (const k of LOADS) {
      const ours = run.statics[k];
      const theirs = replay.statics[k];
      const su = Math.max(...theirs.ux.map(Math.abs), ...theirs.uy.map(Math.abs));
      ours.ux.forEach((v, i) => expect(Math.abs(v - theirs.ux[i]) / su).toBeLessThan(1e-6));
      ours.uy.forEach((v, i) => expect(Math.abs(v - theirs.uy[i]) / su).toBeLessThan(1e-6));
      const ss = Math.max(...theirs.syy.map(Math.abs));
      ours.syy.forEach((v, i) => expect(Math.abs(v - theirs.syy[i]) / ss).toBeLessThan(1e-6));
      const rr = reference.dam.statics[k].reactions;
      const sr = Math.max(...rr.flat().map(Math.abs));
      ours.reactions.forEach((r, i) => r.forEach((v, j) => expect(Math.abs(v - rr[i][j]) / sr).toBeLessThan(1e-8)));
    }
    run.modes!.empty.forEach((m, i) => expect(rel(m.period, reference.dam.modes.empty.periods[i])).toBeLessThan(1e-8));
    run.modes!.full.forEach((m, i) => expect(rel(m.period, reference.dam.modes.full.periods[i])).toBeLessThan(1e-8));
    const water = run.statics.water;
    expect(rel(-water.reactions.reduce((s, r) => s + r[0], 0), series(DEFAULT.depth, DEFAULT.period, 200000).q0)).toBeLessThan(1e-8);
  });

  it('combines the cases by superposition and reads the base', () => {
    const run = replayRun();
    const still = combine(run, 0, 1);
    const shaken = combine(run, DEFAULT.alpha, 1);
    const n = still.reactions.reduce((s, r) => s + r[1], 0);
    expect(rel(n, -shared.loads.gravity.reduce((s, l) => s + l.data.fy, 0))).toBeLessThan(1e-6);
    const hx = shaken.reactions.reduce((s, r) => s + r[0], 0);
    const applied = ['hydrostatic', 'inertia', 'water'].reduce((s, k) => s + (k === 'hydrostatic' ? 1 : DEFAULT.alpha) * shared.loads[k as 'water'].reduce((a, l) => a + l.data.fx, 0), 0);
    expect(rel(-hx, applied)).toBeLessThan(1e-6);
    const stress = baseStress(shaken, DEFAULT.depth);
    const b = 0.8 * DEFAULT.depth;
    const n2 = stress.reduce((s, p, i) => s + p.s * (i === 0 || i === stress.length - 1 ? b / 24 : b / 12), 0);
    expect(rel(-n2, n)).toBeLessThan(1e-6);
    const lin = linearBase(shaken, DEFAULT.depth);
    expect(lin.heel).toBeGreaterThan(linearBase(still, DEFAULT.depth).heel);
    expect(phase(0)).toBeCloseTo(-1, 12);
    expect(phase(24)).toBeCloseTo(1, 12);
  });

  it('reads URL parameters only inside their ranges', () => {
    expect(clamp('0.2', [0, 0.3])).toBe(0.2);
    expect(clamp('9', [0, 0.3])).toBe(0.3);
    expect(clamp('x', [0, 0.3])).toBeNull();
    expect(clamp(undefined, [0, 0.3])).toBeNull();
  });
});
