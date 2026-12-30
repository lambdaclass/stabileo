import { ts500Deflection, withBeamDeflection } from '../../deflection';
import { TS500_FLANGE, withCodeFlange } from '../../flange-width';
import { ts500Mat } from '../../ts500/basis';
import { beamRow } from '../../ts500/beam';
import { axialLimits, rectState } from '../../ts500/biaxial';
import { columnRow } from '../../ts500/column';
import { MECHANICS } from './mechanics';
import { sweepNeutralAxis, type MemberRules } from './types';

export const ts500Members: MemberRules = {
  beamRow: withCodeFlange(TS500_FLANGE, withBeamDeflection(beamRow as never, ts500Deflection(MECHANICS))) as MemberRules['beamRow'],
  sectionRow: withCodeFlange(TS500_FLANGE, beamRow) as MemberRules['beamRow'],
  columnRow: columnRow as MemberRules['columnRow'],
  interaction: ({ b, h }, bars, mat) => {
    const section = { b, h, bars: [...bars] }, t = ts500Mat(mat);
    return sweepNeutralAxis(h, axialLimits(section, t), (c) => {
      const s = rectState(section, t, Math.PI / 2, c);
      return { n: s.n, m: s.mx };
    });
  },
};
