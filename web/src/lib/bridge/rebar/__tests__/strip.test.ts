import { describe, it, expect } from 'vitest';
import { LIVE_LOAD } from '../../codes';
import { stripMoments } from '../strip';

describe('the deck strip across the girders', () => {
  it('gives the textbook moments of a simple span and of a cantilever under the slab weight', () => {
    const c = { ...LIVE_LOAD.aashto, truck: [{ offset: 0, weight: 0 }] };
    const r = stripMoments({ supports: [-2, 2], left: 3, right: -3, roadLeft: 2.9, roadRight: -2.9, slab: 0.2, gamma: 25, wearing: 0, barrier: 0, barrierArm: 0.2, code: c });
    const w = 25 * 0.2;
    expect(r.overhang.service).toBeCloseTo(-(w * 1 * 1) / 2, 1);
    expect(r.positive.service).toBeCloseTo((w * 4 * 4) / 8 - (w * 1) / 2, 1);
    expect(r.widths.overhang).toBeCloseTo((1140 + 0.833 * (2.9 - 0.3 - 2) * 1000) / 1000, 9);
  });

  it('puts the wheel pair where it hurts most: two equal spans, negative over the middle girder', () => {
    const r = stripMoments({ supports: [-2.4, 0, 2.4], left: 3.4, right: -3.4, roadLeft: 2.95, roadRight: -2.95, slab: 0.2, gamma: 0, wearing: 0, barrier: 0, barrierArm: 0.2, code: LIVE_LOAD.aashto });
    expect(r.wheel).toBeCloseTo(72.5, 9);
    expect(r.negative.strength).toBeLessThan(0);
    expect(r.positive.strength).toBeGreaterThan(0);
    expect(r.widths.positive).toBeCloseTo((660 + 0.55 * 2400) / 1000, 9);
    expect(r.widths.negative).toBeCloseTo((1220 + 0.25 * 2400) / 1000, 9);
    const single = 1.2 * 72.5 * 1.33 * 1.75;
    expect(r.positive.strength).toBeLessThan((single * 2 * 2.4) / 4 / r.widths.positive);
  });
});
