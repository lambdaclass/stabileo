import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { joinCuts } from '../network/passes';

const cut = (id: string, bar: number, x0: number, x1: number, z0 = -0.1, z1 = 0.1) => ({ id, checked: true, bar, length: 6, depth: 0.5, x0, x1, z0, z1 });

describe('the openings runs ask of one beam', () => {
  it('two nearer than half its depth are one round both, and further apart they are two', () => {
    expect(joinCuts([cut('a', 1, 1, 1.2, -0.1, 0), cut('b', 1, 1.44, 1.6, -0.05, 0.12)])).toEqual([expect.objectContaining({ ids: ['a', 'b'], x0: 1, x1: 1.6, z0: -0.1, z1: 0.12 })]);
    expect(joinCuts([cut('a', 1, 1, 1.2), cut('b', 1, 1.46, 1.6)])).toHaveLength(2);
    expect(joinCuts([cut('a', 1, 1, 1.2), cut('b', 2, 1.1, 1.3)])).toHaveLength(2);
  });
  it('whatever their order, each is within one and no two that remain are near', () => {
    const one = fc.record({ bar: fc.integer({ min: 1, max: 3 }), x: fc.double({ min: 0, max: 6, noNaN: true }), w: fc.double({ min: 0.05, max: 1, noNaN: true }), z: fc.double({ min: -0.2, max: 0.2, noNaN: true }), h: fc.double({ min: 0.02, max: 0.3, noNaN: true }) });
    fc.assert(fc.property(fc.array(one, { maxLength: 9 }), (list) => {
      const cuts = list.map((c, i) => cut(`${i}`, c.bar, c.x - c.w / 2, c.x + c.w / 2, c.z - c.h / 2, c.z + c.h / 2)), out = joinCuts(cuts);
      expect(out.flatMap((o) => o.ids).sort()).toEqual(cuts.map((c) => c.id).sort());
      for (const o of out) for (const id of o.ids) { const c = cuts.find((k) => k.id === id)!; expect(c.bar === o.bar && c.x0 >= o.x0 && c.x1 <= o.x1 && c.z0 >= o.z0 && c.z1 <= o.z1).toBe(true); }
      for (const p of out) for (const q of out) if (p !== q && p.bar === q.bar) expect(Math.max(p.x0, q.x0) - Math.min(p.x1, q.x1)).toBeGreaterThanOrEqual(0.25);
      expect(joinCuts([...cuts].reverse()).map((o) => [o.bar, o.x0, o.x1, o.z0, o.z1])).toEqual(out.map((o) => [o.bar, o.x0, o.x1, o.z0, o.z1]));
    }));
  });
});
