import { describe, expect, it } from 'vitest';
import '../../../store/index';
import { applyChanges } from '../../capabilities/changes/apply';
import { beyondSelection, footprintOf, reachesBeyond } from '../footprint';
import { hasStructure, snapshotErrors } from '../snapshot-checks';

const frame = () => ({
  analysisMode: '3d',
  nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }], [3, { id: 3, x: 6, y: 0, z: 4 }], [4, { id: 4, x: 6, y: 0, z: 0 }]],
  materials: [[1, { id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
  sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iy: 0.0000836, iz: 0.00000604, j: 0.0000002, h: 0.3, b: 0.15 }]],
  elements: [[1, 1, 2], [2, 2, 3], [3, 4, 3]].map(([id, nodeI, nodeJ]) => [id, { id, type: 'frame', nodeI, nodeJ, materialId: 1, sectionId: 1 }]),
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }], [2, { id: 2, nodeId: 4, type: 'fixed3d' }]],
  loads: [{ type: 'nodal3d', data: { id: 1, nodeId: 3, fx: 10, fy: 0, fz: 0, mx: 0, my: 0, mz: 0 } }],
}) as Record<string, unknown>;

const NONE = { added: 0, changed: 0, removed: 0 };

describe('what a draft does to the members on the canvas', () => {
  it('is nothing for the same model, however its rows were written', () => {
    const again = JSON.parse(JSON.stringify(frame())) as Record<string, unknown>;
    (again.elements as Array<[number, Record<string, unknown>]>)[0]![1] = { sectionId: 1, materialId: 1, nodeJ: 2, nodeI: 1, type: 'frame', id: 1 };
    expect(footprintOf(frame(), again)).toEqual({ added: 0, changed: 0, removed: 0, same: 3, touched: [], supports: NONE, loads: NONE });
  });
  it('counts what an edit adds, changes and takes out, and a member whose end moved as changed', () => {
    const { snapshot } = applyChanges(frame(), [
      { do: 'set', what: 'member', where: { ids: [2] }, data: { section: 'IPE 400' } },
      { do: 'add', what: 'member', data: { from: [6, 0, 4], to: [12, 0, 4], section: 'IPE 300' } },
      { do: 'add', what: 'support', where: { x: [12, 12] }, data: { type: 'pinned3d' } },
    ]);
    expect(footprintOf(frame(), snapshot)).toEqual({ added: 1, changed: 1, removed: 0, same: 2, touched: [2, 4], supports: { added: 1, changed: 0, removed: 0 }, loads: NONE });
    const moved = applyChanges(frame(), [{ do: 'set', what: 'node', where: { ids: [3] }, data: { z: 5 } }]).snapshot;
    expect(footprintOf(frame(), moved)).toMatchObject({ changed: 2, same: 1, touched: [2, 3] });
    expect(footprintOf(frame(), applyChanges(frame(), [{ do: 'remove', what: 'member', where: { ids: [2] } }]).snapshot)).toMatchObject({ removed: 1, same: 2 });
  });
  it('sees a section redefined under the members that use it', () => {
    const after = frame();
    (after.sections as Array<[number, Record<string, unknown>]>)[0]![1].a = 0.01;
    expect(footprintOf(frame(), after)).toMatchObject({ changed: 3, same: 0 });
  });
});

describe('what a draft does to supports and loads', () => {
  it('counts a load taken out and two supports changed while every member stays as it was', () => {
    const { snapshot } = applyChanges(frame(), [
      { do: 'remove', what: 'load', where: {} },
      { do: 'set', what: 'support', where: {}, data: { type: 'pinned3d' } },
    ]);
    expect(footprintOf(frame(), snapshot)).toEqual({ added: 0, changed: 0, removed: 0, same: 3, touched: [], supports: { added: 0, changed: 2, removed: 0 }, loads: { added: 0, changed: 0, removed: 1 } });
  });
  it('counts a load added and one whose value changed', () => {
    const more = applyChanges(frame(), [{ do: 'add', what: 'load', data: { member: 2, type: 'distributed3d', qZI: -5, qZJ: -5, frame: 'global' } }]).snapshot;
    expect(footprintOf(frame(), more).loads).toEqual({ added: 1, changed: 0, removed: 0 });
    const other = frame();
    (other.loads as Array<{ data: Record<string, unknown> }>)[0]!.data.fx = 25;
    expect(footprintOf(frame(), other).loads).toEqual({ added: 0, changed: 1, removed: 0 });
  });
});

