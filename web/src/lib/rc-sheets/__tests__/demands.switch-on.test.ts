import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { columnDemands, wallDemands, wideBeamShear } from '../demands';

describe('a slab on posts in one-way shear', () => {
  it('averages the shear across a cut by the width each element covers, not by how many there are', () => {
    const boxes = new Map([
      ['q1', { x0: 2, x1: 2.2, y0: 0, y1: 0.1 }],
      ['q2', { x0: 2, x1: 2.2, y0: 0.1, y1: 1 }],
    ]);
    const rows = [{ key: 'q1', q: [100, 0] }, { key: 'q2', q: [10, 0] }];
    const r = wideBeamShear(rows, boxes, [{ p: { id: 1, x: 10, y: 10 }, r: 0.5 }])!;
    expect(r.qx).toBeCloseTo((100 * 0.1 + 10 * 0.9) / 1, 9);
  });

  it('reads no shear in a direction every cut of which runs within reach of a post, so its elements are read instead', () => {
    const boxes = new Map([['q1', { x0: 2, x1: 2.2, y0: 0, y1: 1 }]]);
    const r = wideBeamShear([{ key: 'q1', q: [80, 30] }], boxes, [{ p: { id: 1, x: 2.1, y: 10 }, r: 0.5 }])!;
    expect(r.qx).toBeNull();
    expect(r.qy).toBeCloseTo(30, 9);
  });
});

describe('a beam over a wall', () => {
  const pts: Array<[number, number, number, number]> = [
    [1, 0, 0, 3], [2, 4, 0, 3], [3, 8, 0, 3], [4, 0, 0, 0], [5, 8, 0, 0],
    [6, 4, -1, 0], [7, 4, 0, 0], [8, 4, 1, 0], [9, 4, -1, 3], [10, 4, 1, 3],
    [11, 10, 0, 3], [12, 12, -1, 3], [13, 12, 1, 3], [14, 12, -1, 0], [15, 12, 0, 0], [16, 12, 1, 0], [17, 12, 0, 3],
  ];
  const nodes = new Map(pts.map(([id, x, y, z]) => [id, { id, x, y, z }]));
  const el = (id: number, nodeI: number, nodeJ: number) => [id, { id, nodeI, nodeJ, sectionId: 1 }] as const;
  const quad = (id: number, ns: number[]) => [id, { id, nodes: ns, thickness: 0.2 }] as const;
  const input = (beam: number[]) => ({
    nodes, elements: new Map([el(1, 1, 2), el(2, 2, 3), el(3, 4, 1), el(4, 5, 3), el(5, 3, 11), el(6, 11, 17)]), sections: new Map([[1, { id: 1, b: 0.2, h: 0.5 }]]),
    supportNodes: new Set([4, 5]),
    shells: { nodes, quads: new Map([quad(1, [6, 7, 2, 9]), quad(2, [7, 8, 10, 2]), quad(3, [14, 15, 17, 12]), quad(4, [15, 16, 13, 17])]) },
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: beam, quads: [], plates: [] }], sets: [],
  });

  it('cuts the line into spans at a wall it crosses, and reads an end that runs into a wall as resting on it', async () => {
    const { beamDemands } = await import('../demands');
    const across = beamDemands(input([1, 2]) as never);
    expect(across.map((d) => d.length)).toEqual([4, 4]);
    const into = beamDemands(input([5, 6]) as never);
    expect(into).toHaveLength(1);
    expect(into[0]!.ends!.end).toEqual({ kind: 'column', wall: true, half: 0.1 });
    expect(into[0]!.ends!.start).toMatchObject({ kind: 'column', corner: true });
    expect(across[0]!.ends!.start).toMatchObject({ kind: 'column', corner: true });
  });

  it('runs on along a wall it lies on, as on nothing', async () => {
    const { beamDemands } = await import('../demands');
    const along = { ...input([1, 2]), shells: { nodes, quads: new Map([quad(1, [4, 7, 2, 1]), quad(2, [7, 5, 3, 2])]) } };
    expect(beamDemands(along as never).map((d) => d.length)).toEqual([8]);
  });
});

describe('wall sheet cut at the base', () => {
  it.each([4, 2, 3])('integrates a three-metre base with a %s m head', (head) => {
    const points = [[0, 0], [3, 0], [head, 3], [0, 3]];
    const nodes = new Map(points.map(([x, z], i) => [i + 1, { id: i + 1, x: x!, y: 0, z: z! }]));
    for (const cells of [[[1, 2, 3, 4]], [[1, 2, 3], [3, 4, 1]]]) {
      const shells = cells.map((ns, i) => ({ id: i + 20, nodes: ns, thickness: 0.2 }));
      const triangles = cells.length === 2;
      const map = new Map(shells.map(s => [s.id, s]));
      const ids = shells.map(s => s.id);
      const stresses = shells.map(s => ({ elementId: s.id, sigmaXx: -1000, sigmaYy: -1000, tauXy: 0, mx: 0, my: 0, mxy: 0 }));
      const result = { [triangles ? 'plateStresses' : 'quadStresses']: stresses } as unknown as AnalysisResults3D;
      const [wall] = wallDemands({
        nodes, elements: new Map(), sections: new Map(), supportNodes: new Set([1, 2]),
        shells: { nodes, [triangles ? 'plates' : 'quads']: map }, sets: [{ name: 'U', result }],
        groups: [{ id: 1, name: 'W', kind: 'wall', elements: [], plates: triangles ? ids : [], quads: triangles ? [] : ids }],
      });
      expect(wall?.combos[0]?.pu).toBeCloseTo(600, 9);
      expect(wall?.combos[0]?.mu).toBeCloseTo(0, 9);
      expect(wall?.combos[0]?.global?.my).toBeCloseTo(-900, 9);
      expect(wall?.length).toBe(3);
      expect(wall?.baseElements).toBe(1);
    }
  });
});

it('known wrong result: #2670 the seismic axial range includes a loaded middle column segment', () => {
  const nodes = new Map([0, 1, 2, 3].map(id => [id, { id, x: 0, y: 0, z: id }]));
  const elements = new Map([1, 2, 3].map(id => [id, { id, nodeI: id - 1, nodeJ: id, sectionId: 1 }]));
  const elementForces = [30, 100, 50].map((p, i) => ({
    elementId: i + 1, length: 1, nStart: -p, nEnd: -p,
    vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0,
  }));
  const [row] = columnDemands({ nodes, elements, sections: new Map([[1, { id: 1, b: 0.5, h: 0.5 }]]),
    supportNodes: new Set([0]), shells: { nodes }, groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1, 2, 3], quads: [], plates: [] }],
    sets: [{ name: 'E1', result: { elementForces } as AnalysisResults3D }] });
  expect(row?.cases[0]).toMatchObject({ puMin: 30, pu: 50, axialRange: { min: 30, max: 100 } });
});
