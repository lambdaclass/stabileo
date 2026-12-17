import { describe, it, expect } from 'vitest';
import { levelAt, paintPerMetre, steelPieces, type PieceModel } from '../pieces';

/** Two columns 4 m high, a beam of two elements between their tops, a brace across the bay. */
function portal(): PieceModel {
  const nodes = new Map([
    [1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }],
    [3, { id: 3, x: 6, y: 0, z: 4 }], [4, { id: 4, x: 6, y: 0, z: 0 }], [5, { id: 5, x: 3, y: 0, z: 4 }],
  ]);
  const el = (id: number, nodeI: number, nodeJ: number, sectionId: number, type = 'frame') => [id, { id, nodeI, nodeJ, sectionId, materialId: 1, type }] as const;
  const elements = new Map([el(1, 1, 2, 1), el(2, 4, 3, 1), el(3, 2, 5, 2), el(4, 5, 3, 2), el(5, 1, 3, 3, 'truss')]);
  const sections = new Map([
    [1, { id: 1, name: 'HEB 200', a: 0.0078, h: 0.2, b: 0.2, tw: 0.009, tf: 0.015, shape: 'H' }],
    [2, { id: 2, name: 'IPE 300', a: 0.0054, h: 0.3, b: 0.15, tw: 0.0071, tf: 0.0107, shape: 'I' }],
    [3, { id: 3, name: 'L 80x8', a: 0.00123, h: 0.08, b: 0.08, t: 0.008, shape: 'L' }],
  ]);
  const supports = new Map([[1, { nodeId: 1 }], [2, { nodeId: 4 }]]);
  return { nodes, elements, sections, supports } as never;
}

describe('steel pieces', () => {
  const pieces = steelPieces(portal(), [1, 2, 3, 4, 5], (id) => `g${id}`, [{ id: 'a', name: 'PB', z: 0 }, { id: 'b', name: 'N+4', z: 4 }]);

  it('reads a run of collinear members between joints as one piece, columns first', () => {
    expect(pieces.map((p) => [p.role, p.index, p.elementIds])).toEqual([
      ['column', 1, [1]], ['column', 2, [2]], ['beam', 1, [3, 4]], ['brace', 1, [5]],
    ]);
    const beam = pieces.find((p) => p.role === 'beam')!;
    expect(beam.length).toBeCloseTo(6, 9);
    expect([beam.startNode, beam.endNode].sort()).toEqual([2, 3]);
    expect(beam.level).toBe('N+4');
    expect(pieces[0]!.level).toBe('PB');
  });

  it('cuts a beam to the faces of the columns it frames into, and a column between its ends', () => {
    const beam = pieces.find((p) => p.role === 'beam')!;
    expect(beam.cutLength).toBeCloseTo(6 - 0.2, 9);
    expect(pieces[0]!.cutLength).toBe(4);
  });

  it('takes the column extent the brace meets at its slant, at both ends', () => {
    const brace = pieces.find((p) => p.role === 'brace')!;
    const L = Math.hypot(6, 4);
    expect(brace.length).toBeCloseTo(L, 9);
    expect(brace.cutLength).toBeCloseTo(L - 2 * (6 / L) * 0.1, 6);
  });

  it('splits a run where the section changes', () => {
    const m = portal();
    (m.elements.get(4) as { sectionId: number }).sectionId = 1;
    const split = steelPieces(m, [3, 4], () => 'g');
    expect(split.map((p) => p.elementIds)).toEqual([[3], [4]]);
    expect(split[0]!.level).toBe('+4.00');
  });
});

describe('levels and paint', () => {
  it('reads the level at a height, else the highest under it', () => {
    const levels = [{ id: 'a', name: 'PB', z: 0 }, { id: 'b', name: 'N+3', z: 3 }];
    expect(levelAt(3.02, levels)).toBe('N+3');
    expect(levelAt(1.5, levels)).toBe('PB');
    expect(levelAt(-1, levels)).toBeUndefined();
  });

  it('measures the outside of a metre of each shape', () => {
    expect(paintPerMetre({ shape: 'I', h: 0.3, b: 0.15, tw: 0.0071 })).toBeCloseTo(2 * 0.3 + 4 * 0.15 - 2 * 0.0071, 9);
    expect(paintPerMetre({ shape: 'RHS', h: 0.2, b: 0.1 })).toBeCloseTo(0.6, 9);
    expect(paintPerMetre({ shape: 'CHS', h: 0.1 })).toBeCloseTo(Math.PI * 0.1, 9);
    expect(paintPerMetre({ shape: 'generic', h: 0.1 })).toBeNull();
  });
});
