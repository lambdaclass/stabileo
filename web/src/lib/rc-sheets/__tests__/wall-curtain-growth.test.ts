import { describe, it, expect } from 'vitest';
import type { WallDemand } from '../wall-row';
import { makeFmt } from '../format';
import { rulesFor } from '../codes';
import { wallCurtainFits } from '../wall-curtain-layout';
import { verifies } from '../types';

const fmt = makeFmt('.');
const t = 0.12, cover = 0.04;
const ctx = { mat: { fc: 25, fy: 420 }, cover, barDia: 10, diameters: [10, 12, 16, 20] };
const demand: WallDemand = { key: 'wall:1:0', name: 'M1', length: 3, height: 3, thickness: t, combos: [{ combo: 'U', pu: 300, mu: 50, vu: 40, muV: 40, muH: 30 }] };

describe('a wall that needs more steel than its curtains hold with the cover', () => {
  it.each(['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ce2021-concrete', 'ntc2018-concrete', 'ts500-2000'] as const)('is proposed bars that fit and reads as not verifying under %s, instead of throwing', (code) => {
    const row = rulesFor(code).wallRow(demand, ctx as never, undefined, fmt);
    expect(wallCurtainFits(t, cover, row.proposed)).toBe(true);
    expect(verifies(row.status)).toBe(false);
    expect(row.utilization).toBeGreaterThan(1);
  });
});
