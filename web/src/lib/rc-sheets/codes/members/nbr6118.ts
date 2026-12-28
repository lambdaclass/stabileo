import { crackedInertia } from '../../../codes/cirsoc201/effective-inertia';
import { nbr6118Deflection, withBeamDeflection } from '../../deflection';
import { nbrMat } from '../../nbr6118/basis';
import { beamRow } from '../../nbr6118/beam';
import { axialLimits, rectState } from '../../nbr6118/biaxial';
import { columnRow } from '../../nbr6118/column';
import { sweepNeutralAxis, type MemberRules } from './types';

export const nbr6118Members: MemberRules = {
  beamRow: withBeamDeflection(beamRow as never, nbr6118Deflection({ crackedInertia })) as MemberRules['beamRow'],
  sectionRow: beamRow as MemberRules['beamRow'],
  columnRow: columnRow as MemberRules['columnRow'],
  interaction: ({ b, h }, bars, mat) => {
    const section = { b, h, bars: [...bars] }, t = nbrMat(mat);
    return sweepNeutralAxis(h, axialLimits(section, t), (c) => {
      const s = rectState(section, t, Math.PI / 2, c);
      return { n: s.n, m: s.mx };
    });
  },
};
