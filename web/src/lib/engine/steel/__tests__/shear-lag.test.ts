import { describe, expect, it } from 'vitest';
import type { EndNetArea, TensionSectionInput } from '../tension-connection';
import { shearLagBySpec, weldedPlateLag } from '../shear-lag';

const end = (result: Partial<EndNetArea>) => ({ at: { elementId: 1, end: 'i' as const }, result: { Ag: 1e-3, An: 1e-3, Ae: 1e-3, U: 1, messages: [], ...result } as EndNetArea });
const plate = { h: 0.1, b: 0.01 } as TensionSectionInput;

describe('shear lag of a plate welded along both edges', () => {
  it('is 0.90 with 200 mm welds 100 mm apart on a 10 mm plate, worked by hand', () => {
    expect(weldedPlateLag(0.2, 0.1, 0.01)).toBeCloseTo((120 / 130) * 0.975, 12);
    expect(weldedPlateLag(0.2, 0.1, 0.01)).toBeCloseTo(0.9, 12);
  });

  it('is applied by AISC 360-22 and NBR 8800:2024, and CIRSOC 301 keeps its own', () => {
    const welded = end({ clause: 'D.3.5', L: 0.2 });
    for (const spec of ['aisc360-22', 'nbr8800-2024'] as const) expect(shearLagBySpec(plate, [welded], spec)!.Ae).toBeCloseTo(0.9e-3, 12);
    expect(shearLagBySpec(plate, [welded], undefined)).toBeNull();
  });

  it('takes the end with the least area', () => {
    const ends = [end({ clause: 'D.3.5', L: 0.2 }), end({ clause: 'D.3.5', L: 0.1 })];
    expect(shearLagBySpec(plate, ends, 'nbr8800-2024')!.Ae).toBeCloseTo(1e-3 * weldedPlateLag(0.1, 0.1, 0.01), 12);
  });
});
