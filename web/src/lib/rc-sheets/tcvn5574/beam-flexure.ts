import type { BeamContext, BeamDemand } from '../beam-row';
import { flexureNeedsWith, w0Of, type SectionNeed } from '../nbr6118/beam-flexure';
import { designFlexure } from '../nbr6118/section';
import { mcrcOf, muMin, type TcvnMat } from './basis';

export interface LeastSteel {
  /** cm²: 0.1 % of b·h0 (10.3.3) and the bars whose Mult reaches Mcrc (8.1.1). */
  ratio: number; crack: number;
  /** cm² for a section that needs `as` for strength. */
  at: (as: number) => number;
}

const CRACK_AREA = new Map<string, number>();

/** The bars whose Mult reaches Mcrc, cm²; a sagging T has its flange in compression. */
export function crackArea(t: TcvnMat, b: number, h: number, d: number, flange?: { bf: number; hf: number }, sign: 'pos' | 'neg' = 'pos'): number {
  const tee = flange && flange.bf > b ? flange : undefined;
  const key = `${t.B}|${t.rsn}|${t.rb}|${b}|${h}|${d}|${tee ? `${tee.bf}|${tee.hf}|${sign}` : ''}`;
  const hit = CRACK_AREA.get(key);
  if (hit !== undefined) return hit;
  const as = designFlexure({ b, h, ...(tee && sign === 'pos' ? { flange: tee } : {}) }, t, mcrcOf(t, w0Of(b, h, tee, sign)), 0, d, h - d).as;
  if (CRACK_AREA.size > 4096) CRACK_AREA.clear();
  CRACK_AREA.set(key, as);
  return as;
}

/** Where Mult stays under Mcrc the bars grow 15 % over the strength's, or to those of Mcrc (8.1.1); never under 0.1 % of b·h0 (10.3.3). */
export function leastSteel(t: TcvnMat, b: number, h: number, d: number, flange?: { bf: number; hf: number }, sign: 'pos' | 'neg' = 'pos'): LeastSteel {
  const ratio = muMin(0) * b * d * 1e4, crack = crackArea(t, b, h, d, flange, sign);
  return { ratio, crack, at: (as) => Math.max(ratio, Math.min(1.15 * as, crack)) };
}

export function flexureNeeds(c: BeamContext, t: TcvnMat, d: BeamDemand): { pos: SectionNeed[]; neg: SectionNeed[] } {
  const flange = d.flange ? { bf: d.flange.bf, hf: d.flange.hf } : undefined;
  return flexureNeedsWith(c, t, d, (sign, as, d0) => leastSteel(t, d.b, d.h, d0, flange, sign).at(as));
}
