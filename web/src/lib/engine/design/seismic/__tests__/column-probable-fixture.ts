import { interactionCurve } from '../../../codes/argentina/cirsoc201-section';
import type { FrameMember } from '../frame-checks';

const bar = (x: number, y: number) => ({ x, y, area: Math.PI * 0.02 ** 2 / 4 });
export const section = {
  outline: { kind: 'rect' as const, b: 0.5, h: 0.5 },
  bars: [-0.19, 0.19].flatMap(y => [-0.19, 0, 0.19].map(x => bar(x, y)))
    .concat([bar(-0.19, 0), bar(0.19, 0)]),
};
export const member: FrameMember = {
  id: 1, role: 'primary', kind: 'column', nodeI: 1, nodeJ: 2, L: 3, b: 0.5, h: 0.5,
  cover: 0.04, fc: 25, fy: 420, stirrupDia: 10, section,
  r: { column: { cornerDia: 20, faceDia: 20, nBottom: 1, nTop: 1, nLeft: 1, nRight: 1 },
    stirrups: { diameter: 10, legs: 4, spacing: 0.15 } },
};
export function checkIntervals() {
  const curve = interactionCurve(section.outline, section.bars,
    { fc: member.fc, fy: 1.25 * member.fy, confinement: 'ties' }, 0, 60);
  const peak = curve.reduce((best, p) => Math.abs(p.Mny) > Math.abs(best.Mny) ? p : best);
  const before = curve.filter(p => p.Pn < peak.Pn && Math.abs(p.Mny) < Math.abs(peak.Mny))
    .sort((a, b) => b.Pn - a.Pn);
  const after = curve.filter(p => p.Pn > peak.Pn && Math.abs(p.Mny) < Math.abs(peak.Mny))
    .sort((a, b) => a.Pn - b.Pn);
  const left = before[0]!, right = after[0]!;
  return [
    { min: before[2]!.Pn, max: after[2]!.Pn, moment: Math.abs(peak.Mny) },
    { min: left.Pn, max: (left.Pn + peak.Pn) / 2, moment: Math.abs((left.Mny + peak.Mny) / 2) },
    { min: (peak.Pn + right.Pn) / 2, max: right.Pn, moment: Math.abs((right.Mny + peak.Mny) / 2) },
    { min: peak.Pn, max: peak.Pn, moment: Math.abs(peak.Mny) },
  ];
}
