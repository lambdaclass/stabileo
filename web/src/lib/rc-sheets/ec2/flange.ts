import type { BeamDemand } from '../beam-row';
import { check, type CheckLine } from '../types';
import type { Fmt } from '../format';

/** EN 1992-1-1 5.3.2.1(3) and Figure 5.2: beff = bw + Σ min(0.2·bi + 0.1·l0, 0.2·l0, bi), bi half the clear distance to the next web, l0 from the span's place in its line; null where the sides are not known. */
export function ec2FlangeWidth(d: BeamDemand): number | null {
  const sides = d.flange?.sides?.filter((s) => s.hf > 0 && s.clear > 0);
  if (!sides?.length) return null;
  const spans = d.line?.spans ?? 1, k = d.line?.index ?? 0;
  const l0 = (spans <= 1 ? 1 : k === 0 || k === spans - 1 ? 0.85 : 0.7) * d.length;
  return d.b + sides.slice(0, 2).reduce((a, s) => a + Math.max(0, Math.min(0.2 * (s.clear / 2) + 0.1 * l0, 0.2 * l0, s.clear / 2)), 0);
}

export function flangeWidthChecks(d: BeamDemand, fmt: Fmt): CheckLine[] {
  if (!d.flange) return [];
  const beff = ec2FlangeWidth(d), cm = (v: number) => `${fmt(v * 100, 0)} cm`;
  if (beff !== null && d.flange.bf <= beff + 1e-6) return [];
  return [check('rcSheets.ec2.u.flangeWidth', false, { clause: '5.3.2.1(3)', demand: `beff = ${cm(d.flange.bf)}`, capacity: beff === null ? '—' : `≤ ${cm(beff)}` })];
}
