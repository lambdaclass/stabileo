import { describe, expect, it } from 'vitest';
import shared from '../../../../../../engine/tests/benchmarks/bazant_zhou_2002.json';
import reference from '../../../../../../research/case-studies/bazant-zhou-2002/reference-results/reference.json';
import { clamp, DEFAULT, dropInput, freeFall, IMPACT_NODE, impactInput, overload, pivotForce, plasticShear, PRINTED, release, replay, runDrop, runImpact, type Wasm } from '../case';

async function engine(): Promise<Wasm> {
  const solver = await import('../../../../lib/engine/wasm-solver');
  await solver.initSolver();
  return (await import('../../../../lib/wasm/dedaliano_engine.js')) as unknown as Wasm;
}

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('Bažant and Zhou (2002) in the page', () => {
  it('builds the fall and the impact exactly as model.py wrote them for the native test', () => {
    expect(dropInput(DEFAULT.massT * 1000, DEFAULT.fallM, DEFAULT.stiffnessGNm * 1e9)).toEqual(shared.drop);
    expect(impactInput(IMPACT_NODE)).toEqual(shared.impact);
  });

  it('evaluates the paper\'s closed forms as reference.py does', () => {
    const p = reference.paper;
    const i = PRINTED.impact;
    expect(rel(overload(i.massKg, i.fallM, i.stiffnessNPerM), p.overload.value)).toBeLessThan(1e-9);
    expect(rel(release(i.massKg, i.fallM), p.release.value)).toBeLessThan(1e-9);
    expect(rel(freeFall(PRINTED.freeFall.topM, PRINTED.freeFall.heapM), p.freeFall.value)).toBeLessThan(1e-9);
    expect(rel(pivotForce(PRINTED.pivot.massKg, 45), p.fmax.value)).toBeLessThan(1e-9);
    expect(rel(plasticShear(PRINTED.pivot.columns, PRINTED.pivot.mpMNm, PRINTED.pivot.h1M), p.fp.value)).toBeLessThan(1e-9);
  });

  it('runs the fall and the impact live in the engine to the reference and the replay', async () => {
    const w = await engine();
    const fall = runDrop(w, DEFAULT.massT * 1000, DEFAULT.fallM, DEFAULT.stiffnessGNm * 1e9);
    expect(rel(fall.overload, reference.drop.overload)).toBeLessThan(1e-8);
    const imp = runImpact(w, IMPACT_NODE);
    expect(rel(imp.period, reference.tower.periods[0])).toBeLessThan(1e-8);
    expect(rel(imp.meqFraction, reference.tower.meqFraction)).toBeLessThan(1e-8);
    expect(rel(imp.firstSwing, reference.tower.firstSwing)).toBeLessThan(1e-8);
    const scale = Math.max(...imp.nodeUx.map(Math.abs));
    imp.nodeUx.forEach((v, k) => expect(Math.abs(v - reference.tower.impactNodeUx[k]) / scale).toBeLessThan(1e-8));
    const frames = replay.tower.frames as number[][];
    imp.frames.forEach((f, k) => f.forEach((v, j) => expect(Math.abs(v - frames[k][j]) / scale).toBeLessThan(1e-6)));
  });

  it('reads URL parameters only inside their ranges', () => {
    expect(clamp('50', [10, 200])).toBe(50);
    expect(clamp('900', [10, 200])).toBe(200);
    expect(clamp('x', [10, 200])).toBeNull();
  });
});
