import { afterEach, describe, expect, it } from 'vitest';
import { fmtAs, fmtPoint, fmtS } from '../fmt';
import { projectSetup } from '../../../lib/store/project-setup.svelte';
import { unitQ, fineUnit } from '../../../lib/store/display-units.svelte';
import { OTHER_CHOICES, keptIn, worth } from '../../../lib/utils/__tests__/reference-units';
import type { UnitChoice } from '../../../lib/utils/unit-choice';

const use = (c: UnitChoice) => projectSetup.setUnits(c);
afterEach(() => use({ system: 'SI' }));

describe('the figures of the section panel', () => {
  it('write a point in millimetres, a force and a stress in SI as they always did', () => {
    expect([0, 1e-6, -1e-6, 0.012345, -0.012345, 0.1523, 0.0005].map((m) => fmtPoint(m))).toEqual(['0', '0', '0', '12.35', '-12.35', '152.3', '0.500']);
    expect([0, 0.009, 0.05, -12.345, 1234.5].map((kN) => fmtAs(kN, 'force'))).toEqual(['0', '0', '0.0500', '-12.35', '1235']);
    expect(fmtS(6.894757)).toBe('6.89');
  });

  it('never write a force, a moment, a stress or a point that is there as nothing, in any units', () => {
    for (const c of OTHER_CHOICES) {
      use(c);
      for (const [q, v] of [['force', 5], ['force', -0.02], ['moment', 0.05], ['stress', 0.02], ['sectionArea', 28.5e-4], ['sectionModulus', 146e-6], ['sectionInertia', 1.2e-8]] as const) {
        const said = Number(fmtAs(v, q));
        expect(Math.abs(said * worth(unitQ(q)) / keptIn(q) / v - 1), `${v} of ${q} in ${unitQ(q)}: ${said}`).toBeLessThan(0.006);
      }
      for (const mm of [0.012, -0.2, 6.35]) expect(Math.abs(Number(fmtPoint(mm / 1000)) * worth(fineUnit()) * 1000 / mm - 1), `${mm} mm in ${fineUnit()}`).toBeLessThan(0.006);
    }
  });

  it('writes 5 kN as 0.005 MN', () => {
    use({ system: 'SI', force: 'MN' });
    expect(fmtAs(5, 'force')).toBe('0.005');
    expect(fmtAs(0, 'force')).toBe('0');
  });
});
