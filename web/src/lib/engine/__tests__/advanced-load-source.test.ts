import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { buildSolverInput3D } from '../solver-service';
import { loadSourceOptions, loadSourceNotice, loadSourceRefusal, withLoadSource, type LoadSource } from '../advanced-load-source';
import type { SolverInput3D } from '../types-3d';

beforeEach(() => modelStore.clear());

function portal(combinations: unknown[] = [{ id: 1, name: '1.2D+1.6L', factors: [{ caseId: 1, factor: 1.2 }, { caseId: 2, factor: 1.6 }] }]) {
  modelStore.restore({
    nodes: [[1, 0, 0, 0], [2, 0, 0, 4], [3, 6, 0, 4], [4, 6, 0, 0]].map(([id, x, y, z]) => [id, { id, x, y, z }]),
    materials: [[1, { id: 1, name: 'S', e: 200_000, nu: 0.3, rho: 0 }]],
    sections: [[1, { id: 1, name: 'S', a: 0.01, iz: 1e-5, iy: 8e-5, j: 1e-6 }]],
    elements: [[1, 1, 2], [2, 2, 3], [3, 4, 3]].map(([id, nodeI, nodeJ]) => [id, { id, type: 'frame', nodeI, nodeJ, materialId: 1, sectionId: 1 }]),
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]],
    loads: [], loadCases: [{ id: 1, type: 'D', name: 'D' }, { id: 2, type: 'L', name: 'L' }], combinations,
    nextId: { node: 10, material: 10, section: 10, element: 10, support: 10, load: 1 },
  } as never);
  modelStore.addNodalLoad3D(2, 0, 0, -100, 0, 0, 0, 1);
  modelStore.addNodalLoad3D(3, 0, 0, -50, 0, 0, 0, 2);
}

const model = () => modelStore.model as never;
const input = (): SolverInput3D => buildSolverInput3D({ ...modelStore.model, loads: modelStore.loads } as never, false, false, { expandMemberOffsets: false })!;
const fz = (i: SolverInput3D) => i.loads.reduce((sum, l) => sum + ((l.data as { fz?: number }).fz ?? 0), 0);

describe('the loads an advanced analysis runs on', () => {
  it('offers every case unfactored first, then the combinations, then the cases', () => {
    portal();
    expect(loadSourceOptions(modelStore.model.loadCases, modelStore.model.combinations).map((o) => o.value))
      .toEqual(['all', 'combo:1', 'case:1', 'case:2']);
  });

  it('takes every case unfactored as the input already has them', () => {
    portal();
    const base = input();
    expect(withLoadSource(model(), base, 'all', false, false)).toBe(base);
    expect(fz(base)).toBeCloseTo(-150);
  });

  it('every case of a static and spectral model means the static ones at factor 1.0 and no spectral load', () => {
    portal([]);
    modelStore.model.loadCases = [...modelStore.model.loadCases, { id: 3, type: 'E', name: 'Ex', spectral: { source: { kind: 'code' }, factors: { x: 1, y: 0, z: 0 }, rule: 'cqc', xi: 0.05, scale: 1 } } as never];
    const all = withLoadSource(model(), input(), 'all', false, false);
    const fzOf = (nodeId: number) => all.loads.filter((l) => (l.data as { nodeId?: number }).nodeId === nodeId).reduce((sum, l) => sum + ((l.data as { fz?: number }).fz ?? 0), 0);
    expect(fzOf(2)).toBe(-100);
    expect(fzOf(3)).toBe(-50);
    expect(all.loads).toHaveLength(2);
    expect(loadSourceNotice(model(), 'all')).toBe('proAnalysis.loadsAllSkipsSpectral');
    expect(loadSourceRefusal(model(), 'case:3')).toBe('proAnalysis.loadsSpectral');
  });

  it('takes one case alone', () => {
    portal();
    expect(fz(withLoadSource(model(), input(), 'case:2', false, false))).toBeCloseTo(-50);
  });

  it('takes a combination with its factors', () => {
    portal();
    expect(fz(withLoadSource(model(), input(), 'combo:1', false, false))).toBeCloseTo(1.2 * -100 + 1.6 * -50);
  });

  it('refuses what is not one static load state', () => {
    const base = {
      loadCases: [{ id: 1, type: 'D', name: 'D' }, { id: 2, type: 'E', name: 'E', spectral: {} }, { id: 3, type: 'L', name: 'L' }],
      combinations: [{ id: 1, name: 'srss', method: 'srss', factors: [{ caseId: 1, factor: 1 }] }, { id: 2, name: 'D+E', factors: [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }] }],
      loads: [{ type: 'displacement3d', data: { id: 1, nodeId: 1, dz: -0.01, caseId: 3 } }],
    } as never;
    const refusal = (s: LoadSource) => loadSourceRefusal(base, s);
    expect(refusal('all')).toBeNull();
    expect(refusal('case:1')).toBeNull();
    expect(refusal('combo:1')).toBe('proAnalysis.loadsNotLinear');
    expect(refusal('combo:2')).toBe('proAnalysis.loadsSpectral');
    expect(refusal('case:3')).toBe('proAnalysis.loadsImposed');
    expect(refusal('combo:9')).toBe('proAnalysis.loadsGone');
    const orphan = { ...(base as object), combinations: [{ id: 3, name: 'D+X', factors: [{ caseId: 1, factor: 1 }, { caseId: 99, factor: 1.5 }] }] } as never;
    expect(loadSourceRefusal(orphan, 'combo:3'), 'a combination naming a deleted case is not solved short of it').toBe('proAnalysis.loadsGone');
    expect(() => withLoadSource(base, { loads: [] } as never, 'combo:1', false, false)).toThrow('proAnalysis.loadsNotLinear');
  });

  it('says that every static case leaves the spectral cases out, and says nothing when there are none', () => {
    const withSpectral = { loadCases: [{ id: 1, type: 'D', name: 'D' }, { id: 2, type: 'E', name: 'E', spectral: {} }], combinations: [], loads: [] } as never;
    const without = { loadCases: [{ id: 1, type: 'D', name: 'D' }], combinations: [], loads: [] } as never;
    expect(loadSourceNotice(withSpectral, 'all')).toBe('proAnalysis.loadsAllSkipsSpectral');
    expect(loadSourceNotice(withSpectral, 'case:1')).toBeNull();
    expect(loadSourceNotice(without, 'all')).toBeNull();
  });
});
