import { describe, expect, it } from 'vitest';
import { defaultSeismicDesign } from '../../../../model/seismic-design';
import { seismicFrameChecks } from '../frame-checks';
import { checkIntervals, member } from './column-probable-fixture';

describe.skip('known wrong result: #2670 probable column shear over the axial interval', () => {
  it('includes an interior peak and clips both ends of the interaction diagram', () => {
    const nodes = new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: member.L }]]);
    for (const { min, max, moment } of checkIntervals()) {
      const report = seismicFrameChecks({ nodes, members: [{ ...member, axial: { min, max }, vu: 0 }],
        settings: { ...defaultSeismicDesign(), overstrength: 1.25 } });
      expect.soft(report.members[0]?.shear?.ve).toBeCloseTo(2 * moment / member.L, 8);
    }
  });
});
