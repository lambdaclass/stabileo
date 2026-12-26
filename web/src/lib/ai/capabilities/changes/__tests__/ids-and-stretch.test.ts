import { describe, expect, it } from 'vitest';
import '../../../../store/index';
import { applyChanges } from '../apply';
import { entries, loadsOf } from '../snap';

const model = () => ({
  analysisMode: '3d',
  nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }], [3, { id: 3, x: 6, y: 0, z: 4 }], [4, { id: 4, x: 6, y: 0, z: 0 }], [5, { id: 5, x: 12, y: 0, z: 4 }], [6, { id: 6, x: 12, y: 0, z: 0 }]],
  materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
  sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iy: 0.0000836, iz: 0.00000604, j: 0.0000002, h: 0.3, b: 0.15 }]],
  elements: [[1, 1, 2], [2, 2, 3], [3, 4, 3], [4, 3, 5], [5, 6, 5]].map(([id, nodeI, nodeJ]) => [id, { id, type: 'frame', nodeI, nodeJ, materialId: 1, sectionId: 1 }]),
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }], [3, { id: 3, nodeId: 6, type: 'fixed3d' }]],
  loads: [{ type: 'distributed3d', data: { id: 1, elementId: 4, qYI: 0, qYJ: 0, qZI: -5, qZJ: -5 } }, { type: 'nodal3d', data: { id: 2, nodeId: 5, fx: 10, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 } }],
});
const at = (snap: Record<string, unknown>, id: number) => { const n = entries(snap, 'nodes').find(([i]) => i === id)![1]; return [n.x, n.y, n.z]; };

describe('what is added after something was taken out', () => {
  it('never takes the number of what left: its members, loads and support do not pass to it', () => {
    const { snapshot } = applyChanges(model(), [
      { do: 'remove', what: 'node', where: { ids: [5, 6] } },
      { do: 'add', what: 'member', data: { from: [6, 0, 4], to: [6, 0, 8], section: 'IPE 300' } },
    ]);
    const fresh = entries(snapshot, 'nodes').map(([id]) => id).filter((id) => id > 4);
    expect(fresh).toEqual([7]);
    expect(entries(snapshot, 'elements').map(([id]) => id)).toEqual([1, 2, 3, 6]);
    expect(entries(snapshot, 'supports').map(([, s]) => s.nodeId)).toEqual([1, 4]);
    expect(loadsOf(snapshot)).toEqual([]);
  });

  it('holds for a member swapped in the same edit: the load of the old one goes with it', () => {
    const { snapshot } = applyChanges(model(), [
      { do: 'remove', what: 'member', where: { ids: [4, 5] } },
      { do: 'add', what: 'member', data: { from: 3, to: [10, 0, 4], section: 'IPE 300' } },
    ]);
    expect(entries(snapshot, 'elements').map(([id]) => id)).toEqual([1, 2, 3, 6]);
    expect(loadsOf(snapshot)).toEqual([]);
  });

  it('holds for a load case: the loads of the one taken out do not land in the new one', () => {
    const base = { ...model(), loadCases: [{ id: 1, type: 'D', name: 'Dead' }, { id: 2, type: 'L', name: 'Live' }], combinations: [{ id: 1, name: 'U1', factors: [{ caseId: 1, factor: 1.2 }, { caseId: 2, factor: 1.6 }] }] };
    base.loads = base.loads.map((l) => ({ ...l, data: { ...l.data, caseId: 2 } })) as never;
    const { snapshot } = applyChanges(base, [
      { do: 'remove', what: 'load_case', where: { name: 'Live' } },
      { do: 'add', what: 'load_case', data: { name: 'Wind', type: 'W' } },
    ]);
    expect((snapshot.loadCases as Array<{ id: number; name: string }>).map((c) => [c.id, c.name])).toEqual([[1, 'Dead'], [3, 'Wind']]);
    expect(loadsOf(snapshot)).toEqual([]);
    expect((snapshot.combinations as Array<{ factors: unknown }>)[0]!.factors).toEqual([{ caseId: 1, factor: 1.2 }]);
  });

  it('holds for what the same edit added and took out', () => {
    const { snapshot } = applyChanges(model(), [
      { do: 'add', what: 'member', data: { from: 2, to: 4, section: 'IPE 300' } },
      { do: 'add', what: 'load', data: { type: 'distributed3d', member: 6, qZI: -9, qZJ: -9 } },
      { do: 'remove', what: 'member', where: { ids: [6] } },
      { do: 'add', what: 'member', data: { from: 1, to: 3, section: 'IPE 300' } },
    ]);
    expect(entries(snapshot, 'elements').map(([id]) => id)).toEqual([1, 2, 3, 4, 5, 7]);
    expect(loadsOf(snapshot).some((l) => l.data.elementId === 7)).toBe(false);
  });
});

describe('a length of the model made longer', () => {
  it('keeps the proportions inside it and moves what is beyond', () => {
    const { snapshot, counts } = applyChanges(model(), [{ do: 'set', what: 'node', where: {}, data: { stretch: { axis: 'x', from: [0, 6], to: [0, 9] } } }]);
    expect([1, 2, 3, 4, 5, 6].map((id) => at(snapshot, id)[0])).toEqual([0, 0, 9, 9, 15, 15]);
    expect(at(snapshot, 2)).toEqual([0, 0, 4]);
    expect(counts).toEqual([{ kind: 'node', added: 0, changed: 4, removed: 0 }]);
  });
  it('works on the nodes picked only, and on any axis of the model', () => {
    const { snapshot } = applyChanges(model(), [{ do: 'set', what: 'node', where: { z: [4, 4] }, data: { stretch: { axis: 'z', from: [0, 4], to: [0, 5] } } }]);
    expect([1, 2, 3, 4].map((id) => at(snapshot, id)[2])).toEqual([0, 5, 5, 0]);
  });
  it('is refused with what it takes when it is not a length', () => {
    for (const stretch of [{ axis: 'w', from: [0, 1], to: [0, 2] }, { axis: 'x', from: [1, 1], to: [0, 2] }, { axis: 'x', from: [0, 1] }, { axis: 'x', from: [0, 1], to: [2, 1] }]) {
      expect(() => applyChanges(model(), [{ do: 'set', what: 'node', where: {}, data: { stretch } }])).toThrow(/stretch must be \{axis/);
    }
  });
});
