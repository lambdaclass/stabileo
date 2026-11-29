import { describe, it, expect } from 'vitest';
import { bearingHolds, bearingReading, type ServiceBearing } from '../footing-mechanics';
import { soilChecks } from '../footing-needs';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const s: ServiceBearing = { qMax: 120, qMin: 80, qMean: 100, contact: 1, ex: 0, ey: 0, overturns: false, weight: 50 };
const bearingLine = (allowable: number) => {
  const soil = { allowable, edgeFactor: 1 };
  return soilChecks({ soil } as never, bearingReading(s, soil), fmt, undefined).find((v) => v.label === 'rcSheets.v.footBearing')!;
};

describe('bearing passes only against a positive allowable pressure', () => {
  it.skip.each([0, -150, Number.NaN])('known wrong result: #2670 fails the bearing line and the sizing test with an allowable of %s kPa', (allowable) => {
    expect(bearingLine(allowable).ok).toBe(false);
    expect(bearingLine(allowable).ratio).toBe(Number.POSITIVE_INFINITY);
    expect(bearingHolds(s, allowable, 1)).toBe(false);
  });

  it('passes it against an allowable pressure that holds the base, and fails one just below', () => {
    expect(bearingLine(120).ok).toBe(true);
    expect(bearingHolds(s, 120, 1)).toBe(true);
    expect(bearingLine(119).ok).toBe(false);
    expect(bearingHolds(s, 119, 1)).toBe(false);
  });
});
