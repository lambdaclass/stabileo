import type { Fmt } from '../format';
import type { Step } from '../types';
import type { Aci08Mat } from './basis';

export const materialSteps = (t: Aci08Mat, f: Fmt): Step[] => [
  { label: 'rcSheets.s.materials', formula: "f'c · fy", value: `${f(t.fc, 0)} · ${f(t.fy, 0)} MPa` },
  { label: 'rcSheets.aci08.s.basis', formula: `β1 = ${f(t.beta1, 2)} (${t.set.ref('10.2.7.3')}); φ = 0.65 + 0.25·(εt − εy)/(0.005 − εy), 0.65 ≤ φ ≤ 0.90 (${t.set.ref('9.3.2')})`, value: `εy = ${f(t.ey * 1000, 2)} ‰` },
];
