import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { wallDemands } from '../../rc-sheets/demands';
import type { AnalysisResults3D } from '../../engine/types-3d';

const H = 3, P = 10;

beforeAll(async () => { await initSolver(); });
beforeEach(() => { modelStore.clear(); uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false; });

function cantilever(load: { fx: number; fy: number }, reversed = false) {
  const mat = modelStore.addMaterial({ name: 'H-30', e: 30000, nu: 0.2, rho: 25, fy: 0 });
  const xs = [0, 0.5, 1], zs = [0, 0.5, 1, 1.5, 2, 2.5, 3];
  const id = xs.map((x) => zs.map((z) => modelStore.addNode(x, 0, z)));
  const quads: number[] = [];
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) { const c = [id[i]![j]!, id[i + 1]![j]!, id[i + 1]![j + 1]!, id[i]![j + 1]!]; quads.push(modelStore.addQuad((reversed ? c.reverse() : c) as [number, number, number, number], mat, 0.2)); }
  const base = xs.map((_, i) => id[i]![0]!);
  for (const n of base) modelStore.addSupport(n, 'fixed3d');
  xs.forEach((_, i) => { const share = i === 1 ? 0.5 : 0.25; modelStore.addNodalLoad3D(id[i]![zs.length - 1]!, load.fx * share, load.fy * share, 0, 0, 0, 0); });
  const result = modelStore.solve3D(false, false, true);
  if (!result || typeof result === 'string') throw new Error(String(result));
  const nodes = new Map([...modelStore.nodes.values()].map((n) => [n.id, { id: n.id, x: n.x, y: n.y, z: n.z ?? 0 }]));
  const shells = new Map(quads.map((q) => [q, { id: q, nodes: modelStore.quads.get(q)!.nodes, thickness: 0.2 }]));
  const [wall] = wallDemands({
    nodes, elements: new Map(), sections: new Map(), supportNodes: new Set(base),
    shells: { nodes, quads: shells }, sets: [{ name: 'U', result: result as AnalysisResults3D }],
    groups: [{ id: 1, name: 'W', kind: 'wall', elements: [], plates: [], quads }],
  } as never);
  return wall!.combos[0]!.global!;
}

describe('a wall\'s global cut balances a load normal to its plane', () => {
  it.skip.each([false, true])('known wrong result: #2670 carries the out-of-plane shear and overturning moment to the base (nodes reversed: %s)', (reversed) => {
    const g = cantilever({ fx: 0, fy: P }, reversed);
    expect(g.vy).toBeCloseTo(-P, 1);
    expect(g.mx).toBeCloseTo(P * H, 0);
    expect(Math.abs(g.vx)).toBeLessThan(1e-6 * P);
  });

  it('keeps the in-plane cut, which the membrane stresses already carry', () => {
    const g = cantilever({ fx: P, fy: 0 });
    expect(g.vx).toBeCloseTo(-P, 1);
    expect(Math.abs(g.vy)).toBeLessThan(1e-6 * P);
    expect(Math.abs(g.mx)).toBeLessThan(1e-6 * P * H);
  });
});
