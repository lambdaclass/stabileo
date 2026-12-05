import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import { mergeCollinear } from '../merge-collinear';

beforeEach(() => { modelStore.clear(); historyStore.clear(); });

function fourSegments(): { segs: number[]; inner: number[] } {
  modelStore.restore({
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 8, y: 0, z: 0 }]],
    materials: [[1, { id: 1, name: 'S', e: 200000, nu: 0.3, rho: 78.5 }]],
    sections: [[1, { id: 1, name: 'IPE', a: 0.00539, iz: 1.94e-5, iy: 1.42e-6, j: 1.2e-7, shape: 'I' }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [], loads: [], loadCases: [{ id: 1, type: 'D', name: 'D' }], combinations: [],
    nextId: { node: 10, material: 10, section: 10, element: 10, support: 10, load: 1 },
  } as never);
  modelStore.subdivideElement(1, 4);
  const segs = [...modelStore.elements.values()].sort((a, b) => modelStore.nodes.get(a.nodeI)!.x - modelStore.nodes.get(b.nodeI)!.x).map((e) => e.id);
  historyStore.clear();
  return { segs, inner: segs.slice(0, 3).map((id) => modelStore.elements.get(id)!.nodeJ) };
}

const holders: Array<[string, (s: ReturnType<typeof fourSegments>) => void, Record<string, number>, number]> = [
  ['a support', ({ inner }) => { modelStore.addSupport(inner[1]!, 'pinned'); }, { nodeBusy: 1 }, 2],
  ['a nodal load', ({ inner }) => { modelStore.addNodalLoad3D(inner[1]!, 0, 0, -5, 0, 0, 0, 1); }, { nodeBusy: 1 }, 2],
  ['a third member', ({ inner }) => { modelStore.addElement(inner[1]!, modelStore.addNode(4, 3, 0)); }, { nodeBusy: 1 }, 3],
  ['a shell corner', ({ inner }) => {
    const n = [modelStore.addNode(4, 0, 2), modelStore.addNode(5, 0, 2), modelStore.addNode(5, 0, 0)];
    modelStore.addQuad([inner[1]!, n[0]!, n[1]!, n[2]!], 1, 0.2);
  }, { nodeBusy: 1 }, 2],
  ['a triangular shell corner', ({ inner }) => { modelStore.addPlate([inner[1]!, modelStore.addNode(4, 0, 2), modelStore.addNode(5, 0, 2)], 1, 0.2); }, { nodeBusy: 1 }, 2],
  ['a connector', ({ inner }) => { modelStore.addConnector({ nodeI: inner[1]!, nodeJ: modelStore.addNode(4, 0, -1), kAxial: 1000 }); }, { nodeBusy: 1 }, 2],
  ['a constraint', ({ inner }) => { modelStore.addConstraint({ type: 'equalDof', masterNode: inner[1]!, slaveNode: modelStore.addNode(4, 0, -1), dofs: [0] } as never); }, { nodeBusy: 1 }, 2],
  ['a footing', ({ inner }) => { modelStore.addFooting(inner[1]!); }, { nodeBusy: 1 }, 2],
  ['a time-history force', ({ inner }) => { modelStore.model.dynamics = { timeHistory: { forces: [{ nodeId: inner[1]! }] } } as never; }, { nodeBusy: 1 }, 2],
  ['a point mass', ({ inner }) => { modelStore.model.massSource = { points: [{ nodeId: inner[1]! }] } as never; }, { nodeBusy: 1 }, 2],
  ['a thermal load on one side only', ({ segs }) => { modelStore.addThermalLoad(segs[0]!, 20); modelStore.addThermalLoad(segs[1]!, 20); }, { thermal: 1 }, 2],
];

describe('merging through the one node something holds', () => {
  for (const [what, hold, refused, elements] of holders) {
    it(`stops only at the node ${what} holds, and merges through the others`, () => {
      const s = fourSegments();
      hold(s);
      const r = mergeCollinear(s.segs);
      expect(r.refused).toEqual(refused);
      expect(r.removedNodes).toBe(2);
      expect(r.merged.map((m) => m.absorbed)).toEqual([1, 1]);
      expect(modelStore.elements.size).toBe(elements);
      expect(modelStore.nodes.has(s.inner[1]!)).toBe(true);
      expect(modelStore.nodes.has(s.inner[0]!)).toBe(false);
      expect(modelStore.nodes.has(s.inner[2]!)).toBe(false);
    });
  }

  it('stops at both ends of the one member with a tendon, and merges the free pair', () => {
    const s = fourSegments();
    modelStore.addLoadEntry({ type: 'prestress3d', data: { id: 90, elementId: s.segs[1]!, force: 500, eI: 0, eM: -0.2, eJ: 0 } } as never);
    const r = mergeCollinear(s.segs);
    expect(r.refused).toEqual({ prestress: 2 });
    expect(r.merged.map((m) => m.absorbed)).toEqual([1]);
    expect([...s.inner].map((n) => modelStore.nodes.has(n))).toEqual([true, true, false]);
  });

  it('merges all four when nothing holds an inner node', () => {
    const s = fourSegments();
    const r = mergeCollinear(s.segs);
    expect(r.refused).toEqual({});
    expect(r.merged).toEqual([{ elementId: s.segs[0], absorbed: 3 }]);
    expect(modelStore.elements.size).toBe(1);
  });
});
