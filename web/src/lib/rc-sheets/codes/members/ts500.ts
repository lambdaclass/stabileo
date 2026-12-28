import { crackedInertia } from '../../../codes/cirsoc201/effective-inertia';
import { ts500Deflection, withBeamDeflection } from '../../deflection';
import { ts500Mat } from '../../ts500/basis';
import { beamRow } from '../../ts500/beam';
import { axialLimits, rectState } from '../../ts500/biaxial';
import { columnRow } from '../../ts500/column';
import { sweepNeutralAxis, type MemberRules } from './types';

export const ts500Members: MemberRules = {
  beamRow: withBeamDeflection(beamRow as never, ts500Deflection({ crackedInertia })) as MemberRules['beamRow'],
  sectionRow: beamRow as MemberRules['beamRow'],
  columnRow: columnRow as MemberRules['columnRow'],
  interaction: ({ b, h }, bars, mat) => {
    const section = { b, h, bars: [...bars] }, t = ts500Mat(mat);
    return sweepNeutralAxis(h, axialLimits(section, t), (c) => {
      const s = rectState(section, t, Math.PI / 2, c);
      return { n: s.n, m: s.mx };
    });
  },
};
