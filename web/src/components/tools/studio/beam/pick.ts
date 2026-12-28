import { STEEL, type Section } from '../kit/catalog';
import type { BeamResult } from './solve';
import type { BeamState } from './state';

/** The share of its yield strength a beam works at under the loads of every day. */
export const WORKING = 0.6;

/** The lightest section that holds, from one solution: its rigidity changes the deflections in proportion and the moments not at all. */
export function pickSection(s: BeamState, solved: BeamResult, by: Section, sections: readonly Section[]): Section | null {
  const fy = STEEL[s.code].beam.fy;
  return sections.find(c => Math.abs(solved.peak.v) / c.w / 1000 <= WORKING * fy && solved.sagUse * by.i / c.i <= 1) ?? null;
}
