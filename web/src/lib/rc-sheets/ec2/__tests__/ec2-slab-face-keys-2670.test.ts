import { describe, it, expect } from 'vitest';
import { sustainedFaceMoment } from '../beam-checks';
import type { Serviceable, ServiceSpan } from '../../deflection';
import { slabFaces } from '../../../store/rc-sheets-service';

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

describe('#2670 the slab service faces refuse a group whose element field is missing, never read it as zero', () => {
  const field = { q1: [10, 0, 0] as const, q2: [4, 0, 0] as const };
  const result = {} as never;
  const sets = (groups: Array<'dead' | 'live' | 'roof'>) => ({ results: Object.fromEntries(groups.map((g) => [g, result])), names: { dead: 'D', live: 'L', roof: '' } }) as never;
  const demand = (moments?: Record<string, readonly [number, number, number]>) => ({ moments }) as never;

  it('keeps the fields where every group with a result lists the same elements', () => {
    expect(slabFaces({ dead: demand(field), live: demand(field) }, sets(['dead', 'live']))).toEqual({ faces: { dead: field, live: field, roof: {} } });
  });

  it('reads an empty live field only where the model has no live group', () => {
    expect(slabFaces({ dead: demand(field) }, sets(['dead']))).toEqual({ faces: { dead: field, live: {}, roof: {} } });
  });

  it('marks the fields invalid, with no faces, where a live group with a result has no field, an empty one or a different one', () => {
    expect(slabFaces({ dead: demand(field), live: demand(undefined) }, sets(['dead', 'live']))).toEqual({ invalidFields: true });
    expect(slabFaces({ dead: demand(field), live: demand({}) }, sets(['dead', 'live']))).toEqual({ invalidFields: true });
    expect(slabFaces({ dead: demand(field), live: demand({ q1: field.q1, q3: field.q2 }) }, sets(['dead', 'live']))).toEqual({ invalidFields: true });
    expect(slabFaces({ dead: demand(field), live: demand(field), roof: demand({ q1: field.q1 }) }, sets(['dead', 'live', 'roof']))).toEqual({ invalidFields: true });
  });

  it('marks the fields invalid where the dead field is missing and another group has one; carries nothing where no group has a field', () => {
    expect(slabFaces({ dead: demand(undefined), live: demand(field) }, sets(['dead', 'live']))).toEqual({ invalidFields: true });
    expect(slabFaces({ dead: demand({}), live: demand(field) }, sets(['dead', 'live']))).toEqual({ invalidFields: true });
    expect(slabFaces({ dead: demand({}), live: demand({}) }, sets(['dead', 'live']))).toEqual({});
    expect(slabFaces({ dead: demand(undefined), live: demand(undefined) }, sets(['dead', 'live']))).toEqual({});
  });

  it('a span with no faces that is not a cantilever gets no sustained face moment, and the row reads none from the strip', () => {
    const span = { dead: zero, live: zero, roof: zero, names: { dead: 'D', live: 'L', roof: '' }, strip: { face: 'bottomX', reference: 'edges' } } as ServiceSpan;
    expect(sustainedFaceMoment({ service: span }, { sustained: 0.3 }, 'bottomX')).toBeNull();
  });
});
