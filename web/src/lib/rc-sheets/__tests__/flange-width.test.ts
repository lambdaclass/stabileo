import { describe, it, expect } from 'vitest';
import type { BeamDemand } from '../beam-row';
import { codeFlange, IS456_FLANGE, NBR6118_FLANGE, TCVN5574_FLANGE, TS500_FLANGE, type FlangeRule } from '../flange-width';

const column = { kind: 'column' as const, half: 0.2 }, support = { kind: 'support' as const, half: 0.15 };
const side = (clear: number) => ({ hf: 0.12, clear });
const beam = (o: Partial<BeamDemand> = {}): BeamDemand => ({ length: 6, b: 0.3, h: 0.5, ends: { start: support, end: support }, flange: { kind: 'T', bf: 3, hf: 0.12, sides: [side(6), side(6)] }, ...o }) as unknown as BeamDemand;
const line = (index: number, spans: number) => ({ line: { group: 1, index, spans, startNode: 1, endNode: 2, lineName: 'K' } });
const bf = (rule: FlangeRule, o?: Partial<BeamDemand>) => codeFlange(rule, beam(o)).flange!.bf;

describe('the flange a T beam counts on', () => {
  it('TS 500 6.3.6: bw + 2·min(ℓp/10; 6·t; half the clear distance), ℓp = 1, 0.8 or 0.6 of the span', () => {
    expect(bf(TS500_FLANGE)).toBeCloseTo(0.3 + 2 * 0.6, 9);
    expect(bf(TS500_FLANGE, line(0, 2))).toBeCloseTo(0.3 + 2 * 0.48, 9);
    expect(bf(TS500_FLANGE, line(1, 3))).toBeCloseTo(0.3 + 2 * 0.36, 9);
    expect(bf(TS500_FLANGE, { length: 9 })).toBeCloseTo(0.3 + 2 * 0.72, 9);
  });

  it('NBR 6118 14.6.2.2: bw + 2·min(a/10; half the clear distance), a = 1, 0.75 or 0.6 of the span', () => {
    expect(bf(NBR6118_FLANGE, { length: 9 })).toBeCloseTo(0.3 + 2 * 0.9, 9);
    expect(bf(NBR6118_FLANGE, line(0, 2))).toBeCloseTo(0.3 + 2 * 0.45, 9);
    expect(bf(NBR6118_FLANGE, line(1, 3))).toBeCloseTo(0.3 + 2 * 0.36, 9);
  });

  it('IS 456 23.1.2: lo/6 + bw + 6·Df, lo = 0.7 of the span where it is continuous or framed', () => {
    expect(bf(IS456_FLANGE)).toBeCloseTo(6 / 6 + 0.3 + 6 * 0.12, 9);
    expect(bf(IS456_FLANGE, line(0, 2))).toBeCloseTo(4.2 / 6 + 0.3 + 6 * 0.12, 9);
    expect(bf(IS456_FLANGE, { ends: { start: column, end: column } })).toBeCloseTo(4.2 / 6 + 0.3 + 6 * 0.12, 9);
  });

  it('TCVN 5574: a sixth of the span each side, and six times a slab under a tenth of the depth', () => {
    expect(bf(TCVN5574_FLANGE)).toBeCloseTo(0.3 + 2 * 1, 9);
    expect(bf(TCVN5574_FLANGE, line(1, 3))).toBeCloseTo(0.3 + 2 * 1, 9);
    expect(bf(TCVN5574_FLANGE, { h: 1.2 })).toBeCloseTo(0.3 + 2 * 1, 9);
    expect(bf(TCVN5574_FLANGE, { h: 1.3 })).toBeCloseTo(0.3 + 2 * 0.72, 9);
  });

  it('stops halfway to the next web, on one side alone for an L, and never widens the flange it is given', () => {
    const close = { flange: { kind: 'T', bf: 3, hf: 0.12, sides: [side(0.5), side(6)] } } as Partial<BeamDemand>;
    for (const rule of [TS500_FLANGE, NBR6118_FLANGE, IS456_FLANGE, TCVN5574_FLANGE]) {
      expect(bf(rule, close)).toBeCloseTo((bf(rule) + 0.3) / 2 + 0.25, 9);
      expect(bf(rule, { flange: { kind: 'L', bf: 3, hf: 0.12, sides: [side(6)] } } as Partial<BeamDemand>)).toBeCloseTo((bf(rule) + 0.3) / 2, 9);
      const narrow = beam({ flange: { kind: 'T', bf: 0.8, hf: 0.12 } } as Partial<BeamDemand>);
      expect(codeFlange(rule, narrow)).toBe(narrow);
    }
    const bare = beam({ flange: undefined });
    expect(codeFlange(TS500_FLANGE, bare)).toBe(bare);
  });
});