describe('what a draft changes beyond the selection it was asked with', () => {
  const selected = { elements: [2], nodes: [] };
  const within = (changes: unknown[]) => beyondSelection(frame(), applyChanges(frame(), changes as never).snapshot, selected);

  it('is nothing when only the selected member changes, with what stands on it', () => {
    const b = within([
      { do: 'set', what: 'member', where: { ids: [2] }, data: { section: 'IPE 400' } },
      { do: 'set', what: 'load', where: {}, data: { fx: 25 } },
      { do: 'add', what: 'load', data: { member: 2, type: 'distributed3d', qZI: -5, qZJ: -5, frame: 'global' } },
    ]);
    expect(b).toEqual({ members: [], supports: 0, loads: 0 });
    expect(reachesBeyond(b)).toBe(false);
  });
  it('names every other member a change of all of them reaches', () => {
    const b = within([{ do: 'set', what: 'member', where: {}, data: { section: 'IPE 400' } }]);
    expect(b.members).toEqual([1, 3]);
    expect(reachesBeyond(b)).toBe(true);
  });
  it('sees the members that share a section redefined under the selected one', () => {
    const after = frame();
    (after.sections as Array<[number, Record<string, unknown>]>)[0]![1].a = 0.01;
    expect(beyondSelection(frame(), after, selected).members).toEqual([1, 3]);
  });
  it('counts a member taken out, a support changed and a load put on what was not selected', () => {
    const b = within([
      { do: 'remove', what: 'member', where: { ids: [3] } },
      { do: 'set', what: 'support', where: {}, data: { type: 'pinned3d' } },
      { do: 'add', what: 'load', data: { member: 1, type: 'distributed3d', qZI: -5, qZJ: -5, frame: 'global' } },
    ]);
    expect(b.members).toEqual([3]);
    expect(b.supports).toBe(2);
    expect(b.loads).toBe(1);
  });
  it('does not count what is new: a member added and the support under its new node', () => {
    const b = within([
      { do: 'add', what: 'member', data: { from: [6, 0, 4], to: [12, 0, 4], section: 'IPE 300' } },
      { do: 'add', what: 'support', where: { x: [12, 12] }, data: { type: 'pinned3d' } },
    ]);
    expect(b).toEqual({ members: [], supports: 0, loads: 0 });
  });
  it('takes a selected node as its own: a load on it is within, one on another node is not', () => {
    const onNode = (nodeId: number) => beyondSelection(frame(), applyChanges(frame(), [{ do: 'add', what: 'load', data: { node: nodeId, type: 'nodal3d', fz: -5 } }]).snapshot, { elements: [], nodes: [2] });
    expect(onNode(2).loads).toBe(0);
    expect(onNode(3).loads).toBe(1);
  });
  it('a load on a slab that was there is outside any selection of members; one on a new slab is not', () => {
    const slab: Record<string, unknown> & { quads: unknown[] } = { ...frame(), quads: [[1, { id: 1, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }]] };
    const load = (quadId: number, q: number) => ({ type: 'surface3d', data: { id: 90 + quadId, quadId, q } });
    const selected = { elements: [1], nodes: [] };
    expect(beyondSelection(slab, { ...slab, loads: [...(slab.loads as unknown[]), load(1, -3)] }, selected).loads).toBe(1);
    const loaded = { ...slab, loads: [...(slab.loads as unknown[]), load(1, -3)] };
    expect(beyondSelection(loaded, { ...loaded, loads: [...(slab.loads as unknown[]), load(1, -5)] }, selected).loads, 'changed').toBe(1);
    expect(beyondSelection(loaded, slab, selected).loads, 'removed').toBe(1);
    const added = { ...slab, quads: [...slab.quads, [2, { id: 2, nodes: [1, 2, 3, 4], materialId: 1, thickness: 0.2 }]], loads: [...(slab.loads as unknown[]), load(2, -3)] };
    expect(beyondSelection(slab, added, selected).loads).toBe(0);
  });
});

describe('a snapshot before it goes to the canvas', () => {
  it('is let through whole, and stopped with what is missing or points nowhere', () => {
    expect(snapshotErrors(frame())).toEqual([]);
    expect(snapshotErrors({ ...frame(), supports: [] })).toHaveLength(1);
    expect(snapshotErrors({ ...frame(), supports: [[1, { id: 1, nodeId: 99, type: 'fixed3d' }]] })[0]).toContain('99');
    expect(snapshotErrors({ ...frame(), loads: [{ type: 'nodal3d', data: { nodeId: 77 } }, { type: 'distributed3d', elementId: 88 }] })).toHaveLength(2);
    expect(snapshotErrors({ ...frame(), nodes: [...(frame().nodes as never[]), [9, { id: 9, x: Number.NaN, y: 0 }]] })).toHaveLength(1);
  });
  it('tells a structure from plain words', () => {
    expect(hasStructure(frame())).toBe(true);
    for (const none of [null, undefined, {}, { nodes: [], elements: [] }, { nodes: [[1, {}]] }]) expect(hasStructure(none as never)).toBe(false);
  });
});
