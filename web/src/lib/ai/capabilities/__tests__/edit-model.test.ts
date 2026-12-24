import { describe, it, expect } from 'vitest';
import { outcomeFromToolCall } from '../build-model';
import '../../../store/index';

const BASE = {
  analysisMode: '3d',
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 6 }, { id: 3, x: 10, y: 0, z: 0 }, { id: 4, x: 10, y: 0, z: 6 }],
  elements: [
    { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 },
    { id: 2, type: 'frame', nodeI: 3, nodeJ: 4, sectionId: 1, materialId: 1 },
    { id: 3, type: 'frame', nodeI: 2, nodeJ: 4, sectionId: 1, materialId: 1 },
  ],
  materials: [{ id: 1, name: 'Steel A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
  sections: [{ id: 1, name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6 }],
  supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }, { id: 2, nodeId: 3, type: 'fixed3d' }],
  loads: [{ type: 'distributed3d', data: { id: 1, elementId: 3, qYI: 0, qYJ: 0, qZI: -5, qZJ: -5 } }],
  interpretation: 'A portal.',
};

function model() {
  const o = outcomeFromToolCall('create_model', BASE, undefined, true);
  if (o?.kind !== 'snapshot') throw new Error('no model');
  return o.snapshot;
}

const edit = (input: Record<string, unknown>, current = model()) => {
  const o = outcomeFromToolCall('edit_model', { interpretation: 'Crane beams.', ...input }, current, true);
  if (o?.kind !== 'snapshot') throw new Error('no edit');
  return o;
};

const ids = (list: unknown) => (list as Array<[number, unknown]>).map(([id]) => id);

