import { describe, expect, it } from 'vitest';
import { bandOf, cellBands, columnLines, fieldRange, momentField, pressureCells, pressureMap, shellTriangles, stripDiagrams, stripOutline, triangleBands, useField, type MapTriangle } from '../level-map';
import type { SlabRow } from '../slab-row';
import type { FootingRow } from '../footing-types';

const area = (path: string): number => {
  let sum = 0;
  for (const sub of path.split('Z').filter(Boolean)) {
    const pts = sub.slice(1).split('L').map((p) => p.split(' ').map(Number) as [number, number]);
    let a = 0;
    pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]!; a += p[0] * q[1] - q[0] * p[1]; });
    sum += Math.abs(a) / 2;
  }
  return sum;
};

const slab = (over: Partial<Record<'bottomX' | 'bottomY' | 'topX' | 'topY', number>> = {}): SlabRow => ({
  key: 'slab:1', name: 'L1',
  faces: Object.fromEntries(['bottomX', 'bottomY', 'topX', 'topY'].map((f) => [f, { mu: 0, phiMn: over[f as 'bottomX'] ?? 20 }])),
  demand: {
    bounds: { x0: 10, x1: 12, y0: 5, y1: 7, z: 3 },
    faceField: [
      { box: { x0: 10, x1: 11, y0: 5, y1: 6 }, m: [4, 2, 0, 0] },
      { box: { x0: 11, x1: 12, y0: 5, y1: 6 }, m: [8, 1, 0, 0] },
      { box: { x0: 10, x1: 11, y0: 6, y1: 7 }, m: [0, 0, 12, -3] },
      { box: { x0: 11, x1: 12, y0: 6, y1: 7 }, m: [6, 0, 0, 5] },
    ],
  },
}) as unknown as SlabRow;

describe('the slabs on a level map', () => {
  it('paints each element with its face\'s own design moment and marks the largest of the panel', () => {
    const f = momentField([slab()], 'bottomX');
    expect(f.cells.map((c) => c.v)).toEqual([4, 8, 0, 6]);
    expect([f.min, f.max]).toEqual([0, 8]);
    expect(f.peaks).toEqual([{ key: 'slab:1', at: [11.5, 5.5], v: 8 }]);
    expect(momentField([slab()], 'topY').cells.map((c) => c.v)).toEqual([0, 0, 0, 5]);
  });

  it('paints the use with the worst of the four faces against the bars adopted', () => {
    const f = useField([slab({ bottomX: 16, topX: 10 })]);
    expect(f.cells.map((c) => c.v)).toEqual([0.25, 0.5, 1.2, 0.375]);
    expect(f.max).toBe(1.2);
  });

  it('has no use to show below a capacity of zero: a face with moment and no bars reads past any scale', () => {
    expect(useField([slab({ topX: 0 })]).max).toBe(Infinity);
  });

  it('draws the strips of each layer on its own side, their peak where the element has it', () => {
    const d = stripDiagrams([slab()], 'x');
    expect(d.map((s) => [s.layer, s.at, s.peak, s.peakAt])).toEqual([['bottom', 5.5, 8, 11.5], ['bottom', 6.5, 6, 11.5], ['top', 6.5, 12, 10.5]]);
    expect(stripOutline(d[0]!, 0.05)).toEqual([[10, 5.5], [10, 5.3], [11, 5.3], [11, 5.1], [12, 5.1], [12, 5.5]].map((p) => p.map((v) => expect.closeTo(v, 9))));
    expect(Math.max(...stripOutline(d[2]!, 0.05).map((p) => p[1]))).toBeCloseTo(6.5 + 12 * 0.05, 9);
    const y = stripDiagrams([slab()], 'y').filter((s) => s.layer === 'bottom');
    expect(y.map((s) => [s.at, s.peak])).toEqual([[10.5, 2], [11.5, 1]]);
  });
});

