import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/batoz-1980/reference-results/closed-form.json';
import validation from '../../../../../../research/benchmarks/batoz-1980/VALIDATION.json';
import { editorModel, input, mesh, MESHES, reference, replayFor } from '../case';

describe('Batoz 1980 case', () => {
  it('builds the native test’s plate: (n + 1)² nodes, 2n² triangles, the centre on a node', () => {
    for (const pattern of ['diagonal', 'crossed'] as const) {
      const { nodes, triangles, centre } = mesh(8, pattern);
      expect(nodes).toHaveLength(81);
      expect(triangles).toHaveLength(128);
      expect(nodes[centre]).toEqual({ x: 0.5, y: 0.5 });
      for (const [a, b, c] of triangles) {
        const area = (nodes[b].x - nodes[a].x) * (nodes[c].y - nodes[a].y) - (nodes[c].x - nodes[a].x) * (nodes[b].y - nodes[a].y);
        expect(area).toBeGreaterThan(0);
      }
    }
  });

  it('supports every edge node, clamping the rotations only for the clamped plate, and loads the whole area', () => {
    const simple = input({ n: 4, pattern: 'diagonal', support: 'simple', load: 'uniform', thickness: 0.01 }).input;
    const clamped = input({ n: 4, pattern: 'diagonal', support: 'clamped', load: 'point', thickness: 0.01 }).input;
    expect(simple.supports.size).toBe(16);
    expect([...simple.supports.values()].every((s) => !(s as { rrx: boolean }).rrx)).toBe(true);
    expect([...clamped.supports.values()].every((s) => (s as { rrx: boolean }).rrx)).toBe(true);
    expect(simple.loads).toHaveLength(32);
    expect(clamped.loads).toHaveLength(1);
  });

  it('compares with the reference script and ships the native coefficients', () => {
    expect(reference('simple', 'uniform')).toBe(closed.simplySupportedUniform);
    expect(reference('clamped', 'point')).toBe(closed.clampedPoint);
    expect(replayFor('simple', 'uniform', 'diagonal')).toHaveLength(MESHES.length);
    expect(validation.checks.every((c) => c.passed)).toBe(true);
  });

  it('opens in PRO with the plate counter past the last plate', () => {
    const m = editorModel({ n: 4, pattern: 'crossed', support: 'clamped', load: 'uniform', thickness: 0.01 }, 'Plate', 'Load');
    expect(m.m).toBe('pro');
    expect(m.pl).toHaveLength(32);
    expect(m.s.every((s) => s[2] === 'fixed')).toBe(true);
    const simple = editorModel({ n: 4, pattern: 'diagonal', support: 'simple', load: 'uniform', thickness: 0.01 }, 'Plate', 'Load');
    expect(simple.s.every((s) => s[2] === 'pinned3d')).toBe(true);
    expect(m.l.every((l) => l.type === 'surface3d')).toBe(true);
    expect(m.ni[8]).toBe(33);
  });
});
