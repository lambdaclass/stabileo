import { describe, it, expect } from 'vitest';
import { aided, tracked, typedPoint } from '../drafting-input';

const o = { x: 1, y: 2 };

describe('a point typed on the plan', () => {
  it('reads a length towards the pointer, a relative point, a polar point and an absolute one', () => {
    expect(typedPoint('5', o, { x: 1, y: 12 })).toEqual({ x: 1, y: 7 });
    expect(typedPoint('@3;-1,5', o, null)).toEqual({ x: 4, y: 0.5 });
    const p = typedPoint('2<90', o, null)!;
    expect(p.x).toBeCloseTo(1, 9);
    expect(p.y).toBeCloseTo(4, 9);
    expect(typedPoint('12;4', null, null)).toEqual({ x: 12, y: 4 });
  });

  it('refuses what is not a point, or a length with nothing to measure from', () => {
    expect(typedPoint('abc', o, o)).toBeNull();
    expect(typedPoint('5', null, o)).toBeNull();
    expect(typedPoint('-2', o, { x: 2, y: 2 })).toBeNull();
    expect(typedPoint('3<', o, null)).toBeNull();
  });
});

describe('the drafting aids', () => {
  const off = { ortho: false, polar: false, polarStep: 15, direction: 'free' as const };
  it('square to the nearer axis, keep a direction, or turn to the nearest polar angle', () => {
    expect(aided({ x: 5, y: 2.5 }, o, { ...off, ortho: true })).toEqual({ x: 5, y: 2 });
    expect(aided({ x: 1.3, y: 6 }, o, { ...off, direction: 'x' })).toEqual({ x: 1.3, y: 2 });
    expect(aided({ x: 5, y: 9 }, o, { ...off, direction: 'y' })).toEqual({ x: 1, y: 9 });
    const p = aided({ x: 1 + Math.cos((47 * Math.PI) / 180) * 4, y: 2 + Math.sin((47 * Math.PI) / 180) * 4 }, o, { ...off, polar: true, polarStep: 45 });
    expect(Math.atan2(p.y - 2, p.x - 1) * 180 / Math.PI).toBeCloseTo(45, 9);
    expect(Math.hypot(p.x - 1, p.y - 2)).toBeCloseTo(4, 9);
    const q = { x: 1 + Math.cos((60 * Math.PI) / 180), y: 2 + Math.sin((60 * Math.PI) / 180) };
    expect(aided(q, o, { ...off, polar: true, polarStep: 45 }), 'too far from 45° and 90°: left alone').toEqual(q);
  });

  it('track the vertical and the horizontal through points picked up', () => {
    const r = tracked({ x: 3.04, y: 7.97 }, [{ x: 3, y: 0 }, { x: -2, y: 8 }], 0.1);
    expect(r.p).toEqual({ x: 3, y: 8 });
    expect(r.lines.map((l) => l.axis).sort()).toEqual(['x', 'y']);
    expect(tracked({ x: 5, y: 5 }, [{ x: 3, y: 0 }], 0.1).lines).toEqual([]);
  });
});
