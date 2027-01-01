import { describe, expect, it } from 'vitest';
import { session } from './helpers';
import { modelStore } from '../../store';
import { mechanismOfModel } from '../mechanism';

const steel = { materials: [{ id: 1, name: 'S', e: 200000, nu: 0.3, rho: 78.5 }], sections: [{ id: 1, name: 'IPE 300' }] };

/** A braced panel drawn alone in space: stable in its plane, free out of it. */
const PANEL = {
  name: 'panel', ...steel,
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 4, y: 0, z: 0 }, { id: 3, x: 4, y: 0, z: 3 }, { id: 4, x: 0, y: 0, z: 3 }],
  elements: [[1, 4], [2, 3], [4, 3], [1, 3]].map(([i, j], k) => ({ id: k + 1, nodeI: i, nodeJ: j, type: 'truss', sectionId: 1, materialId: 1 })),
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 2, type: 'pinned3d' }],
  load_cases: [{ id: 1, name: 'W', type: 'W' }],
  loads: [{ type: 'nodal3d', data: { nodeId: 4, fx: 10, fy: 0, fz: 0, mx: 0, my: 0, mz: 0, caseId: 1 } }],
};

describe('a structure that is a mechanism', () => {
  it('names every movement nothing holds, offers supports that hold them, and those solve it without taking load', async () => {
    const s = session();
    const made = await s.raw('create_model', PANEL);
    expect(made.isError, made.content[0]!.text).toBeFalsy();
    const refused = await s.raw('solve', { self_weight: false });
    expect(refused.isError).toBe(true);
    expect(refused.content[0]!.text).toContain('2 movement(s) nothing holds');
    const check = await s.call('check_model', {});
    expect(check.mechanism.free).toEqual([{ node: 3, movements: ['uy'] }, { node: 4, movements: ['uy'] }]);
    const fix = check.mechanism.one_way_to_hold_them;
    expect(fix.set_supports).toHaveLength(2);
    expect(fix.set_supports.every((q: any) => q.dofRestraints.ty && !q.dofRestraints.tx && !q.dofRestraints.tz)).toBe(true);
    await s.call('edit_model', fix);
    const solved = await s.raw('solve', { self_weight: false });
    expect(solved.isError, solved.content[0]!.text).toBeFalsy();
    const { reactions } = (await s.call('node_results', { nodes: [1, 2, 3, 4], case: 'W' })).result;
    expect(reactions).toHaveLength(4);
    for (const r of reactions.filter((q: any) => q.node === 3 || q.node === 4)) expect(Math.abs(r.fy_kN)).toBeLessThan(1e-9);
    expect(reactions.reduce((a: number, r: any) => a + r.fx_kN, 0)).toBeCloseTo(-10, 6);
  });

  it('offers supports that solve a chord whose pinned ends are rolled 45°', async () => {
    const s = session();
    const N = 4;
    await s.call('create_model', {
      name: 'rolled chord', ...steel,
      nodes: Array.from({ length: N + 1 }, (_, i) => ({ id: i + 1, x: i * 1.25, y: 0, z: 0 })),
      elements: Array.from({ length: N }, (_, i) => ({ id: i + 1, nodeI: i + 1, nodeJ: i + 2, type: 'frame', sectionId: 1, materialId: 1, roll_deg: 45 })),
      supports: [{ nodeId: 1, type: 'custom3d', dofRestraints: { tx: true, ty: false, tz: true, rx: false, ry: false, rz: false } }, { nodeId: N + 1, type: 'custom3d', dofRestraints: { tx: false, ty: false, tz: true, rx: false, ry: false, rz: false } }],
      load_cases: [{ id: 1, name: 'D', type: 'D' }],
      loads: [{ type: 'nodal3d', data: { nodeId: 3, fx: 0, fy: 0, fz: -5, mx: 0, my: 0, mz: 0, caseId: 1 } }],
    });
    modelStore.updateElement(1, { releaseI: { my: true, mz: false, t: false } });
    modelStore.updateElement(N, { releaseJ: { my: true, mz: false, t: false } });
    const fix = mechanismOfModel()!.one_way_to_hold_them!;
    for (const q of fix.set_supports) {
      const id = [...modelStore.supports.values()].find((x) => x.nodeId === q.node)?.id;
      if (id !== undefined) modelStore.updateSupport(id, { dofRestraints: q.dofRestraints } as never);
      else modelStore.addSupport(q.node, 'custom3d' as never, undefined, { dofRestraints: q.dofRestraints } as never);
    }
    expect(mechanismOfModel()).toBeNull();
    expect(typeof modelStore.solve3D(false, false, false)).not.toBe('string');
  });

  it('says which nodes are joined to no support', async () => {
    const s = session();
    await s.raw('create_model', { ...PANEL, nodes: [...PANEL.nodes, { id: 5, x: 9, y: 0, z: 0 }, { id: 6, x: 12, y: 0, z: 0 }], elements: [...PANEL.elements, { id: 9, nodeI: 5, nodeJ: 6, type: 'frame', sectionId: 1, materialId: 1 }] });
    const check = await s.call('check_model', {});
    expect(check.mechanism.loose_parts).toEqual([[5, 6]]);
  });
});