describe('the soil under the footings', () => {
  const footing = (ex: number, ey: number, qMean = 150): FootingRow => ({
    family: 'footing', key: 'f', B: 2, L: 3, ex: 0.1, ey: -0.2, demand: { at: { x: 6, y: 4, z: 0 } },
    bearing: { qMax: qMean * (1 + (6 * Math.abs(ex)) / 2 + (6 * Math.abs(ey)) / 3), qMin: 0, qMean, contact: 1, ex, ey, overturns: false },
  }) as unknown as FootingRow;

  it('adds up to the load on the base, with its moment', () => {
    const f = footing(0.12, -0.2), n = 40;
    const cells = pressureCells({ row: f, box: { x0: 5.1, x1: 7.1, y0: 2.3, y1: 5.3 } }, n);
    const dA = (2 / n) * (3 / n);
    const N = cells.reduce((s, c) => s + c.v * dA, 0), mx = cells.reduce((s, c) => s + c.v * dA * ((c.box.x0 + c.box.x1) / 2 - 6.1), 0), my = cells.reduce((s, c) => s + c.v * dA * ((c.box.y0 + c.box.y1) / 2 - 3.8), 0);
    expect(N).toBeCloseTo(900, 6);
    expect(mx / N).toBeCloseTo(0.12, 2);
    expect(my / N).toBeCloseTo(-0.2, 2);
  });

  it('leaves blank what lifts, and still carries the load', () => {
    const f = footing(0.6, 0), n = 60, cells = pressureCells({ row: f, box: { x0: 0, x1: 2, y0: 0, y1: 3 } }, n);
    expect(cells.length).toBeLessThan(n * n * 0.7);
    expect(cells.reduce((s, c) => s + c.v * (2 / n) * (3 / n), 0) / 900).toBeCloseTo(1, 2);
  });

  it('marks each footing with the pressure its check reads, over the scale', () => {
    const m = pressureMap([footing(0.12, -0.2)]);
    expect(m.peaks).toEqual([{ key: 'f', v: expect.closeTo(264, 6), at: [expect.closeTo(6.1, 9), expect.closeTo(3.8, 9)] }]);
    expect(m.max).toBeCloseTo(264, 6);
  });

  it('a pressure the same everywhere has a scale too, and only what holds nothing has none', () => {
    const even = pressureMap([footing(0, 0)]), range = fieldRange(even)!;
    expect(range).toEqual([0, expect.closeTo(150, 9)]);
    expect(cellBands(even.cells, range[0], range[1], 10).map((d) => d.length > 0)).toEqual([...Array(9).fill(false), true]);
    const uneven = pressureMap([footing(0.12, -0.2)]);
    expect(fieldRange(uneven)).toEqual([uneven.min, uneven.max]);
    const flat = { ...slab(), demand: { ...slab().demand, faceField: slab().demand.faceField!.map((c) => ({ ...c, m: [3, 0, 0, 0] as [number, number, number, number] })) } };
    expect(fieldRange(momentField([flat], 'bottomX'))).toEqual([0, 3]);
    expect(fieldRange(momentField([flat], 'topX'))).toBeNull();
    expect(fieldRange(pressureMap([]))).toBeNull();
  });

  it('paints nothing under a pile cap or a footing that overturns', () => {
    const f = footing(0, 0);
    expect(pressureCells({ row: { ...f, cap: {} } as unknown as FootingRow, box: { x0: 0, x1: 2, y0: 0, y1: 3 } })).toEqual([]);
    expect(pressureCells({ row: { ...f, bearing: { ...f.bearing!, overturns: true } }, box: { x0: 0, x1: 2, y0: 0, y1: 3 } })).toEqual([]);
  });
});

describe('the lines a plan without axes is dimensioned from', () => {
  it('are those with two columns or more, a column alone and a wall leaving none', () => {
    const col = (x: number, y: number) => ({ kind: 'column', at: [x, y] });
    const items = [col(0, 0), col(6, 0.02), col(6.01, 5), col(0, 5), col(3.2, 2), { kind: 'wall' }] as never;
    expect(columnLines(items, 0)).toEqual([0, expect.closeTo(6.005, 9)]);
    expect(columnLines(items, 1)).toEqual([expect.closeTo(0.01, 9), 5]);
    expect(columnLines([], 0)).toEqual([]);
  });
});

describe('bands of colour', () => {
  it('puts every cell in one band', () => {
    const cells = [0, 2.5, 5, 9.99, 10].map((v, i) => ({ box: { x0: i, x1: i + 1, y0: 0, y1: 1 }, v }));
    expect(cells.map((c) => bandOf(c.v, 0, 10, 4))).toEqual([0, 1, 2, 3, 3]);
    expect(cellBands(cells, 0, 10, 4).map((p) => p.split('Z').length - 1)).toEqual([1, 1, 1, 2]);
    expect(bandOf(3, 3, 3, 8)).toBe(0);
  });

  it('splits a triangle between its bands without losing or repeating area', () => {
    const tris: MapTriangle[] = [{ p: [[0, 0], [4, 0], [0, 3]], v: [0, 10, 4] }, { p: [[4, 0], [4, 3], [0, 3]], v: [10, 7, 4] }];
    const bands = triangleBands(tris, 0, 10, 8);
    expect(bands.reduce((s, p) => s + area(p), 0)).toBeCloseTo(12, 2);
    const half = triangleBands([{ p: [[0, 0], [2, 0], [0, 2]], v: [0, 1, 0] }], 0, 1, 2);
    expect(area(half[1]!)).toBeCloseTo(0.5, 3);
  });

  it('reads a shell only where every node has a value', () => {
    const nodes = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
    expect(shellTriangles(nodes, [1, 2, 3, 4])).toHaveLength(2);
    expect(shellTriangles(nodes, [1, 2, undefined, 4])).toEqual([]);
    expect(shellTriangles([nodes[0], undefined, nodes[2]], [1, 2, 3])).toEqual([]);
  });
});
