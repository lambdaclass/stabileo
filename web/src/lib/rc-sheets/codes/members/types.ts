import type { beamRow } from '../../beam-row';
import type { Bar } from '../../../engine/codes/argentina/cirsoc201-section';
import type { columnRowFor } from '../../column-row';
import type { Materials } from '../../types';

/** Axial force, kN, + compression, and the moment about the b axis, kN·m, a section takes at the same time. */
export interface AxialMoment { n: number; m: number }

/** What a code needs to design one beam or one column: the same rows the sheets build, without the rest of the building. */
export interface MemberRules {
  beamRow: typeof beamRow;
  /** The beam without its deflection, which needs a span. */
  sectionRow: typeof beamRow;
  columnRow: ReturnType<typeof columnRowFor>;
  /** The design interaction curve of a rectangle bent about its b axis, from pure tension to its largest compression. */
  interaction: (section: { b: number; h: number }, bars: readonly Bar[], mat: Materials) => AxialMoment[];
}

const STEPS = 72;

/** The curve of the states a neutral axis gives as it goes down a section of depth `h`, held between the axial limits. */
export function sweepNeutralAxis(h: number, limits: { min: number; max: number }, stateAt: (c: number) => AxialMoment): AxialMoment[] {
  const out: AxialMoment[] = [{ n: limits.min, m: 0 }];
  const from = 0.02 * h, to = 60 * h;
  let before: AxialMoment = out[0]!;
  for (let i = 0; i <= STEPS; i++) {
    const s = stateAt(from * (to / from) ** ((i / STEPS) ** 1.6));
    if (s.n <= limits.min) { before = s; continue; }
    if (s.n >= limits.max) {
      const f = (limits.max - before.n) / Math.max(s.n - before.n, 1e-9);
      out.push({ n: limits.max, m: Math.max(0, before.m + f * (s.m - before.m)) });
      break;
    }
    out.push({ n: s.n, m: Math.max(0, s.m) });
    before = s;
  }
  const last = out[out.length - 1]!;
  if (last.n < limits.max - 1e-6) out.push({ n: limits.max, m: 0 });
  else if (last.m > 0) out.push({ n: last.n, m: 0 });
  return out;
}

/** The moment the curve reaches at an axial force; null beyond its ends. */
export function momentOn(curve: readonly AxialMoment[], n: number): number | null {
  for (let i = 1; i < curve.length; i++) {
    const a = curve[i - 1]!, b = curve[i]!;
    if (n >= a.n && n <= b.n && b.n > a.n) return a.m + (b.m - a.m) * (n - a.n) / (b.n - a.n);
  }
  return null;
}
