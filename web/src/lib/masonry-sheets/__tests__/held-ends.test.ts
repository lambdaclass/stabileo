import { describe, expect, it } from 'vitest';
import { designE070 } from '../design';
import { defaultMasonrySheet } from '../types';
import { heldAtEnds, type BaseForces, type MasonryWall } from '../walls';

const wall = (key: string, plan: MasonryWall['plan'], over: Partial<MasonryWall> = {}): MasonryWall => {
  const axis = Math.hypot(plan.x2 - plan.x1, plan.y2 - plan.y1);
  return { key, groupId: 1, name: key, z: 0, h: 2.4, t: 0.14, axis, L: axis, plan, direction: 'x', storey: 1, columns: [], openings: 0, ...over };
};
const own = wall('own', { x1: 0, y1: 0, x2: 4, y2: 0 });
const left = wall('left', { x1: 0, y1: -1, x2: 0, y2: 3 }), right = wall('right', { x1: 4, y1: 0, x2: 4, y2: 3 });
const held = (...others: MasonryWall[]) => heldAtEnds(own, [own, ...others]);

describe('a wall held at its ends', () => {
  it('needs something at both: a wall across it, met anywhere along it, or a tie column', () => {
    expect(held()).toBe(false);
    expect(held(left)).toBe(false);
    expect(held(left, right)).toBe(true);
    const tie = (s: number) => ({ elementId: 1, s, b: 0.14, h: 0.2, low: 'i' as const });
    expect(heldAtEnds({ ...own, columns: [tie(4)] }, [own, left])).toBe(true);
    expect(heldAtEnds({ ...own, columns: [tie(2)] }, [own, left])).toBe(false);
  });

  it('is not held by a wall that goes on in its line, stops short of it, is lower or stands in another storey', () => {
    expect(held(left, wall('w', { x1: 4, y1: 0, x2: 7, y2: 0 }))).toBe(false);
    expect(held(left, wall('w', { x1: 4, y1: 0.5, x2: 4, y2: 3 }))).toBe(false);
    expect(held(left, { ...right, h: 1.2 })).toBe(false);
    expect(held(left, { ...right, storey: 2, z: 2.4 })).toBe(false);
  });

  it('reads the same whichever way the walls are drawn', () => {
    const back = (w: MasonryWall): MasonryWall => ({ ...w, plan: { x1: w.plan.x2, y1: w.plan.y2, x2: w.plan.x1, y2: w.plan.y1 } });
    expect(heldAtEnds(back(own), [back(left), back(right)])).toBe(true);
    expect(heldAtEnds(back(own), [back(left)])).toBe(false);
  });

  it('spares E.070 the loads across it only when it is: a reinforced wall alone is checked from floor to floor', () => {
    const f = (n: number): BaseForces => ({ n, v: 40, m: 60, across: 0, columns: [] });
    const loads = { dead: f(120), live: f(30), quakes: [f(0)], combos: [{ name: '1', ...f(120) }] };
    const settings = { ...defaultMasonrySheet(), code: 'e070' as const, kind: 'reinforced' as const, peUnit: 'blockP74' as const };
    const design = (w: MasonryWall) => designE070(w, loads, settings, 1, undefined);
    const across = (w: MasonryWall) => design(w).rows.filter((r) => /\.out[A-Z]/.test(r.titleKey ?? ''));
    expect(design({ ...own, held: true }).e070!.outExempt).toBe(true);
    expect(across({ ...own, held: true })).toEqual([]);
    expect(design(own).e070!.outExempt).toBeUndefined();
    const combined = across(own).find((r) => /outCombined$/.test(r.titleKey!))!;
    const w = 0.8 * 0.35 * settings.u * settings.c1 * 18 * 0.16;
    expect(combined.inputs.find((i) => i.symbol === 'w')!.value).toBeCloseTo(w, 2);
    expect(combined.inputs.find((i) => i.symbol === 'fm')!.value).toBeCloseTo((6 * 0.125 * w * 2.4 ** 2) / 0.14 ** 2 / 1000, 2);
  });
});
