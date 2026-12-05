import { describe, it, expect, beforeAll } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../index';
import { deflectionChecks } from '../serviceability';
import { publishCombinations3D } from '../active-results';
import { crackingMoment } from '../../codes/cirsoc201/effective-inertia';
import * as wasmSolver from '../../engine/wasm-solver';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const mcr = crackingMoment(0.3, 0.6, 25);

function beam(pointMa: number) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const mat = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 0, fy: 25, fc: 25 });
  const sec = modelStore.addSection({ name: '30×60', a: 0.18, iy: 0.0054, iz: 0.00135, j: 0.0037, b: 0.3, h: 0.6, shape: 'rect' } as never);
  const a = modelStore.addNode(0, 0, 3), b = modelStore.addNode(6, 0, 3);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(b, 'pinned3d' as never);
  const e = modelStore.addElement(a, b, 'frame');
  modelStore.updateElementMaterial(e, mat); modelStore.updateElementSection(e, sec);
  modelStore.updateElement(e, { releaseI: { my: true, mz: false, t: false } } as never);
  modelStore.reinforcementTransaction((api) => api.setReinforcement(e, { regions: { bottomSpanLayers: [{ count: 4, diameter: 20, row: 0 }], topStartLayers: [{ count: 2, diameter: 12, row: 0 }], topEndLayers: [{ count: 2, diameter: 12, row: 0 }] } } as never));
  modelStore.setDeflectionLimits({ rules: [{ id: 1, scope: { kind: 'memberKind', value: 'beam' }, n: 250, direction: 'resultant' }] });
  const uniform = modelStore.addLoadCase('Uniform', 'D');
  const point = modelStore.addLoadCase('Point', 'D');
  modelStore.addDistributedLoad3D(e, 0, 0, -(8 * 0.6 * mcr) / 36, -(8 * 0.6 * mcr) / 36, undefined, undefined, uniform);
  modelStore.addPointLoadOnElement3D(e, 1.5, 0, -pointMa / 1.125, point);
  const sets = { uniform: modelStore.addCombination('Uniform', [{ caseId: uniform, factor: 1 }]), point: modelStore.addCombination('Point', [{ caseId: point, factor: 1 }]) };
  const under = (comboIds: number[]) => {
    modelStore.setResultScopes({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds }] });
    const r = modelStore.solveCombinations3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    publishCombinations3D(r);
    return deflectionChecks([e]).rows.get(e)!;
  };
  return { under, sets };
}

describe('the service set that governs a cracked beam', () => {
  it('is the one whose cracked deflection is largest, not the one whose gross deflection is', () => {
    const { under, sets } = beam(0.78 * mcr);
    const alone = { uniform: under([sets.uniform]), point: under([sets.point]) };
    expect(alone.uniform.measured).toBeGreaterThan(alone.point.measured);
    expect(alone.uniform.cracked!.Ie).toBeCloseTo(0.0054, 12);
    expect(alone.point.cracked!.Ie).toBeLessThan(0.0054 * 0.9);
    expect(alone.point.check.deltaTotal).toBeGreaterThan(alone.uniform.check.deltaTotal);
    const both = under([sets.uniform, sets.point]);
    expect(both.check.deltaTotal).toBeCloseTo(alone.point.check.deltaTotal, 12);
    expect(both.cracked!.Ma).toBeCloseTo(alone.point.cracked!.Ma, 9);
    expect(both.check.ratio).toBeCloseTo(alone.point.check.ratio, 12);
  });

  it('stays the gross one when the other set cracks too little to overtake it', () => {
    const { under, sets } = beam(0.6 * mcr);
    const alone = { uniform: under([sets.uniform]), point: under([sets.point]) };
    expect(alone.uniform.check.deltaTotal).toBeGreaterThan(alone.point.check.deltaTotal);
    const both = under([sets.uniform, sets.point]);
    expect(both.check.deltaTotal).toBeCloseTo(alone.uniform.check.deltaTotal, 12);
  });
});
