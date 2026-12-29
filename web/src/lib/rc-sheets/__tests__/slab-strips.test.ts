import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { slabDemands } from '../demands';
import { SLAB_FACES, type SlabFace } from '../slab-row';
import { governingFace, slabStrips, stripProfile } from '../slab-strips';

type M = readonly [number, number, number];
const X0 = 10, Y0 = -3;

/** An nx × ny mesh over a panel off the origin, each element with its own moments in each combination. */
function demand(xs: number[], ys: number[], combos: M[][]) {
  const id = (i: number, j: number) => 1 + i + j * xs.length;
  const nodes = new Map(ys.flatMap((y, j) => xs.map((x, i) => [id(i, j), { id: id(i, j), x: X0 + x, y: Y0 + y, z: 3 }] as const)));
  const quads = new Map<number, { id: number; nodes: number[]; thickness: number }>();
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) quads.set(100 + quads.size, { id: 100 + quads.size, nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], thickness: 0.15 });
  const ids = [...quads.keys()];
  return slabDemands({
    nodes, elements: new Map(), sections: new Map(), supportNodes: new Set<number>(), shells: { nodes, quads },
    groups: [{ id: 1, name: 'L1', kind: 'slab', elements: [], quads: ids, plates: [] }],
    sets: combos.map((ms, n) => ({ name: `U${n}`, result: { quadStresses: ids.map((q, k) => ({ elementId: q, sigmaXx: 0, sigmaYy: 0, tauXy: 0, mx: ms[k]![0], my: ms[k]![1], mxy: ms[k]![2], qx: 1, qy: 1 })) } as unknown as AnalysisResults3D })),
  } as never, () => 0.15)[0]!;
}
const CAP = 20;
const rowOf = (d: ReturnType<typeof demand>) => ({
  demand: d, adopted: Object.fromEntries(SLAB_FACES.map((f) => [f, { dia: 8, spacing: 0.15 }])) as never,
  faces: Object.fromEntries(SLAB_FACES.map((f) => [f, { mu: d.m[f].value, phiMn: CAP }])) as never,
});
const cuts = fc.array(fc.integer({ min: 2, max: 12 }), { minLength: 1, maxLength: 5 }).map((w) => w.reduce((xs, v) => [...xs, Math.round((xs.at(-1)! + v / 8) * 1e4) / 1e4], [0]));
const panel = fc.tuple(cuts, cuts).chain(([xs, ys]) => {
  const n = (xs.length - 1) * (ys.length - 1), v = fc.integer({ min: -30, max: 30 });
  return fc.tuple(fc.constant(xs), fc.constant(ys), fc.array(fc.array(fc.tuple(v, v, v), { minLength: n, maxLength: n }), { minLength: 1, maxLength: 3 }));
});

describe('a panel strip by strip', () => {
  it('cover its width once, and their largest moment is the one its mesh is designed for', () => {
    fc.assert(fc.property(panel, fc.constantFrom(...SLAB_FACES), ([xs, ys, combos], face) => {
      const d = demand(xs, ys, combos), strips = slabStrips(rowOf(d), face);
      const across = face.endsWith('X') ? d.ly : d.lx;
      expect(strips[0]!.from).toBe(0);
      expect(strips.at(-1)!.to).toBeCloseTo(across, 9);
      strips.slice(1).forEach((s, i) => expect(s.from).toBeCloseTo(strips[i]!.to, 9));
      expect(Math.max(...strips.map((s) => s.mu))).toBeCloseTo(Math.max(0, d.m[face].value), 6);
      for (const s of strips) expect(s.ratio).toBeCloseTo(s.mu / CAP, 9);
    }), { numRuns: 80, seed: 20261228 });
  });

  it('draw along the bars the same moment they read, over the whole length', () => {
    fc.assert(fc.property(panel, fc.constantFrom(...SLAB_FACES), ([xs, ys, combos], face) => {
      const d = demand(xs, ys, combos), row = rowOf(d);
      for (const s of slabStrips(row, face)) {
        const p = stripProfile(row, face, s);
        expect(p[0]!.from).toBeCloseTo(0, 6);
        expect(p.at(-1)!.to).toBeCloseTo(face.endsWith('X') ? d.lx : d.ly, 6);
        expect(Math.max(...p.map((x) => x.mu))).toBeCloseTo(s.mu, 6);
        if (s.mu > 0) expect(p.some((x) => s.at > x.from && s.at < x.to && Math.abs(x.mu - s.mu) < 1e-6)).toBe(true);
      }
    }), { numRuns: 60, seed: 20261228 });
  });

  it('put a moment in the strip and the place it is at', () => {
    const none: M = [0, 0, 0];
    // Elements run along y first: the third of a 2 × 2 mesh is x 2–4, y 0–1.
    const d = demand([0, 2, 4], [0, 1, 2], [[none, none, [12, 0, 0], none], [none, [0, -9, 0], none, none]]);
    const row = rowOf(d);
    expect(slabStrips(row, 'bottomX').map((s) => [s.mu, s.at])).toEqual([[12, 3], [0, 0]]);
    expect(slabStrips(row, 'topY').map((s) => [s.mu, s.at])).toEqual([[9, 1.5], [9, 1.5], [0, 0], [0, 0]]);
    expect(stripProfile(row, 'bottomX', { from: 0, to: 1 })).toEqual([{ from: 0, to: 2, mu: 0 }, { from: 2, to: 4, mu: 12 }]);
    expect(governingFace(row)).toBe('bottomX' satisfies SlabFace);
  });

  it('are none where the panel has no place in plan or no moments read', () => {
    const d = demand([0, 2], [0, 2], [[[5, 5, 0]]]);
    expect(slabStrips(rowOf({ ...d, bounds: undefined }), 'bottomX')).toEqual([]);
    expect(slabStrips(rowOf({ ...d, faceField: undefined }), 'bottomX')).toEqual([]);
  });
});
