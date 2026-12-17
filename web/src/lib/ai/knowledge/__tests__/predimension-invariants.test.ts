import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { frameSpacing, rcBeam, rcColumn, rcSlab, roofProfiles, trussDepth } from '../predimension';
import { PROFILE_FAMILIES } from '../../../data/steel-profiles';

/**
 * What predimensioning must keep whatever the numbers: a longer span, a heavier load or more storeys
 * never give a smaller member, every size stays at or above its minimum and on its step, and a
 * continuous member is never deeper than a simple one. Fixed seeds; FC_SEED and FC_RUNS search longer.
 */

const opts = { numRuns: Number(process.env.FC_RUNS ?? 200), seed: Number(process.env.FC_SEED ?? 20261216) };
const span = fc.double({ min: 2, max: 80, noNaN: true });
const onStep = (v: number, step: number) => Math.abs(v / step - Math.round(v / step)) < 1e-6;
/** A profile's weight per metre, read as its area. */
const weight = (family: string, name: string | undefined) =>
  (PROFILE_FAMILIES[family as keyof typeof PROFILE_FAMILIES] ?? []).find((p) => p.name === name)?.a ?? -1;

describe('predimensioning keeps its order and its minimums', () => {
  it('a truss is never shallower over a longer span, never under half a metre, with an even number of panels', () => {
    fc.assert(fc.property(span, span, (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const d0 = trussDepth(lo).value, d1 = trussDepth(hi).value;
      expect(d1.depthM).toBeGreaterThanOrEqual(d0.depthM);
      for (const d of [d0, d1]) {
        expect(d.depthM).toBeGreaterThanOrEqual(0.5);
        expect(onStep(d.depthM, 0.05)).toBe(true);
        expect(d.panels % 2).toBe(0);
        expect(d.panels).toBeGreaterThanOrEqual(4);
      }
    }), opts);
  });

  it('a truss kept under a transport limit is never deeper than the limit', () => {
    fc.assert(fc.property(span, fc.double({ min: 0.5, max: 4, noNaN: true }), (s, cap) => {
      expect(trussDepth(s, cap).value.depthM).toBeLessThanOrEqual(Math.max(cap, 0.5) + 1e-9);
    }), opts);
  });

  it('frames are spaced 5 to 8 m, never closer over a longer span', () => {
    fc.assert(fc.property(span, span, (a, b) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const s0 = frameSpacing(lo).value, s1 = frameSpacing(hi).value;
      expect(s0).toBeGreaterThanOrEqual(5);
      expect(s1).toBeLessThanOrEqual(8);
      expect(s1).toBeGreaterThanOrEqual(s0);
    }), opts);
  });

  it('a concrete beam is never smaller over a longer span, and continuous is never deeper than simple', () => {
    fc.assert(fc.property(fc.double({ min: 1, max: 20, noNaN: true }), fc.double({ min: 1, max: 20, noNaN: true }), fc.boolean(), (a, b, continuous) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const b0 = rcBeam({ spanM: lo, continuous }).value, b1 = rcBeam({ spanM: hi, continuous }).value;
      expect(b1.h).toBeGreaterThanOrEqual(b0.h);
      expect(b1.b).toBeGreaterThanOrEqual(b0.b);
      for (const x of [b0, b1]) {
        expect(x.h).toBeGreaterThanOrEqual(0.3);
        expect(x.b).toBeGreaterThanOrEqual(0.2);
        expect(x.b).toBeLessThanOrEqual(x.h);
        expect(onStep(x.h, 0.05) && onStep(x.b, 0.05)).toBe(true);
      }
      expect(rcBeam({ spanM: hi, continuous: true }).value.h).toBeLessThanOrEqual(rcBeam({ spanM: hi, continuous: false }).value.h);
    }), opts);
  });

  it('a slab of the same proportion is never thinner over a longer short span, never under the 8 cm of the cátedra', () => {
    fc.assert(fc.property(fc.double({ min: 1, max: 12, noNaN: true }), fc.double({ min: 1, max: 12, noNaN: true }), fc.double({ min: 1, max: 4, noNaN: true }), fc.boolean(), (a, b, aspect, continuous) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const t0 = rcSlab(lo, lo * aspect, continuous).value, t1 = rcSlab(hi, hi * aspect, continuous).value;
      expect(t1).toBeGreaterThanOrEqual(t0);
      expect(t0).toBeGreaterThanOrEqual(0.08);
      expect(onStep(t1, 0.01)).toBe(true);
    }), opts);
  });

  it('a column is never smaller with more area, more storeys or at a corner, and never under 20 cm', () => {
    fc.assert(fc.property(fc.double({ min: 1, max: 80, noNaN: true }), fc.double({ min: 1, max: 80, noNaN: true }), fc.integer({ min: 1, max: 30 }), fc.integer({ min: 1, max: 30 }), (a, b, n, m) => {
      const [lo, hi] = a <= b ? [a, b] : [b, a];
      const [few, many] = n <= m ? [n, m] : [m, n];
      expect(rcColumn(hi, few).value).toBeGreaterThanOrEqual(rcColumn(lo, few).value);
      expect(rcColumn(lo, many).value).toBeGreaterThanOrEqual(rcColumn(lo, few).value);
      expect(rcColumn(lo, few, { corner: true }).value).toBeGreaterThanOrEqual(rcColumn(lo, few).value);
      expect(rcColumn(lo, few).value).toBeGreaterThanOrEqual(0.2);
      expect(rcColumn(lo, few, { clearHeightM: 3, seismic: true }).value).toBeGreaterThanOrEqual(0.3);
    }), opts);
  });

  it('a heavier roof never gets a lighter chord, rafter or purlin', () => {
    const roof = fc.record({ spanM: fc.integer({ min: 8, max: 40 }), bayM: fc.integer({ min: 4, max: 9 }), heightM: fc.constant(6), deadKnM2: fc.double({ min: 0.2, max: 2, noNaN: true }), liveKnM2: fc.double({ min: 0.3, max: 1.5, noNaN: true }) });
    fc.assert(fc.property(roof, fc.double({ min: 1, max: 3, noNaN: true }), fc.constantFrom<'flat' | 'pitched' | 'rolled'>('flat', 'pitched', 'rolled'), (c, k, truss) => {
      const light = roofProfiles(c, { truss }).value, heavy = roofProfiles({ ...c, deadKnM2: c.deadKnM2 * k, liveKnM2: c.liveKnM2 * k }, { truss }).value;
      if (truss === 'rolled') expect(weight('IPE', heavy.rafter)).toBeGreaterThanOrEqual(weight('IPE', light.rafter));
      else expect(weight('CFSHS', heavy.chord)).toBeGreaterThanOrEqual(weight('CFSHS', light.chord));
      expect(weight('UPN', heavy.purlin)).toBeGreaterThanOrEqual(weight('UPN', light.purlin));
    }), opts);
  });
});
