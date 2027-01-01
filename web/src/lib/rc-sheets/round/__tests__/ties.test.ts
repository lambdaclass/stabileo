import { describe, expect, it } from 'vitest';
import { ACI_BENDS } from '../../bars';
import { ringBars } from '../geometry';
import { bar3dLength } from '../../rebar-3d-geometry';
import { developedLength, shapeKey, shapeWeight } from '../../shape';
import type { ColumnAdopted } from '../../types';
import { ANCHOR_TURNS, coilText, roundHoop, spiralPath, spiralShape, windingRadius } from '../ties';

const COVER = 0.04;
const ring = (n: number, dia: number, tieDia = 10, o: Partial<ColumnAdopted> = {}): ColumnAdopted =>
  ({ ring: n, corner: dia, nx: 0, dx: 0, ny: 0, dy: 0, tieDia, tieSpacing: 0.05, ...o });
/** How near the centre a straight piece passes. */
const nearest = (p: readonly number[], q: readonly number[]) => { const d = [q[0]! - p[0]!, q[1]! - p[1]!], t = Math.min(1, Math.max(0, -(p[0]! * d[0]! + p[1]! * d[1]!) / (d[0]! ** 2 + d[1]! ** 2))); return Math.hypot(p[0]! + t * d[0]!, p[1]! + t * d[1]!); };
const span = (pts: readonly (readonly number[])[]) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(...p.map((x, k) => x - pts[i]![k]!)), 0);

describe('a circular hoop', () => {
  for (const [D, n, dia] of [[0.3, 6, 16], [0.4, 8, 20], [0.6, 10, 25], [0.8, 14, 25], [1.2, 24, 32]] as const) {
    it(`⌀${D * 100}: touches its bars without crossing them, closes 150 mm past the first and stays inside the cover`, () => {
      const a = ring(n, dia), h = roundHoop(D, a, COVER, ACI_BENDS);
      expect(h.slack).toBeGreaterThanOrEqual(-0.0005);
      expect(h.overlap).toBeGreaterThanOrEqual(0.15 - 1e-9);
      expect(h.overlap).toBeLessThan(0.15 + (2 * Math.PI * h.radius) / n);
      expect(Math.max(...h.pts.slice(1).map((p, i) => nearest(h.pts[i]!, p))) + a.tieDia / 2000).toBeCloseTo(D / 2 - COVER, 3);
      expect(Math.max(...h.pts.map(([x, y]) => Math.hypot(x, y)))).toBeLessThan(h.radius + 5e-4);
      expect(Math.abs(developedLength(h.shape) - span(h.pts))).toBeLessThan(2.5e-3);
      expect(developedLength(h.shape)).toBeGreaterThan(2 * Math.PI * h.radius + 0.15);
    });
  }

  it('is held by hooks that end inside the core, on its first and last bar', () => {
    const D = 0.5, a = ring(8, 20), h = roundHoop(D, a, COVER, ACI_BENDS), bars = ringBars(D, a, COVER);
    const near = (p: readonly number[]) => Math.min(...bars.map((b) => Math.hypot(b.x - p[0]!, b.y - p[1]!)));
    for (const end of [h.pts[0]!, h.pts.at(-1)!]) expect(Math.hypot(...end)).toBeLessThan(h.radius - 0.03);
    expect(near(h.pts[0]!)).toBeLessThan(0.12);
    expect(near(h.pts.at(-1)!)).toBeLessThan(0.12);
  });
});

describe('a spiral', () => {
  for (const [D, pitch, height, anchor] of [[0.4, 0.05, 2.7, 1.5], [0.6, 0.06, 3.4, 2.5], [1, 0.08, 4.13, 1.5]] as const) {
    it(`⌀${D * 100} at ${pitch * 100} cm: as long as its path in space, from the bottom to the top of its climb`, () => {
      const a = ring(8, 20, 10, { spiral: true, tieSpacing: pitch }), s = spiralShape(D, a, COVER, height, anchor), path = spiralPath(s);
      const turns = height / pitch, r = windingRadius(D, a, COVER);
      expect(s.coil).toMatchObject({ turns, pitch, flat: 2 * anchor });
      expect(developedLength(s)).toBeCloseTo(turns * Math.hypot(2 * Math.PI * r, pitch) + 2 * anchor * 2 * Math.PI * r, 9);
      expect(Math.max(...path.slice(1).map((p, i) => nearest(path[i]!, p)))).toBeCloseTo(r, 9);
      expect(bar3dLength({ segments: [path as [number, number, number][]], mandrel: s.mandrel, dia: 10 }) / developedLength(s)).toBeCloseTo(1, 3);
      expect(path[0]![2]).toBe(0);
      expect(path.at(-1)![2]).toBeCloseTo(height, 9);
      expect(path.every((p, i) => i === 0 || p[2] >= path[i - 1]![2] - 1e-12)).toBe(true);
      expect(path.filter((p) => p[2] === 0).length).toBeGreaterThanOrEqual(Math.floor(anchor * 16));
      expect(shapeWeight(s, 1)).toBeCloseTo(developedLength(s) * 7850 * Math.PI * 0.01 ** 2 / 4, 6);
    });
  }

  it('is another piece when its pitch, its turns or its diameter change, and the same when nothing does', () => {
    const at = (o: Partial<ColumnAdopted>, height = 2.7) => shapeKey(spiralShape(0.5, ring(8, 20, 10, { spiral: true, ...o }), COVER, height));
    expect(at({})).toBe(at({}));
    for (const other of [at({ tieSpacing: 0.06 }), at({ tieDia: 12 }), at({}, 3), shapeKey(roundHoop(0.5, ring(8, 20), COVER, ACI_BENDS).shape)]) expect(other).not.toBe(at({}));
  });

  it('writes its diameter out to out, its turns, its pitch and its flat turns', () => {
    const cm = (m: number) => String(Math.round(m * 1000) / 10);
    expect(ANCHOR_TURNS).toBe(1.5);
    expect(coilText(spiralShape(0.5, ring(8, 20, 10, { spiral: true }), COVER, 2.7), cm)).toBe('⌀=42 · 54×p=5 + 3×p=0');
    expect(coilText(roundHoop(0.5, ring(8, 20), COVER, ACI_BENDS).shape, cm)).toMatch(/^⌀=42 · \+\d+(\.\d)? · 2×135° · D=/);
  });
});
