import { describe, it, expect } from 'vitest';
import type { PressureField } from '../../engine/foundation/pressure-field';
import { footingPunching } from '../footing-mechanics';
import { punchingReading, type PunchingSite } from '../footing-punching';

const uniform = (q: number): PressureField => ({ at: () => q, qMax: q, contact: 1, plane: { a: 0, b: 0, c: q } } as unknown as PressureField);
const plan = { B: 6, L: 6, xc: 0, yc: 0, b: 0.4, h: 0.4 };
const act = (N: number) => ({ combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 });
const site: PunchingSite = { plan, d: 0.5, stub: 0, fc: 25, fy: 420, h: 0.6, cover: 0.05, reach: 2 };

describe('#2670 a lightly loaded mat column punched upward by the soil keeps its shear', () => {
  it.skip('known wrong result: #2670: column section: 200 kPa under 0,9 × 0,9 m is 162 kN against N = 40 kN, so 122 kN acts upward on bo·d = 3,6 × 0,5 m', () => {
    const r = footingPunching(uniform(200), plan, 0.5, act(40), 0, 25);
    expect(r.Vu).toBeCloseTo(122, 6);
    expect(r.vu).toBeCloseTo(122 / (3.6 * 0.5) / 1000, 9);
  });

  it.skip('known wrong result: #2670: drop section: 200 kPa under 1,9 × 1,9 m is 722 kN against N = 40 kN, 682 kN on 7,6 × 0,5 m', () => {
    const r = punchingReading([{ f: uniform(200), a: act(40), combo: 'U' }], site, { drop: { w: 0.5, hd: 0.3 } })!;
    const drop = r.sections.find((s) => s.at === 'drop')!;
    expect(drop.vu).toBeCloseTo(682 / (7.6 * 0.5) / 1000, 9);
    const col = r.sections.find((s) => s.at === 'column')!;
    expect(col.vu).toBeCloseTo(248 / (4.8 * 0.8) / 1000, 9);
  });

  it('a column loaded beyond the soil inside keeps its downward shear (negative case)', () => {
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.Vu).toBeCloseTo(238, 6);
  });
});
