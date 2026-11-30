import { describe, it, expect } from 'vitest';
import { strapDemand } from '../footing-strap';
import type { BeamDemand } from '../types';

const L = 4;
const base = (env: Array<{ x: number; pos: number; neg: number; v: number }>) => ({ key: 'b', name: 'b', combos: [], env }) as unknown as BeamDemand;
const demand = (b: BeamDemand) => strapDemand({ key: 's', name: 's', L, b: 0.3, h: 0.5, halves: [0, 0], base: b, loads: [] });

describe('a strap over a modelled beam keeps the beam\'s own envelope', () => {
  it.skip('known wrong result: #2670 keeps a peak the beam has between the strap\'s own stations', () => {
    const xp = 0.51 * L;
    const r = demand(base([{ x: 0, pos: 0, neg: 0, v: 0 }, { x: xp, pos: 30, neg: 80, v: 50 }, { x: L, pos: 0, neg: 0, v: 0 }]));
    expect(Math.max(...r.env.map((e) => e.neg))).toBe(80);
    expect(Math.max(...r.env.map((e) => e.pos))).toBe(30);
    expect(Math.max(...r.env.map((e) => e.v))).toBe(50);
  });

  it.skip('known wrong result: #2670 holds the beam\'s last value past its last station, not its first', () => {
    const r = demand(base([{ x: 0, pos: 0, neg: 0, v: 0 }, { x: L / 2, pos: 10, neg: 60, v: 40 }]));
    const last = r.env.at(-1)!;
    expect(last.x).toBe(L);
    expect([last.pos, last.neg, last.v]).toEqual([10, 60, 40]);
  });

  it('reads the beam\'s values at its own stations and its first value before its first station', () => {
    const r = demand(base([{ x: 1, pos: 5, neg: 20, v: 7 }, { x: 3, pos: 5, neg: 20, v: 7 }]));
    for (const e of r.env) expect([e.pos, e.neg, e.v]).toEqual([5, 20, 7]);
  });
});
