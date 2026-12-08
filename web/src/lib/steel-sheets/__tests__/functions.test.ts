import { describe, it, expect } from 'vitest';
import { steelFunctions } from '../functions';

type N = { id: number; x: number; y: number; z: number };
type E = { id: number; nodeI: number; nodeJ: number; type: string; sectionId: number; materialId: number };

function model(nodes: N[], elements: E[], supports: number[], areas: Record<number, number>) {
  return {
    nodes: new Map(nodes.map((n) => [n.id, n])),
    elements: new Map(elements.map((e) => [e.id, e])),
    sections: new Map(Object.entries(areas).map(([id, a]) => [Number(id), { id: Number(id), a }])),
    supports: new Map(supports.map((n, i) => [i + 1, { id: i + 1, nodeId: n }])),
  } as never;
}

/**
 * A 12 m Pratt truss 1.5 m deep on two 5 m columns: bottom chord on the column heads, top chord
 * above, a post at every 2 m and a diagonal in every panel. Sections: 1 column, 2 chord, 3 web.
 */
function trussOnColumns() {
  const nodes: N[] = [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 12, y: 0, z: 0 }];
  for (let i = 0; i <= 6; i++) { nodes.push({ id: 10 + i, x: 2 * i, y: 0, z: 5 }); nodes.push({ id: 20 + i, x: 2 * i, y: 0, z: 6.5 }); }
  const els: E[] = [];
  let id = 1;
  const add = (a: number, b: number, s: number, type = 'frame') => els.push({ id: id++, nodeI: a, nodeJ: b, type, sectionId: s, materialId: 1 });
  add(1, 10, 1); add(2, 16, 1);
  for (let i = 0; i < 6; i++) { add(10 + i, 11 + i, 2); add(20 + i, 21 + i, 2); }
  for (let i = 0; i <= 6; i++) add(10 + i, 20 + i, 3, 'truss');
  for (let i = 0; i < 6; i++) add(i < 3 ? 10 + i : 11 + i, i < 3 ? 21 + i : 20 + i, 3, 'truss');
  return { m: model(nodes, els, [1, 2], { 1: 50e-4, 2: 20e-4, 3: 8e-4 }), els };
}

