import { describe, it, expect } from 'vitest';
import { pressureField } from '../../engine/foundation/pressure-field';
import { cageLegs } from '../footing-cage';
import { outToAnEdge } from './punching-by-hand';
import { punchingReading, type PunchingCase, type PunchingSite } from '../footing-punching';

const site = (B: number): PunchingSite => ({ plan: { B, L: B, xc: 0, yc: 0, b: 0.4, h: 0.4 }, d: 0.5, stub: 0, fc: 30, fy: 420, h: 0.6, cover: 0.05, reach: 2 });
const centred = (N: number, B: number): PunchingCase[] => [{ f: pressureField(B, B, N, 0, 0), a: { combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, combo: 'U' }];
const cage = { dia: 12, spacing: 0.25, first: 0.125, lines: 3, legs: 12 };

describe('§22.6.4.2: the section past the stirrups is read past the outermost line that has legs', () => {
  it('a third line beyond the footing\'s cover moves no section outward', () => {
    const s = site(1.8), N = 1500, q = N / (1.8 * 1.8);
    expect(cageLegs(s.plan, s.d, s.cover, cage).map((l) => l.length > 0)).toEqual([true, true, false]);
    const outer = punchingReading(centred(N, 1.8), s, { cage })!.sections.find((x) => x.at === 'outer');
    const xo = 0.4 + 2 * (0.375 + 0.25);
    const hand = outToAnEdge(N, q, xo, xo / 2 + 0.9, 0.5);
    expect(outer?.bo).toBeCloseTo(hand.bo, 9);
    expect(outer?.vu).toBeCloseTo(hand.vu, 9);
    expect(hand.vu).toBeGreaterThan((N - q * xo * xo) / (4 * xo * 0.5) / 1000);
  });

  it('with every line inside the footing, the section stands d/2 past the last requested line', () => {
    const s = site(3), N = 1500, q = N / 9;
    expect(cageLegs(s.plan, s.d, s.cover, cage).every((l) => l.length > 0)).toBe(true);
    const outer = punchingReading(centred(N, 3), s, { cage })!.sections.find((x) => x.at === 'outer')!;
    const xo = 0.4 + 2 * (0.625 + 0.25);
    const hand = outToAnEdge(N, q, xo, xo / 2 + 1.5, 0.5);
    expect(outer.bo).toBeCloseTo(hand.bo, 9);
    expect(outer.vu).toBeCloseTo(hand.vu, 9);
    expect(hand.vu).toBeGreaterThan((N - q * xo * xo) / (4 * xo * 0.5) / 1000);
  });
});

describe('§22.6.4.1: a drop is credited at the column only where it reaches the section', () => {
  const s = site(3), cases = centred(3000, 3);
  const column = (w: number) => punchingReading(cases, s, { drop: { hd: 0.3, w } })!.sections.find((x) => x.at === 'column')!;

  it('a drop narrower than half its depth gives the column section the base\'s depth', () => {
    expect(column(0.2).d).toBeCloseTo(0.5, 9);
    expect(column(0.4 - 1e-4).d).toBeCloseTo(0.5, 9);
  });

  it('a drop as wide as half its depth, or wider, gives it d + hd', () => {
    expect(column(0.4).d).toBeCloseTo(0.8, 9);
    expect(column(0.6).d).toBeCloseTo(0.8, 9);
  });
});
