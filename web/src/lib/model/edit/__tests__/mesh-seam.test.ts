import { describe, expect, it } from 'vitest';
import { meshStations } from '../mesh-stations';
import { mitc4Distorted } from '../../physical/plate';
import type { MeshOutput } from '../mesher';
import type { Vec3 } from '../affine';

const cell = (w: number, h: number): MeshOutput => ({
  points: [[0, 0, 3], [w, 0, 3], [w, h, 3], [0, h, 3]], cells: [[0, 1, 2, 3]], structured: true, boundary: new Set([0, 1, 2, 3]), plane: { o: [0, 0, 3], u: [1, 0, 0], v: [0, 1, 0] },
});
const area = (m: MeshOutput) => m.cells.reduce((t, c) => t + c.reduce((s, i, k) => { const p = m.points[i]!, q = m.points[c[(k + 1) % c.length]!]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, 0);

describe('the cells where the mesh of a plate meets the nodes of its neighbour', () => {
  it.each([[0.3, 0.5], [0.45, 0.35], [0.5, 0.6]])('have no quadrilateral the engine would withhold, wherever those nodes fall: a cell of %s × %s m', (w, h) => {
    const marks = [0.1, 0.25, 0.5, 0.7, 0.9];
    for (const a of marks) for (const b of marks.filter((v) => v >= a)) for (const top of [[], [w / 2], [w - 0.1]]) {
      const ys = [...new Set([a * h, b * h])], on = (p: Vec3, q: Vec3): Vec3[] => (p[0] === w && q[0] === w ? ys.map((y): Vec3 => [w, y, 3]) : p[1] === h && q[1] === h ? top.map((x): Vec3 => [x, h, 3]) : []);
      const m = meshStations(cell(w, h), on, 1e-4)!, name = `${ys} · ${top}`;
      expect(m.cells.filter((c) => c.length === 4 && mitc4Distorted(c.map((i) => m.points[i]!))), name).toEqual([]);
      expect(area(m), name).toBeCloseTo(w * h, 12);
      for (const p of [...on([w, 0, 3], [w, h, 3]), ...on([w, h, 3], [0, h, 3])]) expect(m.points, name).toContainEqual(p);
    }
  });
});
