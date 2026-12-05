import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, uiStore } from '..';

beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; });

function build() {
  const n = [[0, 0], [2, 0], [2, 2], [0, 2], [4, 0], [4, 2]].map(([x, y]) => modelStore.addNode(x!, y!, 0));
  const [n0, n1, n2, n3, n4, n5] = n as [number, number, number, number, number, number];
  const q = modelStore.addQuad([n0, n1, n2, n3], 1, .2);
  const kept = modelStore.addQuad([n1, n4, n5, n2], 1, .2);
  const p = modelStore.addPlate([n0, n1, n2], 1, .2);
  const e1 = modelStore.addElement(n0, n4), e2 = modelStore.addElement(n4, n5), e3 = modelStore.addElement(n2, n3);
  modelStore.addSupport(n0, 'pinned3d');
  modelStore.addSupport(n5, 'fixed3d');
  modelStore.addNodalLoad3D(n0, 0, 0, -1, 0, 0, 0);
  modelStore.addNodalLoad3D(n5, 0, 0, -2, 0, 0, 0);
  modelStore.addDistributedLoad3D(e1, 0, 0, -3, -3);
  modelStore.addDistributedLoad3D(e2, 0, 0, -4, -4);
  modelStore.addSurfaceLoad3D(q, 5);
  modelStore.addSurfaceLoad3D(kept, 6);
  modelStore.addSurfaceLoad3D(p, 7, 1, { on: 'plate' });
  modelStore.addThermalLoadQuad3D(q, 10);
  const g1 = modelStore.addGroup('all', 'selection', { nodes: [n0, n3, n5], elements: [e1, e2, e3], quads: [q, kept], plates: [p] });
  const g2 = modelStore.addGroup('corner', 'selection', { nodes: [n3] });
  modelStore.addConnector({ nodeI: n0, nodeJ: n5, kAxial: 1, kShear: 1, kMoment: 1, kShearZ: 1, kBendY: 1, kBendZ: 1 });
  modelStore.addConnector({ nodeI: n4, nodeJ: n5, kAxial: 1, kShear: 1, kMoment: 1, kShearZ: 1, kBendY: 1, kBendZ: 1 });
  modelStore.addFooting(n0);
  const strip = modelStore.addFooting(n5);
  modelStore.updateFooting(strip, { supportedNodeIds: [n0, n3, n4] });
  const column = modelStore.addFooting(n4);
  modelStore.updateFooting(column, { columnElementId: e1 });
  modelStore.setMassSource({ kind: 'custom', factors: [], points: [{ nodeId: n0, m: 2 }, { nodeId: n5, m: 3 }] });
  modelStore.addConstraint({ type: 'diaphragm', masterNode: n5, slaveNodes: [n0, n3, n4] });
  modelStore.addConstraint({ type: 'rigidLink', masterNode: n4, slaveNode: n3, dofs: [0] } as never);
  modelStore.addConstraint({ type: 'linearMPC', terms: [{ nodeId: n0, dof: 0, coefficient: 1 }, { nodeId: n4, dof: 0, coefficient: -1 }] } as never);
  modelStore.addConstraint({ type: 'equalDOF', masterNode: n5, slaveNode: n4, dofs: [0] });
  return { n0, n1, n2, n3, n4, n5, q, kept, p, e1, e2, e3, g1, g2, strip, column };
}

const state = () => ({
  snapshot: { ...modelStore.snapshot(), solvedWith: undefined },
  footings: [...modelStore.footings.values()].map(({ id, nodeId, supportedNodeIds, columnElementId, revision }) => ({ id, nodeId, supportedNodeIds, columnElementId, revision })),
});

describe('batch removal', () => {
  it('leaves the model as removing the same shells and nodes one by one does', () => {
    const m = build();
    const start = modelStore.snapshot();
    const revision = new Map([...modelStore.footings.values()].map((f) => [f.id, f.revision]));
    modelStore.batch(() => {
      modelStore.removeQuad(m.q);
      modelStore.removePlate(m.p);
      modelStore.removeNode(m.n0);
      modelStore.removeNode(m.n3);
    });
    const oneByOne = state();
    modelStore.clear(); historyStore.clear();
    modelStore.restore(start);
    modelStore.batch(() => {
      modelStore.removeShells({ quads: [m.q], plates: [m.p] });
      modelStore.removeNodes([m.n0, m.n3]);
    });
    const batch = state();
    expect(batch).toEqual(oneByOne);

    expect([...modelStore.nodes.keys()]).toEqual([m.n1, m.n2, m.n4, m.n5]);
    expect([...modelStore.quads.keys()]).toEqual([m.kept]);
    expect(modelStore.plates.size).toBe(0);
    expect([...modelStore.elements.keys()]).toEqual([m.e2]);
    expect([...modelStore.supports.values()].map((s) => s.nodeId)).toEqual([m.n5]);
    expect(modelStore.loads.map((l) => l.data)).toEqual([
      expect.objectContaining({ nodeId: m.n5 }),
      expect.objectContaining({ elementId: m.e2 }),
      expect.objectContaining({ quadId: m.kept }),
    ]);
    expect(modelStore.model.groups.get(m.g1)!.members).toEqual({ nodes: [m.n5], elements: [m.e2], quads: [m.kept], plates: [] });
    expect(modelStore.model.groups.get(m.g2)!.members).toEqual({ nodes: [] });
    expect([...modelStore.model.connectors.values()].map((c) => [c.nodeI, c.nodeJ])).toEqual([[m.n4, m.n5]]);
    const footings = new Map(batch.footings.map((f) => [f.id, f]));
    expect(footings.size).toBe(2);
    expect(footings.get(m.strip)).toMatchObject({ supportedNodeIds: [m.n4], revision: revision.get(m.strip)! + 2 });
    expect(footings.get(m.column)!.columnElementId).toBeUndefined();
    expect(footings.get(m.column)!.revision).toBe(revision.get(m.column)! + 1);
    expect(modelStore.model.massSource!.points).toEqual([{ nodeId: m.n5, m: 3 }]);
    expect(modelStore.model.constraints).toEqual([
      { type: 'diaphragm', masterNode: m.n5, slaveNodes: [m.n4] },
      { type: 'equalDOF', masterNode: m.n5, slaveNode: m.n4, dofs: [0] },
    ]);
  });

  it('is one undo step', () => {
    const m = build();
    const before = modelStore.snapshot();
    historyStore.clear();
    modelStore.removeShells({ quads: [m.q, m.kept], plates: [m.p] });
    expect(historyStore.undoCount).toBe(1);
    modelStore.removeNodes([m.n0, m.n3, m.n4]);
    expect(historyStore.undoCount).toBe(2);
    historyStore.undo(); historyStore.undo();
    expect(modelStore.snapshot()).toEqual(before);
  });
});
