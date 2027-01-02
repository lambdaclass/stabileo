import { describe, expect, it } from 'vitest';
import polygonClipping, { type Polygon } from 'polygon-clipping';
import type { P2 } from '../draw-on-plan';
import { areaInZones, outerSides, outlineArea, solidStrips, wholeBands, type Band, type Outline } from '../solid-strips';

const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const frame = (pts: readonly P2[], width: number): Band[] => pts.map((A, k) => ({ A, B: pts[(k + 1) % pts.length]!, width }));
const total = (o: readonly Outline[]) => o.reduce((t, z) => t + outlineArea(z), 0);
const overlap = (o: readonly Outline[]) => o.reduce((t, a, i) => t + o.slice(i + 1).reduce((s, b) => s + polygonClipping.intersection([a] as Polygon, [b] as Polygon).reduce((q, p) => q + outlineArea(p[0]!), 0), 0), 0);

const X = 6, Y = 5, B = 0.2, SIDE = 0.3, panel = rect(0, 0, X, Y), edge = B / 2 + SIDE;

describe('the solid strips of a ribbed slab', () => {
  it('run along the four beams of a panel, to the width asked from their faces, and never overlap', () => {
    const strips = solidStrips({ pts: panel }, SIDE, frame(panel, B));
    expect(total(strips)).toBeCloseTo(X * Y - (X - 2 * edge) * (Y - 2 * edge), 9);
    expect(overlap(strips)).toBeLessThan(1e-9);
  });

  it('leave none where no width is asked or no beam is there', () => {
    expect(solidStrips({ pts: panel }, 0, frame(panel, B))).toEqual([]);
    expect(solidStrips({ pts: panel }, SIDE, [])).toEqual([]);
    expect(solidStrips({ pts: panel }, SIDE, [{ A: { x: 0, y: 9 }, B: { x: 6, y: 9 }, width: B }])).toEqual([]);
  });

  it('take both sides of a beam inside the slab and stop at its free end', () => {
    const strips = solidStrips({ pts: panel }, SIDE, [{ A: { x: 2, y: 0 }, B: { x: 2, y: 3 }, width: B }]);
    expect(total(strips)).toBeCloseTo(2 * edge * 3, 9);
  });

  it('leave out the openings and the solid heads, whatever the order of the beams', () => {
    const hole = rect(1, 0.1, 2, 0.9), heads: Outline[] = [[[0, 0], [1, 0], [1, 1], [0, 1]]];
    const bands = frame(panel, B), ring = X * Y - (X - 2 * edge) * (Y - 2 * edge), inRing = (1 * 1) - (1 - edge) ** 2;
    for (const order of [bands, [...bands].reverse()]) {
      const strips = solidStrips({ pts: panel, holes: [hole] }, SIDE, order, heads);
      expect(total(strips)).toBeCloseTo(ring - (edge - 0.1) * 1 - inRing, 9);
      expect(overlap([...strips, ...heads])).toBeLessThan(1e-9);
    }
  });

  it('go round an opening that lies whole inside one, as pieces without openings of their own', () => {
    const hole = rect(2, 0.1, 2.5, 0.3), strips = solidStrips({ pts: panel, holes: [hole] }, SIDE, [{ A: panel[0]!, B: panel[1]!, width: B }]);
    expect(total(strips)).toBeCloseTo(edge * X - 0.5 * 0.2, 9);
    expect(overlap([...strips, hole.map((p): [number, number] => [p.x, p.y])])).toBeLessThan(1e-9);
  });

  it('are the same turned with the slab', () => {
    const turn = (p: P2): P2 => { const c = Math.cos(0.53), s = Math.sin(0.53); return { x: 3 + c * p.x - s * p.y, y: -2 + s * p.x + c * p.y }; };
    const pts = panel.map(turn), strips = solidStrips({ pts }, SIDE, frame(pts, B));
    expect(total(strips)).toBeCloseTo(X * Y - (X - 2 * edge) * (Y - 2 * edge), 4);
    expect(overlap(strips)).toBeLessThan(1e-6);
  });

  it('are bounded by the line where the depth changes, with no line where two of them meet', () => {
    const sides = outerSides(solidStrips({ pts: panel }, SIDE, frame(panel, B)));
    const length = sides.reduce((t, [a, b]) => t + Math.hypot(b.x - a.x, b.y - a.y), 0);
    expect(length).toBeCloseTo(2 * (X + Y) + 2 * (X + Y - 4 * edge), 6);
  });

  it('are the same whatever pieces their beams come in, and in whatever order', () => {
    const whole = frame(panel, B), cut = (b: Band, at: number[]): Band[] => [0, ...at, 1].slice(1).map((t, k, all) => {
      const s = k ? all[k - 1]! : 0, on = (r: number): P2 => ({ x: b.A.x + r * (b.B.x - b.A.x), y: b.A.y + r * (b.B.y - b.A.y) });
      return k % 2 ? { A: on(t), B: on(s), width: b.width } : { A: on(s), B: on(t), width: b.width };
    });
    const pieces = whole.flatMap((b) => cut(b, [0.1, 1 / 3, 0.77])).reverse();
    expect(wholeBands(pieces)).toHaveLength(4);
    expect(solidStrips({ pts: panel }, SIDE, wholeBands(pieces))).toEqual(solidStrips({ pts: panel }, SIDE, wholeBands(whole)));
    const wider = { ...whole[0]!, width: B + 0.1 }, apart = { A: { x: X + 1, y: 0 }, B: { x: X + 3, y: 0 }, width: B };
    expect(wholeBands([...whole, wider, apart]), 'another width, or a gap between them, is another beam').toHaveLength(6);
  });

  it('measure how much of a slab they take, less its openings', () => {
    const hole = rect(0.1, 2, 0.3, 3), zones = solidStrips({ pts: panel }, SIDE, frame(panel, B));
    expect(areaInZones(panel, [hole], zones)).toBeCloseTo(total(zones) - 0.2, 9);
  });
});
