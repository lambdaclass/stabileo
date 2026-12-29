import { CODES, type CodeId } from '../kit/catalog';
import { number, oneOf, sectionName, type Schema } from '../kit/query';
import type { BeamState } from '../beam/state';

export const ENDS = ['simple', 'oneFixed', 'bothFixed', 'cantilever'] as const;
export type Ends = typeof ENDS[number];
/** The lowest frequency, Hz, usually asked of a floor where people walk, dance or jump to a beat. */
export const PLACES = { walk: 4, dance: 6, gym: 8 } as const;
export type Place = keyof typeof PLACES;

export type VibrationState = { length: number; ends: Ends; /** What it carries, kN/m, its own weight apart. */ carried: number; place: Place; code: CodeId; section: string };

export const LIMITS = { length: [1, 25, 0.1], carried: [0, 50, 0.5] } as const;
export const defaultState = (code: CodeId): VibrationState => ({ length: 7, ends: 'simple', carried: 6, place: 'walk', code, section: '' });
export const SCHEMA: Schema<VibrationState> = {
  length: number(LIMITS.length[0], LIMITS.length[1]), ends: oneOf(ENDS), carried: number(LIMITS.carried[0], LIMITS.carried[1]),
  place: oneOf(Object.keys(PLACES) as Place[]), code: oneOf(CODES), section: sectionName,
};

export const beamOf = (s: VibrationState): BeamState => ({
  length: s.length, supports: s.ends === 'cantilever' ? [0] : [0, s.length], left: s.ends === 'simple' ? 'simple' : 'fixed', right: s.ends === 'bothFixed' ? 'fixed' : 'simple',
  dead: s.carried, live: 0, on: [true, true, true], points: [], code: s.code, section: s.section,
});
