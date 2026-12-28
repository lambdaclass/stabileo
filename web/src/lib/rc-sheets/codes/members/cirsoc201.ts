import { crackedInertia, effectiveInertia } from '../../../codes/cirsoc201/effective-inertia';
import { interactionCurve } from '../../../engine/codes/argentina/cirsoc201-section';
import { beamRow } from '../../beam-row';
import { ACI_COLUMN, CIRSOC_COLUMN, columnRowFor } from '../../column-row';
import { aciDeflection, withBeamDeflection } from '../../deflection';
import type { MemberRules } from './types';

type BeamRowFn = typeof beamRow;

const MECHANICS = { crackedInertia, effectiveInertia };
const deflected = (row: BeamRowFn, edition: 'aci' | 'cirsoc') => withBeamDeflection(row as never, aciDeflection(MECHANICS, edition)) as BeamRowFn;
const cirsocBeam: BeamRowFn = (d, c, a, fmt) => beamRow(d, { ...c, course: true }, a, fmt);

const interaction: MemberRules['interaction'] = ({ b, h }, bars, mat) => {
  const states = interactionCurve({ kind: 'rect', b, h }, bars, { fc: mat.fc, fy: mat.fy, edition: '2025' }, Math.PI / 2, 80);
  return states.map((s) => ({ n: s.phiPn, m: Math.abs(s.phiMnx) })).sort((p, q) => p.n - q.n || q.m - p.m);
};

export const cirsoc201Members: MemberRules = { beamRow: deflected(cirsocBeam, 'cirsoc'), sectionRow: cirsocBeam, columnRow: columnRowFor(CIRSOC_COLUMN), interaction };
export const aci318Members: MemberRules = { beamRow: deflected(beamRow, 'aci'), sectionRow: beamRow, columnRow: columnRowFor(ACI_COLUMN), interaction };
