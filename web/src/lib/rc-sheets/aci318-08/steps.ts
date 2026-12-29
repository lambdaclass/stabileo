import type { Fmt } from '../format';
import type { Step } from '../types';
import type { Aci08Mat } from './basis';

export const materialSteps = (t: Aci08Mat, f: Fmt): Step[] => [
  { label: 'rcSheets.s.materials', formula: "f'c · fy", value: `${f(t.fc, 0)} · ${f(t.fy, 0)} MPa` },
  { label: 'rcSheets.aci08.s.basis', formula: `β1 = ${f(t.beta1, 2)} (${t.set.ref('10.2.7.3')}); ${t.set.phiByAxial ? `φ = 0.90 − ${f(0.9 - t.set.phiTies)}·φPn/min(0.1·f'c·Ag; φPb)` : `φ = ${f(t.set.phiTies)} + ${f(0.9 - t.set.phiTies)}·(εt − εy)/${t.set.ntc ? '0.003' : '(0.005 − εy)'}`}, ${f(t.set.phiTies)} ≤ φ ≤ 0.90 (${t.set.ref('9.3.2')})`, value: `εy = ${f(t.ey * 1000, 2)} ‰` },
  ...(t.set.id === 'bnbc' ? [{ label: 'rcSheets.aci08.s.bnbcAggregate', value: '' }] : []),
];
