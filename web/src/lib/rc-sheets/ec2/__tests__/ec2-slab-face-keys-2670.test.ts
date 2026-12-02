import { describe, it, expect } from 'vitest';
import { sustainedFaceMoment } from '../beam-checks';
import type { Serviceable, ServiceSpan } from '../../deflection';

const zero = { k: 0, m: 0 };
const own = (dead: Record<string, readonly [number, number, number]>, live: Record<string, readonly [number, number, number]>): Serviceable => ({
  service: { dead: zero, live: zero, roof: zero, names: { dead: 'D', live: 'L', roof: '' }, faces: { dead, live, roof: {} } } as ServiceSpan,
});

describe('#2670 the slab crack moment refuses element fields that do not list the same elements', () => {
  it('reads the sustained Wood–Armer moment where dead and live list the same elements', () => {
    const m = sustainedFaceMoment(own({ q1: [10, 0, 0], q2: [4, 0, 0] }, { q1: [10, 0, 0], q2: [4, 0, 0] }), { sustained: 0.3 }, 'bottomX');
    expect(m).toBeCloseTo(13, 12);
  });

  it('reads the dead field alone where there is no live group', () => {
    expect(sustainedFaceMoment(own({ q1: [10, 0, 0] }, {}), { sustained: 0.3 }, 'bottomX')).toBeCloseTo(10, 12);
  });

  it('refuses, rather than read a missing element as zero, where live lacks an element or lists one dead lacks', () => {
    expect(sustainedFaceMoment(own({ q1: [10, 0, 0], q2: [4, 0, 0] }, { q1: [10, 0, 0] }), { sustained: 0.3 }, 'bottomX')).toBeNull();
    expect(sustainedFaceMoment(own({ q1: [10, 0, 0] }, { q1: [10, 0, 0], q2: [40, 0, 0] }), { sustained: 0.3 }, 'bottomX')).toBeNull();
  });
});
