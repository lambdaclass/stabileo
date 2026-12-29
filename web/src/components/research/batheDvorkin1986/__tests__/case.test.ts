import { describe, expect, it } from 'vitest';
import validation from '../../../../../../research/benchmarks/bathe-dvorkin-1986/VALIDATION.json';
import { build, editorModel, editorProbe, MESHES, native, PROBLEMS, reference, RIGID } from '../case';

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

  it('opens the quarter roof with its restraints as stiff springs on the same nodes and the whole weight', () => {
    const m = editorModel(4, 'Roof', 'Weight');
    expect(m.m).toBe('pro');
    expect(m.qu).toHaveLength(16);
    expect(m.l).toHaveLength(16);
    expect(m.s.every((s) => s[2] === 'spring3d')).toBe(true);
    const crown = m.s.find((s) => s[1] === 1)![3] as Record<string, number>;
    expect(crown).toEqual({ kx: RIGID, ky: RIGID, Rx: RIGID, Ry: RIGID, Rz: RIGID });
    expect(editorProbe(4)).toBe(5);
  });
});
