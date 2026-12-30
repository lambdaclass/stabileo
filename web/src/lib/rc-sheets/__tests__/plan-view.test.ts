import { describe, expect, it } from 'vitest';
import { fitView, panBy, toPlan, toScreen, wheelFactor, zoomAt } from '../plan-view';

describe('a plan on screen', () => {
  const box = { x0: -2, y0: 3, x1: 18, y1: 13 };

  it('fits the whole plan centred, its y upwards', () => {
    const v = fitView(box, 800, 600, 40);
    expect(v.k).toBeCloseTo(36, 9);
    const [ax, ay] = toScreen(v, box.x0, box.y0), [bx, by] = toScreen(v, box.x1, box.y1);
    expect([ax, bx]).toEqual([40, 760]);
    expect(ay).toBeGreaterThan(by);
    expect((ay + by) / 2).toBeCloseTo(300, 9);
  });

  it('holds the point under the pointer while it zooms, and stops at its limits', () => {
    let v = fitView(box, 800, 600);
    const held = toPlan(v, 210, 155);
    for (const f of [1.3, 1.7, 0.4, 5]) {
      v = zoomAt(v, 210, 155, f, [1, 2000]);
      const now = toPlan(v, 210, 155);
      expect(now[0]).toBeCloseTo(held[0], 9);
      expect(now[1]).toBeCloseTo(held[1], 9);
    }
    expect(zoomAt(v, 0, 0, 1e9, [1, 2000]).k).toBe(2000);
    expect(zoomAt(v, 0, 0, 1e-9, [1, 2000]).k).toBe(1);
  });

  it('reads the screen back into the plan after it is moved', () => {
    const v = panBy(fitView(box, 500, 300), -37, 12);
    const [px, py] = toScreen(v, 4.25, 7.5);
    const back = toPlan(v, px, py);
    expect(back[0]).toBeCloseTo(4.25, 9);
    expect(back[1]).toBeCloseTo(7.5, 9);
  });

  it('zooms in and back out by the same wheel turn, within a doubling', () => {
    expect(wheelFactor(-100) * wheelFactor(100)).toBeCloseTo(1, 12);
    expect(wheelFactor(-3, 1)).toBeGreaterThan(1);
    expect(wheelFactor(-5000)).toBe(2);
    expect(wheelFactor(5000)).toBe(0.5);
  });
});
