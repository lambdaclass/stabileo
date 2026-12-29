import type { Fmt } from '../format';
import type { Step } from '../types';
import { GAMMA_C, GAMMA_S, type NbrMat } from './basis';

export const materialSteps = (t: NbrMat, f: Fmt): Step[] => [
  { label: 'rcSheets.s.materials', formula: 'fck · fyk', value: `C${f(t.fck, 0)} · CA-${f(t.fyk / 10, 0)}` },
  {
    label: 'rcSheets.nbr6118.s.basis',
    formula: `fcd = fck/${f(GAMMA_C, 1)}; σcd = 0.85·ηc·fcd; fctd = 0.7·0.3·fck^⅔/${f(GAMMA_C, 1)}; fyd = fyk/${f(GAMMA_S, 2)} (8.2, 12.3)`,
    value: `${f(t.fcd)} · ${f(t.sigmaC)} · ${f(t.fctd, 3)} · ${f(t.fyd, 1)} MPa`,
  },
];
