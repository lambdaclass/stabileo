import { withBeamDeflection } from '../../deflection';
import { TCVN5574_FLANGE, withCodeFlange } from '../../flange-width';
import { axialLimits, rectState } from '../../nbr6118/biaxial';
import { tcvnMat } from '../../tcvn5574/basis';
import { beamRow } from '../../tcvn5574/beam';
import { columnRow } from '../../tcvn5574/column';
import { tcvn5574Deflection } from '../../tcvn5574/deflection';
import { MECHANICS } from './mechanics';
import { sweepNeutralAxis, type MemberRules } from './types';

export const tcvn5574Members: MemberRules = {
  beamRow: withCodeFlange(TCVN5574_FLANGE, withBeamDeflection(beamRow as never, tcvn5574Deflection(MECHANICS))) as MemberRules['beamRow'],
  sectionRow: withCodeFlange(TCVN5574_FLANGE, beamRow) as MemberRules['beamRow'],
  columnRow: columnRow as MemberRules['columnRow'],
  interaction: ({ b, h }, bars, mat) => {
    const section = { b, h, bars: [...bars] }, t = tcvnMat(mat, true);
    return sweepNeutralAxis(h, axialLimits(section, t), (c) => {
      const s = rectState(section, t, Math.PI / 2, c);
      return { n: s.n, m: s.mx };
    });
  },
};
