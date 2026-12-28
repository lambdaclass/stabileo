import { crackedInertia } from '../../../codes/cirsoc201/effective-inertia';
import { is456Deflection, withBeamDeflection } from '../../deflection';
import { is456Mat } from '../../is456/basis';
import { beamRow } from '../../is456/beam';
import { axialLimits, rectState } from '../../is456/biaxial';
import { columnRow } from '../../is456/column';
import { sweepNeutralAxis, type MemberRules } from './types';

export const is456Members: MemberRules = {
  beamRow: withBeamDeflection(beamRow as never, is456Deflection({ crackedInertia })) as MemberRules['beamRow'],
  sectionRow: beamRow as MemberRules['beamRow'],
  columnRow: columnRow as MemberRules['columnRow'],
  interaction: ({ b, h }, bars, mat) => {
    const section = { b, h, bars: [...bars] }, t = is456Mat(mat);
    return sweepNeutralAxis(h, axialLimits(section, t), (c) => {
      const s = rectState(section, t, Math.PI / 2, c);
      return { n: s.n, m: s.mx };
    });
  },
};
