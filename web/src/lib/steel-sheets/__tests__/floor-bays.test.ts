import { describe, expect, it } from 'vitest';
import { floorBays, type BeamLine } from '../floor-bays';

const Z = 4;
const node = (p: [number, number]) => p[0] * 1000 + p[1];
const beam = (key: string, a: [number, number], b: [number, number]): BeamLine => ({ key, level: '+4', i: node(a), j: node(b), a: [...a, Z], b: [...b, Z] });
const posts = (xs: number[], ys: number[]) => new Set(xs.flatMap((x) => ys.map((y) => node([x, y]))));

/** nx bays of 9 m along x with their main beams, ny bays of 8 m along y with a secondary beam at each third. */
function grid(nx: number, ny: number, at: readonly number[] = [3, 6]): BeamLine[] {
  const out: BeamLine[] = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) out.push(beam(`M${i}${j}`, [i * 9, j * 8], [(i + 1) * 9, j * 8]));
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i <= nx; i++) out.push(beam(`C${i}${j}`, [i * 9, j * 8], [i * 9, (j + 1) * 8]));
    for (let i = 0; i < nx; i++) for (const x of at) out.push(beam(`S${i}${j}${x}`, [i * 9 + x, j * 8], [i * 9 + x, (j + 1) * 8]));
  }
  return out;
}

describe('the bays of a steel floor', () => {
  it('reads spans, spacing and bays in a row; the beams on the column lines go with them', () => {
    const bays = floorBays(grid(3, 2), posts([0, 9, 18, 27], [0, 8, 16]));
    expect(bays).toHaveLength(12);
    for (const b of bays) expect(b).toMatchObject({ Lb: 8, b: 3, spacings: 3, np: 3, nb: 2 });
    expect(new Set(bays.map((b) => b.main![0]![2]))).toEqual(new Set(['1']));
    expect(bays.some((b) => b.edge || b.irregular)).toBe(false);
  });

  it('one row of bays leaves only edge main beams', () => {
    for (const b of floorBays(grid(2, 1), posts([0, 9, 18], [0, 8]))) expect(b).toMatchObject({ edge: 'main', np: 2, nb: 1 });
  });

  it('uneven spacing falls outside the method', () => {
    expect(floorBays(grid(1, 1, [2, 6]), posts([0, 9], [0, 8])).every((b) => b.irregular)).toBe(true);
  });

  it('beams from column to column take their spacing from their neighbours', () => {
    const rows = [0, 3, 6, 9].map((y) => beam(`B${y}`, [0, y], [7, y]));
    const ties = [0, 3, 6].flatMap((y) => [beam(`T${y}`, [0, y], [0, y + 3]), beam(`U${y}`, [7, y], [7, y + 3])]);
    const bays = floorBays([...rows, ...ties], posts([0, 7], [0, 3, 6, 9]));
    expect(bays.map((b) => b.secondary[0])).toEqual(['B0', 'B3', 'B6', 'B9']);
    expect(bays[1]).toMatchObject({ Lb: 7, b: 3, spacings: 1, np: 3, nb: 1 });
    expect(bays[1]!.edge).toBeUndefined();
    expect(bays[0]!.edge).toBe('secondary');
  });

  it('main and secondary beams cut at every joint read the same', () => {
    const cut = (l: BeamLine): BeamLine[] => {
      const across = l.a[1] === l.b[1], from = across ? l.a[0] : l.a[1], to = across ? l.b[0] : l.b[1], step = across ? 3 : 4;
      return Array.from({ length: (to - from) / step }, (_, k) => { const [p, q] = [from + k * step, from + (k + 1) * step]; return beam(`${l.key}-${k}`, across ? [p, l.a[1]] : [l.a[0], p], across ? [q, l.a[1]] : [l.a[0], q]); });
    };
    const bays = floorBays(grid(3, 2).flatMap(cut), posts([0, 9, 18, 27], [0, 8, 16]));
    expect(bays).toHaveLength(12);
    for (const b of bays) { expect(b).toMatchObject({ Lb: 8, b: 3, spacings: 3, np: 3, nb: 2 }); expect(b.secondary).toHaveLength(2); expect(b.main).toHaveLength(3); }
  });

  it('a sloping beam is no floor', () => {
    expect(floorBays([{ key: 'R', level: '', i: 1, j: 2, a: [0, 0, 3], b: [6, 0, 5] }, { key: 'Q', level: '', i: 3, j: 4, a: [0, 3, 3], b: [6, 3, 5] }], new Set([1, 2, 3, 4]))).toEqual([]);
  });
});
