import type { Fmt } from '../format';
import type { Step } from '../types';
import { GAMMA_C, GAMMA_S, type Is456Mat } from './basis';

export const materialSteps = (t: Is456Mat, f: Fmt): Step[] => [
  { label: 'rcSheets.s.materials', formula: 'fck · fy', value: `M${f(t.fck, 0)} · Fe ${f(t.fy, 0)}` },
  {
    label: 'rcSheets.is456.s.basis',
    formula: `0.67·fck/${f(GAMMA_C, 1)}; fy/${f(GAMMA_S, 2)} (36.4.2, 38.1)`,
    value: `${f(t.fcd)} · ${f(t.fyd, 1)} MPa`,
  },
];
