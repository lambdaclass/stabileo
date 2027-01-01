import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { freeEdgesAt, openSides, perimeterAt, positionOf, slabContour, type EdgeDistances } from '../slab-free-edge';
import { criticalSection } from '../punching-shear';
import { criticalGeometry } from '../punching-moment';
import { jointPosition, withSlabEdges, type SlabColumnJoint } from '../slab-punching';

type P = { x: number; y: number };
const rect = (x0: number, y0: number, x1: number, y1: number): P[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const mesh = (x0: number, y0: number, x1: number, y1: number, n: number): P[][] => Array.from({ length: n * n }, (_, k) => {
  const i = k % n, j = Math.floor(k / n), dx = (x1 - x0) / n, dy = (y1 - y0) / n;
  return rect(x0 + i * dx, y0 + j * dy, x0 + (i + 1) * dx, y0 + (j + 1) * dy);
});
const column = (node: P, b: number, h: number, centre = node) => ({ node, centre, b: [1, 0] as const, h: [0, 1] as const, half: [b / 2, h / 2] as const });
const sidesAt = (shells: P[][], node: P, b: number, h: number, off: number, centre = node, rounded = false) => openSides(freeEdgesAt(slabContour(shells), column(node, b, h, centre), 2), b, h, off, rounded);

/** The length of the perimeter inside the slab, walked point by point: owes nothing to the module. */
function walked(shells: P[][], c: P, b: number, h: number, off: number): number {
  const X = b / 2 + off, Y = h / 2 + off, n = 4000;
  const on = (p: P) => shells.some((s) => p.x >= s[0]!.x && p.x <= s[1]!.x && p.y >= s[0]!.y && p.y <= s[2]!.y);
  return ([[-X, -Y, X, -Y], [X, -Y, X, Y], [X, Y, -X, Y], [-X, Y, -X, -Y]] as const).reduce((sum, [x0, y0, x1, y1]) => {
    const L = Math.hypot(x1 - x0, y1 - y0);
    let inside = 0;
    for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (on({ x: c.x + x0 + (x1 - x0) * t, y: c.y + y0 + (y1 - y0) * t })) inside++; }
    return sum + (L * inside) / n;
  }, 0);
}

describe('slabContour', () => {
  it('keeps the rim of a mesh and nothing between its shells', () => {
    const c = slabContour(mesh(0, 0, 6, 4, 4));
    expect(c).toHaveLength(16);
    expect(c.every((e) => e.rim)).toBe(true);
    expect(c.reduce((s, e) => s + Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), 0)).toBeCloseTo(20, 9);
  });

  it('reads no edge where a coarse shell meets two fine ones, whichever way the shells turn', () => {
    const c = slabContour([rect(0, 0, 2, 2), rect(2, 0, 3, 1).reverse(), rect(2, 1, 3, 2)]);
    expect(c.reduce((s, e) => s + Math.hypot(e.b.x - e.a.x, e.b.y - e.a.y), 0)).toBeCloseTo(10, 9);
  });

  it('keeps each floor its own rim where a ramp joins them into one slab', () => {
    const at = (z: number) => mesh(0, 0, 6, 6, 3).map((s) => s.map((p) => ({ ...p, z })));
    const floors = [...at(0), ...at(3), [{ x: 6, y: 0, z: 0 }, { x: 10, y: 0, z: 1.5 }, { x: 10, y: 2, z: 1.5 }, { x: 6, y: 2, z: 0 }], [{ x: 10, y: 2, z: 1.5 }, { x: 10, y: 0, z: 1.5 }, { x: 6, y: 0, z: 3 }, { x: 6, y: 2, z: 3 }]];
    const c = slabContour(floors);
    for (const z of [0, 3]) {
      const seen = (node: P) => openSides(freeEdgesAt(c, { ...column(node, 0.4, 0.4), node: { ...node, z } }, 3), 0.4, 0.4, 0.1);
      expect(seen({ x: 0, y: 4 })).toEqual({ nx: 0 });
      expect(seen({ x: 6, y: 6 })).toEqual({ px: 0, py: 0 });
      expect(seen({ x: 4, y: 4 })).toEqual({});
    }
  });

  it('does not take a ramp passing under a floor for more of that floor, nor a mesh that meets it for its end', () => {
    const at = (z: number, shells: P[][]) => shells.map((s) => s.map((p) => ({ ...p, z })));
    const ramp = [{ x: 0, y: 0, z: 0 }, { x: 12, y: 0, z: 3 }, { x: 12, y: 4, z: 3 }, { x: 0, y: 4, z: 0 }];
    const over = [...at(3, [rect(0, 0, 6, 4)]), ramp], node = { x: 6, y: 2 };
    const seen = (shells: P[][], z: number) => openSides(freeEdgesAt(slabContour(shells), { ...column(node, 0.4, 0.4), node: { ...node, z } }, 2), 0.4, 0.4, 0.1);
    expect(seen(over, 3)).toEqual({ px: 0 });
    const sloped = (x0: number, x1: number, ny: number) => mesh(0, 0, 1, 1, ny).map((s) => s.map((p) => ({ x: x0 + (x1 - x0) * p.x, y: 4 * p.y, z: (x0 + (x1 - x0) * p.x) / 4 })));
    expect(seen([...sloped(0, 6, 1), ...sloped(6, 12, 3)], 1.5)).toEqual({});
  });

  it('tells a hole from the rim', () => {
    const c = slabContour(mesh(0, 0, 3, 3, 3).filter((_, k) => k !== 4));
    expect(c.filter((e) => !e.rim)).toHaveLength(4);
    expect(c.filter((e) => e.rim)).toHaveLength(12);
  });
});

