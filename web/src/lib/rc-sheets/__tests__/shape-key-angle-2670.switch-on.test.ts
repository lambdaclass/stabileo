import { describe, it, expect } from 'vitest';
import { shapeKey, type BarShape } from '../shape';
import { scheduleOf } from '../schedule/schedule';

const turned = (deg: number, leg = 3): BarShape => {
  const r = (deg * Math.PI) / 180;
  return { pts: [[0, 0], [leg, 0], [leg + leg * Math.cos(r), leg * Math.sin(r)]], mandrel: 0.096, dia: 16 };
};
const tip = (s: BarShape) => s.pts[s.pts.length - 1]!;

describe('two bars bent through different angles', () => {
  it.skip.each([[44.6, 45.4], [45, 45.01]])('known wrong result: #2670 keep their own keys at %s° and %s°', (a, b) => {
    const [p, q] = [tip(turned(a)), tip(turned(b))];
    expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(0.0005);
    expect(shapeKey(turned(a))).not.toBe(shapeKey(turned(b)));
  });

  it.skip('known wrong result: #2670 get their own marks in the schedule', () => {
    const s = scheduleOf([{ key: 'line:V1', name: 'V1', family: 'beam', level: 'N1', pieces: [
      { kind: 'continuous', count: 2, shape: turned(44.6) }, { kind: 'continuous', count: 3, shape: turned(45.4) },
    ] }], { code: 'cirsoc201-2025' });
    expect(s.rows.map((r) => r.total).sort()).toEqual([2, 3]);
    expect(new Set(s.rows.map((r) => r.mark)).size).toBe(2);
  });

  it('share a key when they are the same bar placed elsewhere', () => {
    const a = turned(45);
    const moved: BarShape = { ...a, pts: a.pts.map(([x, y]) => [-(x + 7), y + 2] as [number, number]).reverse() };
    expect(shapeKey(moved)).toBe(shapeKey(a));
    const r = Math.PI / 7, c = Math.cos(r), s = Math.sin(r);
    const rotated: BarShape = { ...a, pts: a.pts.map(([x, y]) => [c * x - s * y, s * x + c * y] as [number, number]) };
    expect(shapeKey(rotated)).toBe(shapeKey(a));
  });
});
