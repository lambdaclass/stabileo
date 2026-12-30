import { describe, expect, it } from 'vitest';
import { creepAt, creepShrinkage } from '../../../bridge/ec2';
import { MECHANICS as mech } from '../../codes/members/mechanics';
import { ec2Deflection, sectionStiffness, type DeflectionInput, type DeflectionSection, type SpanEnds } from '../../deflection';
import { makeFmt } from '../../format';
import { creepOf, shrinkageDeflection } from '../shrinkage-deflection';

/** The reference values of structuralcodes (fib, Apache-2.0), tests/test_ec2_2004/test_ec2_2004_shrinkage_and_creep.py: h0, fcm, RH and εcs 18 263 days old, dried from day 28. */
const REFERENCE = [
  [600, 43, 50, 0.0003704813729755042], [500, 43, 50, 0.00037280025633482355], [136.8, 38, 55, 0.0004825589169449677],
  [100, 38, 55, 0.000508432488714812], [90, 38, 55, 0.0005085792190408255], [136.8, 28, 55, 0.0005127088169780931],
] as const;
const section = (o: Partial<DeflectionSection> = {}): DeflectionSection => ({ b: 0.3, h: 0.6, d: 0.55, dPrime: 0.05, As: 12e-4, AsPrime: 0, AsReq: 12e-4, ...o });
const input = (o: Partial<DeflectionInput> = {}): DeflectionInput => ({
  member: 'beam', section: section(), L: 6, ends: 'simple', fc: 30, fy: 500, settings: { always: true, supports: 'fragile' },
  service: { dead: { k: 400, m: 90 }, live: { k: 200, m: 45 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: '' } }, ...o,
});
const deltaOf = (s: DeflectionSection, zeta: number, o: Partial<DeflectionInput> = {}) =>
  shrinkageDeflection(input(o), s, sectionStiffness(s, 20, o.ends === 'cantilever' ? -90 : 90, 2900, mech), 20, zeta).delta;

describe('the shrinkage strain', () => {
  it.each(REFERENCE)('h0 = %d mm, fcm = %d MPa, RH = %d %%', (h0, fcm, rh, expected) => {
    const age = 18263, dry = (age - 28) / (age - 28 + 0.04 * Math.sqrt(h0 ** 3)), autogenous = 2.5e-6 * (fcm - 18);
    const final = creepShrinkage(fcm - 8, rh, h0, 28).eps;
    expect((final - autogenous) * dry + autogenous * (1 - Math.exp(-0.2 * Math.sqrt(age)))).toBeCloseTo(expected, 6);
  });
});

describe('the creep coefficient', () => {
  it.each([[136.5, 38, 3.083], [136.5, 28, 3.748]])('h0 = %d mm, fcm = %d MPa, RH = 55 %%, loaded at 7 days, is that of the same reference 18 263 days old', (h0, fcm, expected) => {
    expect(Math.abs(creepAt(fcm - 8, 55, h0, 7, 18263) - expected)).toBeLessThan(1e-3);
  });

  it('is the design data’s where they state one, and the member’s own otherwise: a slab dries through two faces', () => {
    const s = { b: 1, h: 0.12 };
    expect(creepOf({ creep: 1.7 }, 25, 'slab', s)).toBe(1.7);
    expect(creepOf(undefined, 25, 'slab', s)).toBeCloseTo(creepShrinkage(25, 50, 120, 28).phi, 9);
    expect(creepOf({}, 25, 'beam', { b: 0.3, h: 0.6 })).toBeCloseTo(creepShrinkage(25, 50, 200, 28).phi, 9);
    expect(creepOf({}, 25, 'slab', s)).toBeGreaterThan(creepOf({}, 40, 'slab', s));
  });
});

describe('the shrinkage deflection of (7.21)', () => {
  it('is nought with the same steel on both faces and grows as they differ', () => {
    const at = (AsPrime: number) => deltaOf(section({ AsPrime }), 0);
    expect(at(12e-4)).toBeCloseTo(0, 12);
    expect(at(0)).toBeGreaterThan(at(4e-4));
    expect(at(4e-4)).toBeGreaterThan(at(8e-4));
    expect(at(24e-4)).toBe(0);
  });

  it('runs from the whole section to the cracked one with ζ, and with the span squared', () => {
    const whole = deltaOf(section(), 0), cracked = deltaOf(section(), 1);
    expect(cracked).toBeGreaterThan(whole);
    expect(deltaOf(section(), 0.4)).toBeCloseTo(0.6 * whole + 0.4 * cracked, 12);
    expect(deltaOf(section(), 0.4, { L: 12 })).toBeCloseTo(4 * deltaOf(section(), 0.4), 12);
  });

  it('reads the ends of the span, and the top steel at the root of a cantilever', () => {
    const of = (ends: SpanEnds) => deltaOf(section(), 1, { ends });
    expect(of('both') / of('simple')).toBeCloseTo(0.063 / 0.125, 9);
    expect(of('oneEnd') / of('simple')).toBeCloseTo(0.086 / 0.125, 9);
    const root = section({ d: 0.55, dPrime: 0.05, As: 0, AsPrime: 12e-4 });
    expect(deltaOf(root, 1, { ends: 'cantilever' }) / of('simple')).toBeCloseTo(4, 9);
  });

  it('adds both ways of a flat panel measured from its corners', () => {
    const twoWay = { lnLong: 6, lnShort: 3, alphaFm: null, exterior: false, edgeBeams: false, bareEdges: 0, flat: true, continuousShare: 1 };
    const from = (reference: 'edges' | 'corners') => deltaOf(section({ b: 1, h: 0.2, d: 0.17, dPrime: 0.03 }), 1, { member: 'slab', twoWay, service: { ...input().service!, strip: { face: 'bottomX', reference } } });
    expect(from('corners') / from('edges')).toBeCloseTo(1.25, 9);
  });

  it('adds to a sag and to a rise alike, in the total and after construction', () => {
    const fmt = makeFmt('.'), ratio = (sign: 1 | -1) => ec2Deflection(mech).check(input({
      section: section({ AsPrime: 12e-4, As: sign > 0 ? 20e-4 : 12e-4, ...(sign < 0 ? { AsPrime: 20e-4 } : {}) }),
      service: { dead: { k: sign * 400, m: sign * 90 }, live: { k: sign * 200, m: sign * 45 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: '' } },
    }), fmt).line.ratio!;
    expect(ratio(1)).toBeGreaterThan(0);
    expect(ratio(-1)).toBeCloseTo(ratio(1), 9);
  });
});
