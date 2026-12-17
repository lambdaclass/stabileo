import { describe, it, expect } from 'vitest';
import { checkModel, pairsCloserThan } from '../model-diagnostics';
import { weldTolerance } from '../../model/weld-tolerance';

type P = { x: number; y: number; z?: number };

function nested(points: P[], within: number): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < points.length; i++) for (let j = i + 1; j < points.length; j++) {
    const a = points[i]!, b = points[j]!;
    const dx = a.x - b.x, dy = a.y - b.y, dz = (a.z ?? 0) - (b.z ?? 0);
    if (dx * dx + dy * dy + dz * dz < within * within) out.push([i, j]);
  }
  return out;
}

function cloud(n: number, seed: number, span: number): P[] {
  let s = seed;
  const next = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
  const points: P[] = [];
  for (let i = 0; i < n; i++) {
    const copy = i > 4 && next() < 0.3 ? points[Math.floor(next() * i)]! : null;
    const jitter = () => (next() - 0.5) * 2.4e-3;
    points.push(copy
      ? { x: copy.x + jitter(), y: copy.y + jitter(), z: (copy.z ?? 0) + jitter() }
      : { x: (next() - 0.5) * span, y: (next() - 0.5) * span, ...(next() < 0.8 ? { z: (next() - 0.5) * span } : {}) });
  }
  return points;
}

describe('pairsCloserThan', () => {
  it.each([[400, 1, 0.02], [400, 2, 20], [900, 3, 4], [300, 4, 2000]])('gives the pairs of the nested loops, in their order: %i points, seed %i, over %f m', (n, seed, span) => {
    const points = cloud(n, seed, span);
    const expected = nested(points, 1e-3);
    expect(expected.length).toBeGreaterThan(10);
    expect(pairsCloserThan(points, 1e-3)).toEqual(expected);
  });

  it('keeps the strict limit at cell borders and across negative coordinates', () => {
    const w = 1e-3;
    const points: P[] = [
      { x: 0, y: 0, z: 0 }, { x: w, y: 0, z: 0 }, { x: w * 0.999999, y: 0, z: 0 }, { x: -w * 0.999999, y: 0, z: 0 },
      { x: 2 * w, y: 0 }, { x: 2 * w - 1e-9, y: 0 }, { x: 2 * w + 1e-9, y: 0 }, { x: -2 * w, y: -2 * w, z: -2 * w }, { x: -2 * w - 5e-4, y: -2 * w + 5e-4, z: -2 * w - 5e-4 },
    ];
    const expected = nested(points, w);
    expect(expected).toContainEqual([0, 2]);
    expect(expected).not.toContainEqual([0, 1]);
    expect(pairsCloserThan(points, w)).toEqual(expected);
  });

  it.each([
    ['a coordinate that is not a number', [{ x: 0, y: 0 }, { x: NaN, y: 0 }, { x: 1e-4, y: 0 }, { x: NaN, y: 0 }]],
    ['an infinite coordinate', [{ x: 0, y: 0 }, { x: Infinity, y: 0 }, { x: 1e-4, y: 0 }, { x: Infinity, y: 0 }]],
    ['a coordinate too large for a cell number', [{ x: 1e300, y: 0 }, { x: 1e300, y: 0 }, { x: 0, y: 0 }, { x: 1e-4, y: 0 }]],
    ['a cell number whose neighbour is not a number of its own', [{ x: 2 ** 53 * 2e-3, y: 0 }, { x: 2 ** 53 * 2e-3, y: 0 }, { x: -(2 ** 53) * 2e-3, y: 0 }, { x: -(2 ** 53) * 2e-3, y: 0 }]],
  ] as Array<[string, P[]]>)('answers as the nested loops with %s', (_, points) => {
    expect(pairsCloserThan(points, 1e-3)).toEqual(nested(points, 1e-3));
  });

  it.each([0, -1, NaN, Infinity])('answers as the nested loops for a limit of %f', (within) => {
    const points = cloud(60, 9, 0.01);
    expect(pairsCloserThan(points, within)).toEqual(nested(points, within));
  });

  it('gives each pair once for many points at one place', () => {
    const points: P[] = Array.from({ length: 300 }, (_, i) => ({ x: 4, y: i % 2 ? 7 : 7.0000001, z: 1 }));
    const found = pairsCloserThan(points, 1e-3);
    expect(found.length).toBe(300 * 299 / 2);
    expect(found).toEqual(nested(points, 1e-3));
  });

  it('reads each point once, however many there are', () => {
    let reads = 0;
    const points = cloud(3000, 5, 60).map((p) => ({ get x() { reads++; return p.x; }, y: p.y, z: p.z }));
    pairsCloserThan(points, 1e-3);
    expect(reads).toBe(3000);
  });
});

describe('checkModel on coincident nodes', () => {
  it('names the same pairs, in the same order, with the first node\'s position', () => {
    const k = weldTolerance() / 1e-3;
    const points = cloud(250, 7, 6).map((p) => ({ x: p.x * k, y: p.y * k, ...(p.z === undefined ? {} : { z: p.z * k }) }));
    const nodes = new Map(points.map((p, i) => [i + 1, { id: i + 1, x: p.x, y: p.y, ...(p.z === undefined ? {} : { z: p.z }) }]));
    const found = checkModel({ nodes, elements: new Map(), materials: new Map(), sections: new Map(), supports: new Map(), loads: [], loadCases: [], combinations: [] } as never)
      .filter((d) => d.code === 'MODEL_COINCIDENT_NODES');
    const expected = nested(points, weldTolerance());
    expect(expected.length).toBeGreaterThan(5);
    expect(found.map((d) => d.nodeIds)).toEqual(expected.map(([i, j]) => [i + 1, j + 1]));
    expect(found.map((d) => d.details)).toEqual(expected.map(([i]) => ({ x: points[i]!.x, y: points[i]!.y, z: points[i]!.z ?? 0 })));
  });
});
