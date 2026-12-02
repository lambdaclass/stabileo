import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore, type Load } from '../model.svelte';
import { historyStore } from '../history.svelte';
import '../index';
import type { Constraint3D } from '../../engine/types-3d';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); });
beforeEach(() => { modelStore.clear(); historyStore.clear(); });

function threeLinks() {
  const n = [0, 1, 2, 3, 4, 5].map((i) => modelStore.addNode(i, 0, 0));
  for (let i = 0; i < 3; i++) modelStore.addConstraint({ type: 'equalDOF', masterNode: n[2 * i]!, slaveNode: n[2 * i + 1]!, dofs: [0] } as Constraint3D);
  return n;
}

describe('a bulk edit publishes every write to the constraint and load lists', () => {
  it('keeps a constraint replaced by index inside a bulk edit', () => {
    const n = threeLinks();
    modelStore.bulkMutate(() => modelStore.replaceConstraint(1, { type: 'equalDOF', masterNode: n[2]!, slaveNode: n[3]!, dofs: [0, 1, 2] } as Constraint3D));
    expect(modelStore.constraints).toHaveLength(3);
    expect(modelStore.constraints[1]).toEqual({ type: 'equalDOF', masterNode: n[2]!, slaveNode: n[3]!, dofs: [0, 1, 2] });
    expect(modelStore.constraints[0]).toEqual({ type: 'equalDOF', masterNode: n[0]!, slaveNode: n[1]!, dofs: [0] });
  });

  it('keeps a constraint removed by index inside a bulk edit, and only that one', () => {
    const n = threeLinks();
    const before = modelStore.constraints;
    modelStore.bulkMutate(() => modelStore.removeConstraint(1));
    expect(modelStore.constraints).not.toBe(before);
    expect(modelStore.constraints.map((c) => (c as { slaveNode: number }).slaveNode)).toEqual([n[1]!, n[5]!]);
  });

  it('keeps a replace and a remove in the same bulk edit, and leaves the list as it was for an out-of-range index', () => {
    const n = threeLinks();
    const before = modelStore.constraints;
    modelStore.bulkMutate(() => modelStore.removeConstraint(7));
    expect(modelStore.constraints).toBe(before);
    modelStore.bulkMutate(() => {
      modelStore.replaceConstraint(0, { type: 'equalDOF', masterNode: n[0]!, slaveNode: n[1]!, dofs: [2] } as Constraint3D);
      modelStore.removeConstraint(2);
    });
    expect(modelStore.constraints).toEqual([
      { type: 'equalDOF', masterNode: n[0]!, slaveNode: n[1]!, dofs: [2] },
      { type: 'equalDOF', masterNode: n[2]!, slaveNode: n[3]!, dofs: [0] },
    ]);
  });

  it('keeps a constraint and a load appended after the list was replaced inside a bulk edit', () => {
    const n = threeLinks();
    const node = n[0]!;
    modelStore.bulkMutate(() => {
      modelStore.removeConstraint(0);
      modelStore.addConstraint({ type: 'equalDOF', masterNode: n[4]!, slaveNode: n[5]!, dofs: [1] } as Constraint3D);
      modelStore.addLoadEntry({ type: 'nodal3d', data: { id: 0, nodeId: node, fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0, caseId: 1 } } as Load);
      modelStore.replaceLoads([...modelStore.loads]);
      modelStore.addLoadEntry({ type: 'nodal3d', data: { id: 0, nodeId: node, fx: 1, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } } as Load);
    });
    expect(modelStore.constraints).toHaveLength(3);
    expect(modelStore.constraints[2]).toEqual({ type: 'equalDOF', masterNode: n[4]!, slaveNode: n[5]!, dofs: [1] });
    expect(modelStore.loads.map((l) => (l.data as { fz: number }).fz)).toEqual([-5, 0]);
    expect(modelStore.loadsByTarget().of.node.get(node)).toHaveLength(2);
  });

  it('copies a list assigned inside a bulk edit before writing into it, and publishes the writes', () => {
    const n = threeLinks();
    const node = n[0]!;
    const load = (fz: number) => ({ type: 'nodal3d', data: { id: 0, nodeId: node, fx: 0, fy: 0, fz, mx: 0, my: 0, mz: 0, caseId: 1 } } as Load);
    modelStore.addLoadEntry(load(-5));
    const suppliedLoads = Object.freeze([...modelStore.model.loads]);
    const suppliedLinks = Object.freeze([...modelStore.model.constraints]);
    const loadsBefore = JSON.parse(JSON.stringify(suppliedLoads));
    const linksBefore = JSON.parse(JSON.stringify(suppliedLinks));
    modelStore.bulkMutate(() => {
      modelStore.model.loads = suppliedLoads;
      modelStore.addLoadEntry(load(3));
      modelStore.model.constraints = suppliedLinks;
      modelStore.addConstraint({ type: 'equalDOF', masterNode: n[4]!, slaveNode: n[5]!, dofs: [2] } as Constraint3D);
    });
    expect(modelStore.loads.map((l) => (l.data as { fz: number }).fz)).toEqual([-5, 3]);
    expect(modelStore.constraints.map((c) => (c as { dofs: number[] }).dofs)).toEqual([[0], [0], [0], [2]]);
    expect(suppliedLoads).toEqual(loadsBefore);
    expect(suppliedLinks).toEqual(linksBefore);

    const links = Object.freeze([...modelStore.model.constraints]);
    modelStore.bulkMutate(() => {
      modelStore.model.constraints = links;
      modelStore.replaceConstraint(0, { type: 'equalDOF', masterNode: n[0]!, slaveNode: n[1]!, dofs: [1] } as Constraint3D);
    });
    const afterReplace = Object.freeze([...modelStore.model.constraints]);
    modelStore.bulkMutate(() => {
      modelStore.model.constraints = afterReplace;
      modelStore.removeConstraint(3);
    });
    expect(modelStore.constraints.map((c) => (c as { dofs: number[] }).dofs)).toEqual([[1], [0], [0]]);
    expect(links.map((c) => (c as { dofs: number[] }).dofs)).toEqual([[0], [0], [0], [2]]);
    expect(afterReplace.map((c) => (c as { dofs: number[] }).dofs)).toEqual([[1], [0], [0], [2]]);
  });
});
