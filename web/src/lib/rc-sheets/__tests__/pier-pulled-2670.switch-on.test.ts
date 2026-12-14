import { describe, it, expect } from 'vitest';
import { outlineInertia, outlinePulled } from '../piers';

const L = { outer: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 0.2 }, { x: 0.2, y: 0.2 }, { x: 0.2, y: 1 }, { x: 0, y: 1 }], holes: [] };
const c = { x: 0.116 / 0.36, y: 0.116 / 0.36 };
const area = 0.36;

describe('#2670 c60: whether a pier\'s section is pulled, by its product of inertia', () => {
  it('reads the L\'s product of inertia from its two legs', () => {
    const { ix, iy, ixy } = outlineInertia(L, c);
    const legX = 1 * 0.2 ** 3 / 12 + 0.2 * (0.1 - c.y) ** 2, legY = 0.2 * 0.8 ** 3 / 12 + 0.16 * (0.6 - c.y) ** 2;
    expect(ix).toBeCloseTo(legX + legY, 12);
    expect(iy).toBeCloseTo(legX + legY, 12);
    expect(ixy).toBeCloseTo(0.2 * (0.5 - c.x) * (0.1 - c.y) + 0.16 * (0.1 - c.x) * (0.6 - c.y), 12);
  });

  it('is pulled at the L\'s far corner where the bending about one axis alone, read without Ixy, keeps it pressed', () => {
    const { ix, iy, ixy } = outlineInertia(L, c);
    const mx = 10, det = ix * iy - ixy * ixy;
    const exact = Math.max(...L.outer.map((v) => Math.abs((iy * (v.y - c.y) - ixy * (v.x - c.x)) / det))) * mx;
    const withoutIxy = (1 - c.y) / ix * mx;
    expect(exact).toBeGreaterThan(withoutIxy * 1.3);
    const n = 0.5 * (exact + withoutIxy) * area;
    expect(n / area - withoutIxy).toBeGreaterThan(0);
    expect(outlinePulled(L, c, area, [{ n, mx, my: 0 }])).toBe(true);
    expect(outlinePulled(L, c, area, [{ n, mx: -mx, my: 0 }])).toBe(true);
  });

  it('is pressed where the axial force outweighs the bending at every corner', () => {
    const { ix, iy, ixy } = outlineInertia(L, c);
    const mx = 10, my = 4, det = ix * iy - ixy * ixy;
    const worst = Math.max(...[mx, -mx].flatMap((a) => [my, -my].flatMap((b) => L.outer.map((v) => ((a * iy - b * ixy) * (v.y - c.y) + (b * ix - a * ixy) * (v.x - c.x)) / det))));
    expect(outlinePulled(L, c, area, [{ n: worst * area * 1.01, mx, my }])).toBe(false);
    expect(outlinePulled(L, c, area, [{ n: worst * area * 0.99, mx, my }])).toBe(true);
  });

  it('matches the rectangle\'s N/A − M·y/I at its corners', () => {
    const r = { outer: [{ x: 0, y: 0 }, { x: 0.4, y: 0 }, { x: 0.4, y: 2 }, { x: 0, y: 2 }], holes: [] };
    const rc = { x: 0.2, y: 1 }, a = 0.8, i = 0.4 * 8 / 12, j = 2 * 0.064 / 12;
    const edge = (30 * 1) / i + (2 * 0.2) / j;
    expect(outlineInertia(r, rc).ixy).toBeCloseTo(0, 12);
    expect(outlinePulled(r, rc, a, [{ n: edge * a * 1.001, mx: 30, my: 2 }])).toBe(false);
    expect(outlinePulled(r, rc, a, [{ n: edge * a * 0.999, mx: 30, my: 2 }])).toBe(true);
  });
});
