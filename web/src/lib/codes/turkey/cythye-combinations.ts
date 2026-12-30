import { combinationLabel, type CombinationInputs, type CombinationTerm, type LoadCombinationSpec, type LoadSymbol } from '../cirsoc101/combinations';
import { EngineMessageError, msg } from '../message';
import { CYTHYE } from './refs';

const ROOF = ['Lr', 'S', 'R'] as const;

/** ÇYTHYE 2018 5.3.1 (YDKT), (1) to (7). The code sends H beside an earthquake to another regulation, so a project with earth pressure or a fluid is not combined here. */
export function cythyeStrength(ci: CombinationInputs): LoadCombinationSpec[] {
  const p = ci.present, out = new Map<string, LoadCombinationSpec>();
  const refused = (['F', 'H'] as const).filter((s) => p[s]);
  if (refused.length) throw new EngineMessageError(msg('loads.pe.combo.notCombined', { symbols: refused.join(', ') }));
  const push = (rule: string, terms: Array<[LoadSymbol, number]>) => {
    const all: CombinationTerm[] = [...terms.filter(([s]) => s === 'D' || p[s as keyof typeof p]), ...(p.T ? [['T', 1] as [LoadSymbol, number]] : [])].map(([symbol, factor]) => ({ symbol, factor }));
    const label = combinationLabel(all);
    if (!out.has(label)) out.set(label, { id: `CYTHYE-${rule}`, terms: all, label, refs: [CYTHYE('5.3.1', `(${rule})`)], notes: [] });
  };
  const roofs: Array<LoadSymbol | null> = ROOF.some((r) => p[r]) ? ROOF.filter((r) => p[r]) : [null];
  const roof = (r: LoadSymbol | null, factor: number): Array<[LoadSymbol, number]> => (r ? [[r, factor]] : []);
  push('1', [['D', 1.4]]);
  for (const r of roofs) {
    push('2b', [['D', 1.2], ['L', 1.6], ...roof(r, 0.5)]);
    if (r) {
      push('2a', [['D', 1.2], [r, 1.6]]);
      push('3', [['D', 1.2], [r, 1.6], ['L', 1]]);
      push('3', [['D', 1.2], [r, 1.6], ['W', 0.8]]);
    }
    if (p.W) push('4', [['D', 1.2], ['W', 1.6], ['L', 1], ...roof(r, 0.5)]);
  }
  if (p.W) push('6', [['D', 0.9], ['W', 1.6]]);
  if (p.E) {
    push('5', [['D', 1.2], ['E', 1], ['L', 1], ['S', 0.2]]);
    push('7', [['D', 0.9], ['E', 1]]);
  }
  return [...out.values()];
}
