import { STEEL, type Section } from '../kit/catalog';
import { solveArch, type ArchResult } from './solve';
import type { ArchState } from './state';

/** The share of its yield strength an arch works at under the loads of every day. */
export const WORKING = 0.6;
/** The multiple of its load at which it may buckle, to be accepted. */
export const SAFETY = 2.5;

/** γ in q = γ·EI/L³ for a parabola under an even load (Timoshenko and Gere, Theory of Elastic Stability, table 7-6). */
const TABLE = { hinged: [0, 28.5, 45.4, 46.5, 43.9, 38.4], fixed: [0, 60.7, 101, 115, 111, 97.4], three: [0, 22.5, 39.6, 46.5, 43.9, 38.4] };

/** A first estimate of the load multiple at which the arch buckles in its plane; the engine computes the real one. */
export function bucklingEstimate(s: ArchState, r: Pick<ArchResult, 'total'>, i: number): number {
  const row = s.ends === 'fixed' ? TABLE.fixed : s.ends === 'three' ? TABLE.three : TABLE.hinged;
  const at = Math.min(5, 10 * s.rise / s.span), k = Math.min(4, Math.floor(at)), gamma = row[k] + (row[k + 1] - row[k]) * (at - k);
  return gamma * STEEL[s.code].round.e * 1000 * i / (s.span ** 2 * r.total);
}

/** The lightest tube that holds with room for buckling, and what the arch does with it; the last of the list when none does. */
export function pickTube(s: ArchState, sections: readonly Section[]): { section: Section; result: ArchResult; holds: boolean } {
  const fy = STEEL[s.code].round.fy;
  let at = 0, result = solveArch(null, s, sections[0]);
  for (let round = 0; round < 12; round++) {
    const next = sections.findIndex((c, k) => k >= at
      && Math.max(...result.stations.map(p => Math.abs(p.n) / c.a + Math.abs(p.m) / c.w)) / 1000 <= WORKING * fy
      && bucklingEstimate(s, result, c.i) >= 1.15 * SAFETY);
    const pick = next < 0 ? sections.length - 1 : next;
    if (pick === at) return { section: sections[at], result, holds: next >= 0 };
    at = pick;
    result = solveArch(null, s, sections[at]);
  }
  return { section: sections[at], result, holds: false };
}

/** The I beam that would do the same job straight: the lightest that holds the moment of the free span. */
export function straightBeam(s: ArchState, r: ArchResult, beams: readonly Section[]): Section | null {
  const { fy, e } = STEEL[s.code].beam, { beamMoment } = r;
  const sag = (i: number) => 5 * beamMoment * s.span ** 2 / (48 * e * 1000 * i);
  return beams.find(c => beamMoment / c.w / 1000 <= WORKING * fy && sag(c.i) <= s.span / 300) ?? null;
}
