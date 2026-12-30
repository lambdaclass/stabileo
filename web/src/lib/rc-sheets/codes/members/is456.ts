import { is456Deflection, withBeamDeflection } from '../../deflection';
import { IS456_FLANGE, withCodeFlange } from '../../flange-width';
import { is456Mat } from '../../is456/basis';
import { beamRow } from '../../is456/beam';
import { axialLimits, rectState } from '../../is456/biaxial';
import { columnRow } from '../../is456/column';
import { MECHANICS } from './mechanics';
import { sweepNeutralAxis, type MemberRules } from './types';

export const is456Members: MemberRules = {
  beamRow: withCodeFlange(IS456_FLANGE, withBeamDeflection(beamRow as never, is456Deflection(MECHANICS))) as MemberRules['beamRow'],
  sectionRow: withCodeFlange(IS456_FLANGE, beamRow) as MemberRules['beamRow'],
  columnRow: columnRow as MemberRules['columnRow'],
  interaction: ({ b, h }, bars, mat) => {
    const section = { b, h, bars: [...bars] }, t = is456Mat(mat);
    return sweepNeutralAxis(h, axialLimits(section, t), (c) => {
      const s = rectState(section, t, Math.PI / 2, c);
      return { n: s.n, m: s.mx };
    });
  },
};