describe('a change to part of a model written member by member', () => {
  it('adds members on new and existing nodes and leaves everything else as it was', () => {
    const before = model();
    const o = edit({
      add_nodes: [{ id: 5, x: 0, y: 6, z: 6 }, { id: 6, x: 10, y: 6, z: 6 }],
      add_sections: [{ id: 2, name: 'HEB 200', a: 0.00781, iy: 5.696e-5, iz: 2.003e-5 }],
      add_elements: [{ id: 4, type: 'frame', nodeI: 2, nodeJ: 5, sectionId: 2, materialId: 1 }, { id: 5, type: 'frame', nodeI: 5, nodeJ: 6, sectionId: 2, materialId: 1 }],
    }, before);
    const s = o.snapshot as Record<string, unknown[]>;
    expect(ids(s.nodes)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ids(s.elements)).toEqual([1, 2, 3, 4, 5]);
    expect(s.elements.slice(0, 3)).toEqual((before as Record<string, unknown[]>).elements);
    expect(s.loads).toEqual((before as Record<string, unknown[]>).loads);
    expect((s as unknown as { nextId: Record<string, number> }).nextId).toMatchObject({ node: 7, element: 6, section: 3 });
    expect(o.changeSummary).toBe('Model changes: 5 added, 0 changed, 0 removed');
  });

  it('refuses members that land beside the columns on nodes of their own, joined to nothing', () => {
    expect(() => edit({
      add_nodes: [{ id: 5, x: 0, y: 0, z: 4.5 }, { id: 6, x: 10, y: 0, z: 4.5 }],
      add_elements: [{ id: 4, type: 'frame', nodeI: 5, nodeJ: 6, sectionId: 1, materialId: 1 }],
    })).toThrow(/nodes 5, 6 are joined to no support/);
  });

  it('keeps the sections the model has as they are, and takes a listed profile\'s geometry only for the ones it adds', () => {
    const current = model() as Record<string, unknown>;
    const own = { id: 1, name: 'IPE 300', a: 0.006, iy: 9e-5, iz: 7e-6, rotation: 90, profileFamily: 'IPE' };
    current.sections = [[1, own]];
    const s = edit({ add_sections: [{ id: 2, name: 'HEB 200', a: 1, iy: 1, iz: 1 }], add_elements: [{ id: 4, type: 'frame', nodeI: 1, nodeJ: 4, sectionId: 2, materialId: 1 }] }, current).snapshot as Record<string, Array<[number, Record<string, unknown>]>>;
    expect(s.sections.find(([id]) => id === 1)![1]).toEqual(own);
    expect(s.sections.find(([id]) => id === 2)![1].a).not.toBe(1);
  });

  it('gives a member moved from an angle to an I its welded ends as the I is welded, so the checks can read them', () => {
    const current = model() as Record<string, unknown>;
    const leg = { kind: 'welded', connected: 'legH', weld: 'longitudinal', lengthMm: 100 };
    current.sections = [...(current.sections as unknown[]), [2, { id: 2, name: 'L 50x50x5', a: 4.8e-4, iy: 1.1e-7, iz: 1.1e-7, h: 0.05, b: 0.05, shape: 'L' }]];
    current.elements = (current.elements as Array<[number, Record<string, unknown>]>).map(([id, e]) => [id, id === 3 ? { ...e, sectionId: 2, tensionConnection: { i: leg, j: leg }, angleCompression: { endCondition: 'e5aLong' } } : e]);
    const s = edit({ add_sections: [{ id: 3, name: 'HEB 160' }], update_elements: [{ id: 3, sectionId: 3 }] }, current).snapshot as Record<string, Array<[number, Record<string, unknown>]>>;
    const e = s.elements.find(([id]) => id === 3)![1];
    expect(e.tensionConnection).toEqual({ i: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' }, j: { kind: 'welded', connected: 'all', weld: 'longitudinalAndTransverse' } });
    expect(e.angleCompression).toBeUndefined();
    expect(s.sections.find(([id]) => id === 3)![1]).toMatchObject({ name: 'HEB 160', shape: 'H' });
  });

  it('moves nodes and changes members by id, only in the fields given', () => {
    const s = edit({ update_nodes: [{ id: 2, z: 7 }], update_elements: [{ id: 3, type: 'truss' }] }).snapshot as Record<string, Array<[number, Record<string, unknown>]>>;
    expect(s.nodes.find(([id]) => id === 2)![1]).toMatchObject({ x: 0, y: 0, z: 7 });
    expect(s.elements.find(([id]) => id === 3)![1]).toMatchObject({ type: 'truss', nodeI: 2, nodeJ: 4, sectionId: 1 });
  });

  it('takes a node out with its members, supports and their loads', () => {
    const s = edit({ remove_nodes: [3] }).snapshot as Record<string, unknown[]>;
    expect(ids(s.nodes)).toEqual([1, 2, 4]);
    expect(ids(s.elements)).toEqual([1, 3]);
    expect(ids(s.supports)).toEqual([1]);
    const s2 = edit({ remove_elements: [3] }).snapshot as Record<string, unknown[]>;
    expect(s2.loads).toEqual([]);
  });

  it('refuses an id the model already has, an id it does not have, and a member on a missing node', () => {
    expect(() => edit({ add_nodes: [{ id: 2, x: 1, y: 0, z: 0 }] })).toThrow('node 2 already exists');
    expect(() => edit({ remove_elements: [99] })).toThrow('element 99 not found');
    expect(() => edit({ update_nodes: [{ id: 42, z: 1 }] })).toThrow('node 42 not found');
    expect(() => edit({ add_elements: [{ id: 9, type: 'frame', nodeI: 1, nodeJ: 77, sectionId: 1, materialId: 1 }] })).toThrow(/non-existent nodeJ=77/);
  });

  it('is not offered without a model to change', () => {
    expect(() => outcomeFromToolCall('edit_model', { interpretation: 'x', remove_nodes: [1] }, undefined, true)).toThrow();
  });

  it('17: a material changed on every member keeps the geometry, the sections, the supports and the loads as they were', () => {
    const before = model() as Record<string, unknown[]>;
    const o = edit({
      interpretation: 'Make the portal of F-36 steel.',
      add_materials: [{ id: 2, name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355 }],
      update_elements: [{ id: 1, materialId: 2 }, { id: 2, materialId: 2 }, { id: 3, materialId: 2 }],
    }, before as never);
    const s = o.snapshot as Record<string, unknown[]>;
    expect(s.nodes).toEqual(before.nodes);
    expect(s.sections).toEqual(before.sections);
    expect(s.supports).toEqual(before.supports);
    expect(s.loads).toEqual(before.loads);
    const els = (s.elements as Array<[number, { nodeI: number; nodeJ: number; sectionId: number; materialId: number }]>).map(([, e]) => e);
    const was = (before.elements as Array<[number, { nodeI: number; nodeJ: number; sectionId: number }]>).map(([, e]) => e);
    els.forEach((e, i) => expect([e.nodeI, e.nodeJ, e.sectionId, e.materialId]).toEqual([was[i]!.nodeI, was[i]!.nodeJ, was[i]!.sectionId, 2]));
  });
});

