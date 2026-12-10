import { describe, expect, it } from 'vitest';
import validation from '../../../../../../research/benchmarks/bathe-dvorkin-1986/VALIDATION.json';
import { build, editorModel, MESHES, native, PROBLEMS, reference } from '../case';

describe('Bathe and Dvorkin 1986 case', () => {
  it('meshes each shell the same way for both elements, giving the curved one its nodal directors', () => {
    for (const problem of PROBLEMS) {
      const curved = build(problem, 'curved', 4);
      const flat = build(problem, 'mitc4', 4);
      expect(curved.xyz).toEqual(flat.xyz);
      const elements = Object.values(curved.wire.curvedShells as Record<string, { normals: number[][] }>);
      expect(elements).toHaveLength(16);
      for (const e of elements) for (const nrm of e.normals) expect(Math.hypot(...nrm)).toBeCloseTo(1, 12);
      expect(Object.keys(flat.wire.quads as object)).toHaveLength(16);
    }
  });

  it('carries MacNeal and Harder’s references and the native runs, with the flat hemisphere withheld', () => {
    expect([reference('roof'), reference('cylinder'), reference('hemisphere')]).toEqual([0.3024, 1.8248e-5, 0.094]);
    for (const problem of PROBLEMS) expect(native(problem, 'curved').every((v) => v !== null)).toBe(true);
    expect(native('hemisphere', 'mitc4').slice(0, 3)).toEqual([null, null, null]);
    expect(MESHES).toHaveLength(4);
    expect(validation.checks.every((c) => c.passed)).toBe(true);
  });

  it('opens the whole hemisphere with four self-equilibrated loads and six restraints that hold only the rigid-body motion', () => {
    const m = editorModel(4, 'Hemisphere', 'Loads');
    expect(m.qu).toHaveLength(4 * 16);
    const restraints = { pinned3d: 3, rollerXY: 1, rollerXZ: 1 } as Record<string, number>;
    expect(m.s.reduce((sum, s) => sum + restraints[s[2] as string], 0)).toBe(6);
    const total = [0, 1, 2].map((k) => m.l.reduce((sum, l) => sum + [l.data.fx, l.data.fy, l.data.fz][k], 0));
    expect(total).toEqual([0, 0, 0]);
  });
});
