import { describe, it, expect } from 'vitest';
import { placePlanLabels, segmentHitsBox, type Box } from '../slab-plan-labels';
import type { PlanBarDrawing } from '../slab-plan';

const overlap = (a: Box, b: Box) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.y0 < b.y1 - 1e-9 && b.y0 < a.y1 - 1e-9;
const size = { char: 0.07, height: 0.11, gap: 0.04 };
const text = (b: PlanBarDrawing) => `${b.mark} · Ø8 c/17,5 L=1,50`;

const bar = (id: string, dir: 'x' | 'y', from: [number, number], to: [number, number]): PlanBarDrawing => ({
  id, mark: id, layer: 'top', dir, kind: 'corner', label: '', at: from,
  pts: [from, to], band: [[9, 9], [9, 9.1]],
  legs: [{ at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2], length: Math.hypot(to[0] - from[0], to[1] - from[1]), out: dir === 'x' ? [0, 1] : [1, 0] }],
} as unknown as PlanBarDrawing);

describe('#2670 two corner bars of an exterior corner, each shorter than its label is long', () => {
  const x = bar('30', 'x', [0, 0], [1.5, 0]);
  const y = bar('31', 'y', [0.3, -0.5], [0.3, 1]);

  it('the second label moves off the first rather than over it', () => {
    const places = placePlanLabels([x, y], text, () => '', size);
    const a = places.get('30')!.box, b = places.get('31')!.box;
    expect(overlap(a, b), JSON.stringify([a, b])).toBe(false);
    expect(segmentHitsBox(y.pts[0]!, y.pts[1]!, b)).toBe(false);
  });

  it('either order, and clear of a panel name too', () => {
    const name: Box = { x0: 0.5, y0: 0.2, x1: 1.2, y1: 0.35 };
    const places = placePlanLabels([y, x], text, () => '', size, [name]);
    const a = places.get('30')!.box, b = places.get('31')!.box;
    expect(overlap(a, b)).toBe(false);
    expect(overlap(a, name) || overlap(b, name)).toBe(false);
  });
});
