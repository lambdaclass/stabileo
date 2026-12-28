import { crackedInertia, effectiveInertia } from '../../../codes/cirsoc201/effective-inertia';
import { sectionResistance } from '../../../engine/design/eurocode/ec2-column';
import { ec2Deflection, withBeamDeflection } from '../../deflection';
import { EC2_SET, matOf, UK_SET, type Ec2Set } from '../../ec2/basis';
import { makeBeamRow } from '../../ec2/beam-row';
import { makeColumnRow } from '../../ec2/column-row';
import { sweepNeutralAxis, type MemberRules } from './types';

const MECHANICS = { crackedInertia, effectiveInertia };

function membersOf(set: Ec2Set, options?: { ldMaxK: number }): MemberRules {
  const beam = makeBeamRow(set) as MemberRules['beamRow'];
  return {
    beamRow: withBeamDeflection(beam as never, ec2Deflection(MECHANICS, options)) as MemberRules['beamRow'],
    sectionRow: beam,
    columnRow: makeColumnRow(set) as MemberRules['columnRow'],
    interaction: ({ b, h }, bars, mat) => {
      const m = matOf(mat.fc, mat.fy, set.p), as = bars.reduce((sum, bar) => sum + bar.area, 0);
      const d2 = h / 2 - Math.max(...bars.map((bar) => bar.y));
      const plane = { b, h, d2, as, bars: bars.map((bar) => ({ at: bar.y, as: bar.area })) };
      const stateAt = (x: number) => sectionResistance(x, plane, m, set.p.es);
      return sweepNeutralAxis(h, { min: stateAt(1e-6 * h).n, max: stateAt(1e3 * h).n }, stateAt);
    },
  };
}

export const ec2Members = membersOf(EC2_SET);
export const ukMembers = membersOf(UK_SET, { ldMaxK: 40 });
