import type { Fmt } from '../format';
import type { Step } from '../types';
import { GAMMA_B1, GAMMA_B3, type TcvnMat } from './basis';

export const materialSteps = (t: TcvnMat, f: Fmt, upright = false): Step[] => [
  { label: 'rcSheets.s.materials', formula: 'B · Rs,n', value: `B${f(t.B, t.B % 1 ? 1 : 0)} · CB${f(t.rsn, 0)}` },
  {
    label: 'rcSheets.nbr6118.s.basis',
    formula: `γb1 = ${f(GAMMA_B1, 2)}${upright ? `; γb3 = ${f(GAMMA_B3, 2)}` : ''}; γb·Rb; γb1·Rbt; Rs; Rsc; Rsw (6.1, 6.2)`,
    value: `${f(t.rb)} · ${f(t.rbt, 3)} · ${f(t.rs, 0)} · ${f(t.rsc, 0)} · ${f(t.rsw, 0)} MPa`,
  },
  { label: 'rcSheets.tcvn5574.s.source', value: '' },
];
