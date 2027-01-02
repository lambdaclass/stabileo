import { describe, expect, it } from 'vitest';
import { tautMembers } from '../taut-members';

const L = 4, EULER = Math.PI ** 2;
const model = (section: { a: number; iy: number; iz: number }, strain: number | undefined, type = 'frame') => ({
  nodes: new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: L }]]),
  elements: new Map([[1, { type, nodeI: 1, nodeJ: 2, sectionId: 1 }]]),
  sections: new Map([[1, section]]),
  loads: [{ type: 'thermal', data: { elementId: 1, dtUniform: 0, dtGradient: 0, strain } }],
});
const bar = { a: 0.002, iy: 4e-6, iz: 2e-6 };
const atEuler = (EULER * bar.iz) / (bar.a * L * L);

describe('members whose own pretension makes them work as cables', () => {
  it('counts a member pulled harder than its Euler load about its weaker axis', () => {
    expect(tautMembers(model(bar, -1.001 * atEuler))).toBe(1);
    expect(tautMembers(model(bar, -0.999 * atEuler))).toBe(0);
  });

  it('counts any pulled truss bar, which has no bending of its own', () => {
    expect(tautMembers(model(bar, -1e-6, 'truss'))).toBe(1);
  });

  it('leaves out a member that is pushed, heated or only shrinks', () => {
    expect(tautMembers(model(bar, 0.01))).toBe(0);
    expect(tautMembers(model(bar, undefined, 'truss'))).toBe(0);
    const concrete = { a: 0.12, iy: 0.3 * 0.4 ** 3 / 12, iz: 0.4 * 0.3 ** 3 / 12 };
    expect(tautMembers(model(concrete, -4e-4))).toBe(0);
  });

  it('says nothing of a frame or a truss that only carries loads', () => {
    const loads = [
      { type: 'distributed3d', data: { elementId: 1, qYI: 0, qYJ: 0, qZI: -10, qZJ: -10 } },
      { type: 'nodal3d', data: { nodeId: 2, fx: 0, fy: 0, fz: 500, mx: 0, my: 0, mz: 0 } },
      { type: 'thermal', data: { elementId: 1, dtUniform: -30, dtGradient: 0 } },
    ];
    for (const type of ['frame', 'truss']) expect(tautMembers({ ...model(bar, undefined, type), loads })).toBe(0);
  });

  it('counts a member once however many cases strain it, and skips one that is gone', () => {
    const m = model(bar, -0.01);
    m.loads.push(...m.loads, { type: 'thermal', data: { elementId: 9, dtUniform: 0, dtGradient: 0, strain: -0.01 } });
    expect(tautMembers(m)).toBe(1);
  });
});