describe('what each steel member does', () => {
  it('reads a truss on columns: chords top and bottom, posts, diagonals, and the columns', () => {
    const { m, els } = trussOnColumns();
    const f = steelFunctions(m, els.map((e) => e.id));
    const count = (k: string) => [...f.values()].filter((v) => v === k).length;
    expect(f.get(1)).toBe('column');
    expect(f.get(2)).toBe('column');
    expect(count('chordBottom')).toBe(6);
    expect(count('chordTop')).toBe(6);
    expect(count('post')).toBe(7);
    expect(count('diagonal')).toBe(6);
  });

  it('keeps a braced frame bay a frame: its columns are columns and its braces bracing', () => {
    const nodes: N[] = [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }, { id: 3, x: 0, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 4 }, { id: 5, x: 0, y: 0, z: 8 }, { id: 6, x: 6, y: 0, z: 8 }];
    const els: E[] = [
      { id: 1, nodeI: 1, nodeJ: 3, type: 'frame', sectionId: 1, materialId: 1 }, { id: 2, nodeI: 3, nodeJ: 5, type: 'frame', sectionId: 1, materialId: 1 },
      { id: 3, nodeI: 2, nodeJ: 4, type: 'frame', sectionId: 1, materialId: 1 }, { id: 4, nodeI: 4, nodeJ: 6, type: 'frame', sectionId: 1, materialId: 1 },
      { id: 5, nodeI: 3, nodeJ: 4, type: 'frame', sectionId: 2, materialId: 1 }, { id: 6, nodeI: 5, nodeJ: 6, type: 'frame', sectionId: 2, materialId: 1 },
      { id: 7, nodeI: 1, nodeJ: 4, type: 'truss', sectionId: 3, materialId: 1 }, { id: 8, nodeI: 3, nodeJ: 6, type: 'truss', sectionId: 3, materialId: 1 },
    ];
    const f = steelFunctions(model(nodes, els, [1, 2], { 1: 50e-4, 2: 30e-4, 3: 8e-4 }), els.map((e) => e.id));
    expect([1, 2, 3, 4].map((id) => f.get(id))).toEqual(['column', 'column', 'column', 'column']);
    expect([5, 6].map((id) => f.get(id))).toEqual(['beam', 'beam']);
    expect([7, 8].map((id) => f.get(id))).toEqual(['bracing', 'bracing']);
  });

  it('reads a lattice column: its upright chords are chords, its horizontals posts', () => {
    const nodes: N[] = [];
    for (let i = 0; i <= 6; i++) { nodes.push({ id: 10 + i, x: 0, y: 0, z: i }); nodes.push({ id: 20 + i, x: 0.4, y: 0, z: i }); }
    const els: E[] = [];
    let id = 1;
    const add = (a: number, b: number, s: number) => els.push({ id: id++, nodeI: a, nodeJ: b, type: 'frame', sectionId: s, materialId: 1 });
    for (let i = 0; i < 6; i++) { add(10 + i, 11 + i, 1); add(20 + i, 21 + i, 1); }
    for (let i = 1; i <= 6; i++) add(10 + i, 20 + i, 2);
    for (let i = 0; i < 6; i++) add(10 + i, 21 + i, 2);
    const f = steelFunctions(model(nodes, els, [10, 20], { 1: 20e-4, 2: 5e-4 }), els.map((e) => e.id));
    expect(els.filter((e) => e.sectionId === 1).every((e) => f.get(e.id) === 'chord')).toBe(true);
    expect(els.slice(12, 18).every((e) => f.get(e.id) === 'post')).toBe(true);
    expect(els.slice(18).every((e) => f.get(e.id) === 'diagonal')).toBe(true);
  });

  it('tells a beam that frames into others from one on columns', () => {
    const nodes: N[] = [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }, { id: 3, x: 0, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 4 },
      { id: 5, x: 0, y: 5, z: 0 }, { id: 6, x: 6, y: 5, z: 0 }, { id: 7, x: 0, y: 5, z: 4 }, { id: 8, x: 6, y: 5, z: 4 }, { id: 9, x: 3, y: 0, z: 4 }, { id: 10, x: 3, y: 5, z: 4 }];
    const els: E[] = [
      { id: 1, nodeI: 1, nodeJ: 3, type: 'frame', sectionId: 1, materialId: 1 }, { id: 2, nodeI: 2, nodeJ: 4, type: 'frame', sectionId: 1, materialId: 1 },
      { id: 3, nodeI: 5, nodeJ: 7, type: 'frame', sectionId: 1, materialId: 1 }, { id: 4, nodeI: 6, nodeJ: 8, type: 'frame', sectionId: 1, materialId: 1 },
      { id: 5, nodeI: 3, nodeJ: 9, type: 'frame', sectionId: 2, materialId: 1 }, { id: 6, nodeI: 9, nodeJ: 4, type: 'frame', sectionId: 2, materialId: 1 },
      { id: 7, nodeI: 7, nodeJ: 10, type: 'frame', sectionId: 2, materialId: 1 }, { id: 8, nodeI: 10, nodeJ: 8, type: 'frame', sectionId: 2, materialId: 1 },
      { id: 9, nodeI: 9, nodeJ: 10, type: 'frame', sectionId: 3, materialId: 1 },
    ];
    const f = steelFunctions(model(nodes, els, [1, 2, 5, 6], { 1: 50e-4, 2: 40e-4, 3: 10e-4 }), els.map((e) => e.id));
    expect([5, 6, 7, 8].map((id) => f.get(id))).toEqual(['beam', 'beam', 'beam', 'beam']);
    expect(f.get(9)).toBe('secondary');
  });
});
