import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/bathe-dvorkin-1985/reference-results/closed-form.json';
import validation from '../../../../../../research/benchmarks/bathe-dvorkin-1985/VALIDATION.json';
import { coefficientOf, editorModel, input, mesh, MESHES, nativeRow, RATIOS, reference } from '../case';

describe('Bathe and Dvorkin 1985 case', () => {
  it('builds the native test’s mesh, keeping the edges straight and the centre where the deflection is read when distorted', () => {
    const { nodes, quads, centre } = mesh(8, true);
    expect(nodes).toHaveLength(81);
    expect(quads).toHaveLength(64);
    expect(nodes[centre]).toEqual({ x: 0.5, y: 0.5 });
    expect(nodes[centre + 1].x).not.toBe(0.625);
    for (const [k, p] of nodes.entries()) {
      const i = k % 9;
      const j = Math.floor(k / 9);
      if (i === 0 || i === 8) expect(p.x).toBe(i / 8);
      if (j === 0 || j === 8) expect(p.y).toBe(j / 8);
    }
    for (const [a, b, c] of quads) {
      const area = (nodes[b].x - nodes[a].x) * (nodes[c].y - nodes[a].y) - (nodes[c].x - nodes[a].x) * (nodes[b].y - nodes[a].y);
      expect(area).toBeGreaterThan(0);
    }
  });

  it('holds the slope along each edge for the hard support and both for the clamped plate', () => {
    const hard = [...input({ n: 4, ratio: 0.01, support: 'hard', distorted: false }).input.supports.values()] as { rrx: boolean; rry: boolean }[];
    const clamped = [...input({ n: 4, ratio: 0.01, support: 'clamped', distorted: false }).input.supports.values()] as { rrx: boolean; rry: boolean }[];
    expect(hard.some((s) => s.rrx && !s.rry)).toBe(true);
    expect(clamped.every((s) => s.rrx && s.rry)).toBe(true);
  });

  it('compares with the reference script and ships the native coefficients for every thickness', () => {
    for (const ratio of RATIOS) {
      expect(reference('hard', ratio)).toBe((closed as unknown as Record<string, { mindlin: number }>)[String(ratio)].mindlin);
      expect(nativeRow(ratio)).toHaveLength(MESHES.length);
    }
    expect(reference('clamped', 0.001)).toBe(closed.clampedKirchhoffTable);
    expect(coefficientOf(0.01, 1)).toBeGreaterThan(0);
    expect(validation.observations.zeroModes).toEqual({ square: 6, distorted: 6 });
  });

  it('opens in PRO as quadrilaterals with the quad counter past the last one', () => {
    const m = editorModel({ n: 4, ratio: 0.01, support: 'clamped', distorted: true }, 'Plate', 'Load');
    expect(m.m).toBe('pro');
    expect(m.qu).toHaveLength(16);
    expect(m.l.every((l) => l.type === 'surface3d')).toBe(true);
    expect(m.ni[9]).toBe(17);
    const hard = editorModel({ n: 4, ratio: 0.01, support: 'hard', distorted: false }, 'Plate', 'Load');
    expect(hard.s.every((s) => s[2] === 'pinned3d')).toBe(true);
  });
});
