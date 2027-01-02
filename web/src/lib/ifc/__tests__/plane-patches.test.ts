import { describe, expect, it } from 'vitest';
import type { V3 } from '../ifc-writer';
import { planePatches, shellNormal } from '../plane-patches';

/** A mesh over (x, y) cells of one metre, at z = slope·x, without the cells of `gone`. */
function mesh(nx: number, ny: number, slope: number, gone: readonly string[] = []) {
  const at = (n: number): V3 => [n % 100, Math.floor(n / 100), slope * (n % 100)];
  const shells = [];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) {
    if (gone.includes(`${x},${y}`)) continue;
    const a = y * 100 + x, nodes = [a, a + 1, a + 101, a + 100];
    shells.push({ key: `${x},${y}`, nodes: (x + y) % 2 ? [...nodes].reverse() : nodes, body: 'a' });
  }
  return { at, shells };
}
const area = (ring: readonly V3[], n: V3) => ring.reduce((s, p, i) => {
  const q = ring[(i + 1) % ring.length]!;
  return s + n[0] * (p[1] * q[2] - p[2] * q[1]) + n[1] * (p[2] * q[0] - p[0] * q[2]) + n[2] * (p[0] * q[1] - p[1] * q[0]);
}, 0) / 2;

describe('the flat pieces of a mesh', () => {
  it('an L with an opening on a slope is one outline of six corners and one opening, whichever way its shells turn', () => {
    const { at, shells } = mesh(5, 5, 0.75, ['4,4', '4,3', '3,4', '3,3', '1,1']);
    const [p, ...rest] = planePatches(shells, at);
    expect(rest).toEqual([]);
    expect(p!.keys).toHaveLength(20);
    expect(p!.outer).toHaveLength(6);
    expect(p!.holes.map((h) => h.length)).toEqual([4]);
    expect(p!.normal[2]).toBeCloseTo(0.8, 12);
    expect(area(p!.outer, p!.normal)).toBeCloseTo(21 * 1.25, 9);
    expect(area(p!.holes[0]!, p!.normal)).toBeCloseTo(-1.25, 9);
  });

  it('a ridge parts two slopes, and two bodies part a plane', () => {
    const at = (n: number): V3 => [[0, 0, 0], [3, 0, 1], [6, 0, 0], [0, 4, 0], [3, 4, 1], [6, 4, 0]][n] as V3;
    const two = [{ key: 'a', nodes: [0, 1, 4, 3], body: 'a' }, { key: 'b', nodes: [1, 2, 5, 4], body: 'a' }];
    expect(planePatches(two, at).map((p) => p.keys)).toEqual([['a'], ['b']]);
    const { at: on, shells } = mesh(2, 1, 0.5);
    expect(planePatches(shells.map((s, i) => ({ ...s, body: String(i) })), on)).toHaveLength(2);
  });

  it('keeps the whole area where the mesh does not close in one outline', () => {
    const { at, shells } = mesh(3, 3, 0.75, ['0,0', '1,1']);
    const pieces = planePatches(shells, at);
    expect(pieces.reduce((s, p) => s + area(p.outer, p.normal) + p.holes.reduce((h, r) => h + area(r, p.normal), 0), 0)).toBeCloseTo(7 * 1.25, 9);
  });

  it.each([['on the line', 0], ['a hundredth of a millimetre off it', 1e-5]])('a node a finer neighbour leaves on a long side, %s, opens nothing', (_, off) => {
    const { at, shells } = mesh(4, 3, 0.75, ['1,1', '2,1']);
    const placed = (n: number): V3 => { const [x, y, z] = at(n); return n === 102 ? [x, y + off, z] : n === 202 ? [x, y - off, z] : [x, y, z]; };
    const [p, ...rest] = planePatches([...shells, { key: 'long', nodes: [101, 103, 203, 201], body: 'a' }], placed);
    expect(rest).toEqual([]);
    expect(p!.holes).toEqual([]);
    expect(p!.outer).toHaveLength(4);
    expect(area(p!.outer, p!.normal)).toBeCloseTo(12 * 1.25, 9);
  });

  it('a seam of coincident nodes inside a piece opens nothing', () => {
    const { at, shells } = mesh(4, 3, 0.75);
    const twin = new Map([[102, 902]]), on = (n: number): V3 => at(n === 902 ? 102 : n);
    const cut = shells.map((s) => (s.key === '1,1' || s.key === '2,1' ? { ...s, nodes: s.nodes.map((n) => twin.get(n) ?? n) } : s));
    const pieces = planePatches(cut, on);
    expect(pieces.every((p) => p.holes.every((h) => h.length > 2))).toBe(true);
    expect(pieces.reduce((s, p) => s + area(p.outer, p.normal), 0)).toBeCloseTo(12 * 1.25, 9);
  });

  it('a shell without area has no normal and no piece', () => {
    const at = (n: number): V3 => [n, 0, 0];
    expect(shellNormal([at(0), at(1), at(2)])).toBeNull();
    expect(planePatches([{ key: 'a', nodes: [0, 1, 2], body: 'a' }], at)).toEqual([]);
  });
});