describe('openSides', () => {
  const b = 0.35, h = 0.35, d = 0.165;

  it('ends the perimeter at the column axis where the slab ends there', () => {
    const edge = sidesAt(mesh(0, 0, 6, 6, 4), { x: 0, y: 3 }, b, h, d / 2);
    expect(edge).toEqual({ nx: 0 });
    expect(perimeterAt(b, h, d / 2, edge)).toBeCloseTo(1.03, 9);
    const corner = sidesAt(mesh(0, 0, 6, 6, 4), { x: 0, y: 0 }, b, h, d / 2);
    expect(corner).toEqual({ nx: 0, ny: 0 });
    expect(perimeterAt(b, h, d / 2, corner)).toBeCloseTo(0.515, 9);
  });

  it('gives back the section at the column faces where the slab ends at them', () => {
    for (const [open, position, axis] of [[{ px: b / 2 }, 'edge', 'x'], [{ py: h / 2 }, 'edge', 'y'], [{ px: b / 2, py: h / 2 }, 'corner', 'x']] as const) {
      const was = criticalGeometry(b, h, d, position, axis), is = criticalGeometry(b, h, d, position, axis, open);
      for (const k of ['bo', 'cx', 'cy', 'JcX', 'JcY', 'cMaxX', 'cMaxY', 'enclosedArea'] as const) expect(is[k]).toBeCloseTo(was[k], 12);
      expect(criticalSection(b, h, d, position, 'rect', open).bo).toBeCloseTo(criticalSection(b, h, d, position).bo, 12);
    }
  });

  it('takes the perimeter to an edge just past the column, and closes it where that is shorter', () => {
    const at = (past: number) => sidesAt(mesh(-b / 2 - past, 0, 6, 6, 4), { x: 0, y: 3 }, b, h, d / 2);
    const limit = h / 2 + d;
    expect(positionOf(at(limit - 0.01))).toBe('edge');
    expect(positionOf(at(limit + 0.01))).toBe('interior');
  });

  it('measures from the centre of a column standing off its node', () => {
    expect(sidesAt(mesh(0, 0, 6, 6, 4), { x: 0, y: 3 }, b, h, d / 2, { x: b / 2, y: 3 })).toEqual({ nx: b / 2 });
  });

  it('leaves a hole away from the joint to the openings rule, and reads one the joint stands on', () => {
    const shells = mesh(0, 0, 6, 6, 6).filter((_, k) => k !== 14);
    expect(sidesAt(shells, { x: 4, y: 2 }, 0.3, 0.3, 0.08)).toEqual({});
    expect(sidesAt(shells, { x: 2, y: 2.5 }, 0.3, 0.3, 0.08)).toEqual({ px: 0 });
  });

  it('finds every edge a shorter perimeter could run to, however far, square or rounded', () => {
    const m = (min: number, max: number) => fc.double({ min, max, noNaN: true });
    fc.assert(fc.property(m(0.2, 1), m(0.2, 1), m(0.12, 0.5), m(0, 6), m(0, 6), fc.boolean(), (cb, ch, t, ex, ey, rounded) => {
      const shells = mesh(-ex, -ey, 20, 20, 3), off = rounded ? 2 * 0.9 * t : 0.45 * t;
      const joint = withSlabEdges({ nodeId: 1, at: { x: 0, y: 0 }, b: cb, h: ch } as SlabColumnJoint, slabContour(shells), t);
      const arc = rounded ? (Math.PI * off) / 2 : 2 * off, side = (c: number, e: number) => c / 2 + e;
      const shortest = Math.min(2 * (cb + ch) + 4 * arc, 2 * side(cb, ex) + ch + 2 * arc, 2 * side(ch, ey) + cb + 2 * arc, side(cb, ex) + side(ch, ey) + arc);
      const { open } = jointPosition(joint, [{ elementId: 1, nodeIds: [1, 2, 3, 4], points: rect(0, 0, 1, 1) }], off, rounded);
      expect(perimeterAt(cb, ch, off, open ?? {}, rounded)).toBeCloseTo(shortest, 9);
    }), { numRuns: 300 });
  });

  it('closes the perimeter on a small slab with an edge on each side, and never on no length', () => {
    const pad = (half: number) => sidesAt([rect(-half, -half, half, half)], { x: 0, y: 0 }, 0.3, 0.3, 0.1);
    expect(pad(1.05)).toEqual({});
    expect(perimeterAt(0.3, 0.3, 0.1, pad(0.9))).toBeCloseTo(1.8, 9);
    expect(positionOf(pad(0.9))).toBeNull();
  });

  it('names no position for a strip', () => {
    expect(positionOf(sidesAt([rect(-0.3, 0, 0.3, 6)], { x: 0, y: 3 }, 0.3, 0.3, 0.1))).toBeNull();
  });

  it('never counts perimeter the slab does not have, nor more than closing it', () => {
    const m = (min: number, max: number) => fc.double({ min, max, noNaN: true });
    fc.assert(fc.property(m(0.2, 1), m(0.2, 1), m(0.1, 0.5), m(0, 1.5), m(0, 1.5), (cb, ch, depth, ex, ey) => {
      const shells = mesh(-ex, -ey, 8, 8, 3), open = sidesAt(shells, { x: 0, y: 0 }, cb, ch, depth / 2);
      const bo = perimeterAt(cb, ch, depth / 2, open);
      expect(bo).toBeLessThanOrEqual(2 * (cb + ch + 2 * depth) + 1e-9);
      if (ex < cb / 2 + depth / 2 && ey < ch / 2 + depth / 2) expect(bo).toBeCloseTo(walked(shells, { x: 0, y: 0 }, cb, ch, depth / 2), 2);
    }), { numRuns: 60 });
  });

  it('turns with the column and mirrors with the slab', () => {
    const shells = mesh(0, 0, 6, 6, 3), node = { x: 0, y: 2 };
    const turned = shells.map((s) => s.map((p) => ({ x: -p.y, y: p.x })));
    const a = openSides(freeEdgesAt(slabContour(shells), column(node, 0.3, 0.6), 2), 0.3, 0.6, 0.1);
    const q = openSides(freeEdgesAt(slabContour(turned), { ...column({ x: -2, y: 0 }, 0.6, 0.3), half: [0.3, 0.15] }, 2), 0.6, 0.3, 0.1);
    expect(a).toEqual({ nx: 0 });
    expect(q).toEqual({ ny: 0 });
    expect(perimeterAt(0.3, 0.6, 0.1, a)).toBeCloseTo(perimeterAt(0.6, 0.3, 0.1, q), 12);
  });
});

it('rounds the corners as EN 1992-1-1 Fig. 6.15 draws them', () => {
  const c1 = 0.4, c2 = 0.3, d = 0.2, len = (open: EdgeDistances) => perimeterAt(c1, c2, 2 * d, open, true);
  expect(len({})).toBeCloseTo(2 * (c1 + c2) + 4 * Math.PI * d, 12);
  expect(len({ px: c1 / 2 })).toBeCloseTo(c2 + 2 * c1 + 2 * Math.PI * d, 12);
  expect(len({ px: c1 / 2, py: c2 / 2 })).toBeCloseTo(c1 + c2 + Math.PI * d, 12);
  expect(len({ px: 0 })).toBeCloseTo(c2 + c1 + 2 * Math.PI * d, 12);
});
