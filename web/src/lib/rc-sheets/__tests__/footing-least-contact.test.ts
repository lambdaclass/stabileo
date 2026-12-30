import { describe, expect, it } from 'vitest';
import { bearingHolds, bearingReading, centred, MIN_CONTACT, serviceBearing } from '../footing-mechanics';
import { needsOf, soilChecks } from '../footing-needs';
import { makeFmt } from '../format';

const NBR = { share: 2 / 3, clause: 'NBR 6122 §7' };
const plan = centred({ B: 2, L: 2 });
/** No weight: the resultant stands at e = M/N, and one-axis contact is 3·(B/2 − e)/B. */
const at = (contact: number, leastContact?: typeof NBR) => {
  const N = 200, e = 1 - contact * 2 / 3;
  return serviceBearing(plan, { combo: 'D + L', N, Mx: 0, My: N * e, Vx: 0, Vy: 0 }, 0, 0, 0, { ...(leastContact ? { leastContact } : {}) });
};
const line = (s: ReturnType<typeof at>, leastContact?: typeof NBR) => {
  const soil = { name: 'S', allowable: 500, ...(leastContact ? { leastContact } : {}) };
  return soilChecks({ soil } as never, bearingReading(s, soil), makeFmt('.'), undefined).find((v) => v.label === 'rcSheets.v.footContact')!;
};

describe('the least contact of a base', () => {
  it('is half the base unless the foundation code sets its own', () => {
    expect(at(0.6).contact).toBeCloseTo(0.6, 3);
    expect(line(at(0.6))).toMatchObject({ ok: true, capacity: `≥ ${MIN_CONTACT * 100} %` });
    expect(line(at(0.6, NBR), NBR)).toMatchObject({ ok: false, clause: 'NBR 6122 §7', capacity: '≥ 67 %' });
    expect(line(at(0.7, NBR), NBR).ok).toBe(true);
  });

  it('holds back the sizing, and no pressure mends it', () => {
    expect(bearingHolds(at(0.6), 500, 1)).toBe(true);
    expect(bearingHolds(at(0.6, NBR), 500, 1)).toBe(false);
    expect(needsOf(at(0.6, NBR), 1)).toEqual({});
    expect(needsOf(at(0.6), 1).needs).toBeGreaterThan(0);
  });
});
