import { describe, expect, it } from 'vitest';
import validation from '../../../../../../research/benchmarks/bucalem-1993/VALIDATION.json';
import { build, editorModel, elementsFor, MESHES, native, PROBLEMS, reference } from '../case';

describe('Bucalem 1993 case', () => {
  it('gives both elements the same nodes: n x n nine-node elements, 2n x 2n four-node ones', () => {
    for (const problem of PROBLEMS) {
      for (const n of MESHES) {
        const nine = build(problem, 'mitc9', n);
        const four = build(problem, 'mitc4', n);
        expect(nine.xyz).toHaveLength((2 * n + 1) ** 2);
        expect(four.xyz).toEqual(nine.xyz);
        expect(Object.keys(nine.wire.quad9s as object)).toHaveLength(n * n);
        expect(Object.keys(four.wire.quads as object)).toHaveLength(elementsFor('mitc4', n) ** 2);
        expect(nine.cells).toHaveLength(4 * 4 * n * n);
      }
    }
  });

  it('loads the roof with its weight, the cylinder at the pinch, and probes the free edge and the load point', () => {
    const roof = build('roof', 'mitc9', 4);
    expect((roof.wire.loads as { type: string }[]).every((l) => l.type === 'quad9SelfWeight')).toBe(true);
    expect(roof.xyz[roof.probe - 1][0]).toBe(0);
    expect(roof.xyz[roof.probe - 1][1]).toBeCloseTo(25 * Math.sin((40 * Math.PI) / 180), 12);
    const cylinder = build('cylinder', 'mitc4', 4);
    expect((cylinder.wire.loads as { type: string; data: { fy: number } }[]).at(-1)).toMatchObject({ type: 'nodal', data: { fy: -0.25 } });
  });

  it('carries the references and the native runs of both families', () => {
    expect(reference('roof')).toBe(0.3024);
    expect(reference('cylinder')).toBe(1.8248e-5);
    for (const problem of PROBLEMS) for (const family of ['mitc9', 'mitc4'] as const) expect(native(problem, family)).toHaveLength(MESHES.length);
    expect(validation.checks.every((c) => c.passed)).toBe(true);
  });

  it('opens the plate in PRO as four-node shells on the same nodes, with the quad counter past the last one', () => {
    const m = editorModel(4, 'Plate', 'Pressure');
    expect(m.m).toBe('pro');
    expect(m.n).toHaveLength(81);
    expect(m.qu).toHaveLength(64);
    expect(m.ni[9]).toBe(65);
    expect(m.s.every((s) => s[2] === 'pinned3d')).toBe(true);
  });
});
