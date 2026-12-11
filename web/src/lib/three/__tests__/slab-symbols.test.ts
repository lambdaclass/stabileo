import { describe, expect, it } from 'vitest';
import { clipToRegion, slabPattern, spanArrow, buildSlabSymbols, type SlabSymbol } from '../slab-symbols';
import type { P2 } from '../../model/building/draw-on-plan';

const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const inside = (p: P2, poly: readonly P2[]) => {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i]!, b = poly[j]!; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r; }
  return r;
};
const mid = ([a, b]: [P2, P2]): P2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const angleOf = ([a, b]: [P2, P2]) => ((Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 360) % 180;
/** Offsets across the direction `deg` of the lines drawn along it, sorted and rounded to mm. */
const offsets = (segs: Array<[P2, P2]>, deg: number) => {
  const r = (deg * Math.PI) / 180, v = { x: -Math.sin(r), y: Math.cos(r) };
  return [...new Set(segs.filter((s) => Math.abs(angleOf(s) - deg) < 1e-6 || Math.abs(angleOf(s) - deg - 180) < 1e-6).map((s) => Math.round((s[0].x * v.x + s[0].y * v.y) * 1000) / 1000))].sort((a, b) => a - b);
};

describe('the slabs drawn on the plan as their type is built', () => {
  const outline = rect(0, 0, 6, 4.8);
  const hole = rect(2, 2, 3.5, 3.2);

  it('a segment is clipped to the outline less its holes', () => {
    expect(clipToRegion({ x: -1, y: 2.5 }, { x: 7, y: 2.5 }, [outline, hole]).map(([a, b]) => [+a.x.toFixed(9), +b.x.toFixed(9)])).toEqual([[0, 2], [3.5, 6]]);
  });

  it('a joist slab draws each joist by its two faces, at its spacing, along its direction, never over a hole', () => {
    const s: SlabSymbol = { outline, holes: [hole], z: 3, typology: 'joist', ribs: { spacing: 0.6, rib: 0.12 }, angle: 0 };
    const segs = slabPattern(s);
    expect(segs.every((g) => Math.abs(angleOf(g)) < 1e-9 || Math.abs(angleOf(g) - 180) < 1e-9), 'all along X').toBe(true);
    const ys = offsets(segs, 0);
    expect(ys.slice(0, 4)).toEqual([0.24, 0.36, 0.84, 0.96]);
    expect(segs.some((g) => inside(mid(g), hole)), 'none across the hole').toBe(false);
    expect(segs.every((g) => inside(mid(g), outline))).toBe(true);
  });

  it('a joist slab turned 30° draws its joists at 30°, inside the outline, a span arrow along them', () => {
    const s: SlabSymbol = { outline, z: 3, typology: 'joist', ribs: { spacing: 0.6, rib: 0.12 }, angle: 30 };
    const segs = slabPattern(s);
    expect(segs.length).toBeGreaterThan(10);
    expect(segs.every((g) => Math.abs(angleOf(g) - 30) < 1e-6)).toBe(true);
    const across = offsets(segs, 30);
    const gaps = across.slice(1).map((c, i) => Math.round((c - across[i]!) * 1000) / 1000);
    expect(new Set(gaps), 'a rib\'s width, then the gap to the next').toEqual(new Set([0.12, 0.48]));
    const arrow = spanArrow(s);
    expect(arrow.length).toBe(5);
    expect(angleOf(arrow[0]!)).toBeCloseTo(30, 6);
  });

  it('a waffle draws its ribs both ways, so its coffers show at their size, and none over its drop panels', () => {
    const drop = rect(0, 0, 1, 1);
    const segs = slabPattern({ outline, z: 3, typology: 'waffle', ribs: { spacing: 0.8, rib: 0.15 }, angle: 0, solid: [drop] });
    const xs = offsets(segs, 90).map((c) => -c), ys = offsets(segs, 0);
    expect(ys.slice(0, 2)).toEqual([0.325, 0.475]);
    expect(xs.length).toBeGreaterThan(10);
    expect(ys.length).toBeGreaterThan(10);
    expect(segs.some((g) => inside(mid(g), drop))).toBe(false);
  });

  it('a hollow-core floor draws the joints between its planks at their width, and its holes are left open', () => {
    const segs = slabPattern({ outline, holes: [hole], z: 3, typology: 'hollowCore', plankWidth: 1.2, angle: 0 });
    expect(offsets(segs, 0)).toEqual([1.2, 2.4, 3.6]);
    expect(segs.some((g) => inside(mid(g), hole))).toBe(false);
    expect(offsets(slabPattern({ outline, z: 3, typology: 'hollowCore', plankWidth: 0.6, angle: 90 }), 90).length).toBe(9);
  });

  it('a solid slab is crossed, the cross clipped by a hole under it', () => {
    const big = rect(2.5, 1.9, 3.5, 2.9);
    const segs = slabPattern({ outline, holes: [big], z: 3, typology: 'solid' });
    expect(segs.length).toBeGreaterThanOrEqual(2);
    expect(segs.some((g) => inside(mid(g), big))).toBe(false);
    expect(spanArrow({ outline, z: 3, typology: 'solid' })).toEqual([]);
  });

  it('the group names its pattern and its span arrow', () => {
    const g = buildSlabSymbols([{ outline, z: 3, typology: 'hollowCore', angle: 90 }])!;
    expect(g.getObjectByName('slabPattern')).toBeTruthy();
    expect(g.getObjectByName('spanArrow')).toBeTruthy();
  });
});
