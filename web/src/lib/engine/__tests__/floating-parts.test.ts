import { describe, it, expect, beforeEach, vi } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../store';
import { floatingParts, freeDofs3D } from '../floating-parts';
import * as wasm from '../wasm-solver';
import { analyzeKinematics3D, MAX_DENSE_RANK_DOFS } from '../kinematic-3d';
import { instability } from '../../store/instability.svelte';
import type { SolverInput3D } from '../types-3d';

/** A space portal on two fixed bases, and a crane runway beside it on brackets that reach no node of it. */
function portalWithLooseRunway() {
  historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear();
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 6), c = modelStore.addNode(8, 0, 6), d = modelStore.addNode(8, 0, 0);
  modelStore.addElement(a, b); modelStore.addElement(b, c); modelStore.addElement(c, d);
  modelStore.addSupport(a, 'fixed3d' as never); modelStore.addSupport(d, 'fixed3d' as never);
  modelStore.addNodalLoad3D(c, 0, 0, -10, 0, 0, 0, 1);
  const r1 = modelStore.addNode(0.5, 0, 4.5), r2 = modelStore.addNode(0.5, 6, 4.5), k1 = modelStore.addNode(0, 0.01, 4.5);
  modelStore.addElement(r1, r2); modelStore.addElement(k1, r1);
  return { loose: [r1, r2, k1].sort((x, y) => x - y) };
}

const input = () => modelStore.buildSolverInput3D(false, false, { expandMemberOffsets: false, uncut: true }) as SolverInput3D;

describe('a part of the model joined to no support', () => {
  beforeEach(() => { instability.clear(); });

  it('is found by a walk over the connections, and springs and constraints count', () => {
    const { loose } = portalWithLooseRunway();
    expect(floatingParts(input())).toEqual([loose]);
    const sprung = input();
    sprung.supports.set(99, { nodeId: loose[0]!, rx: false, ry: false, rz: false, rrx: false, rry: false, rrz: false, kz: 1000 });
    expect(floatingParts(sprung)).toEqual([]);
    const tied = input();
    tied.constraints = [{ type: 'rigidLink', masterNode: 2, slaveNode: loose[0]!, dofs: [0, 1, 2, 3, 4, 5] } as never];
    expect(floatingParts(tied)).toEqual([]);
  });

  it('is refused by the combination solve before the engine, with its nodes named', () => {
    const { loose } = portalWithLooseRunway();
    const spy = vi.spyOn(wasm, 'solveMultiCase3D');
    const r = modelStore.solveCombinations3D(false, false, false);
    expect(typeof r).toBe('string');
    expect(r as string).toMatch(/Disconnected structure/);
    for (const id of loose) expect(r as string).toContain(String(id));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('is explained at once, part by part, without the dense rank check', () => {
    const { loose } = portalWithLooseRunway();
    const dense = vi.spyOn(wasm, 'analyzeKinematics3D');
    const r = instability.explain(false, false)!;
    expect(r.floatingParts).toEqual([loose]);
    expect(r.mechanismNodes).toEqual(loose);
    expect(r.isSolvable).toBe(false);
    expect(dense).not.toHaveBeenCalled();
    dense.mockRestore();
  });
});

describe('the dense rank check', () => {
  it('is not run past its size, and the solve\'s own message stands', () => {
    historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear();
    let prev = modelStore.addNode(0, 0, 0);
    modelStore.addSupport(prev, 'fixed3d' as never);
    for (let i = 1; i <= MAX_DENSE_RANK_DOFS / 6 + 2; i++) {
      const n = modelStore.addNode(i * 0.5, 0, 0);
      modelStore.addElement(prev, n);
      prev = n;
    }
    const big = input();
    expect(freeDofs3D(big)).toBeGreaterThan(MAX_DENSE_RANK_DOFS);
    const dense = vi.spyOn(wasm, 'analyzeKinematics3D');
    const r = analyzeKinematics3D(big);
    expect(r.rankAnalysis).toBe('unavailable');
    expect(dense).not.toHaveBeenCalled();
    expect(instability.explain(false, false)).toBeNull();
    dense.mockRestore();
  });
});

describe('parts apart, each on its own supports', () => {
  it('solve, by the single solve and by the combinations: only a part joined to no support is refused', () => {
    historyStore.clear(); uiStore.analysisMode = 'pro'; modelStore.clear();
    for (let i = 0; i < 3; i++) {
      const a = modelStore.addNode(4 * i, 0, 0), b = modelStore.addNode(4 * i, 0, 3);
      modelStore.addElement(a, b);
      modelStore.addSupport(a, 'fixed3d' as never);
      modelStore.addNodalLoad3D(b, 1, 0, -10, 0, 0, 0, 1);
    }
    expect(typeof modelStore.solveCombinations3D(false, false, false)).not.toBe('string');
    expect(floatingParts(input())).toEqual([]);
  });
});
