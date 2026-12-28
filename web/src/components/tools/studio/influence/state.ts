import { CODES, type CodeId } from '../kit/catalog';
import { flag, listOf, number, oneOf, sectionName, type Schema } from '../kit/query';

export const MAX_SUPPORTS = 5;
/** The least distance between two supports, as a share of the beam. */
export const MIN_GAP = 0.05;

export const EFFECTS = ['moment', 'shear', 'reaction'] as const;
export type Effect = typeof EFFECTS[number];
export const VEHICLES = ['axle', 'pair', 'truck'] as const;
export type Vehicle = typeof VEHICLES[number];
/** Axles from the front one back: share of the heaviest, and distance to the front one as a share of the vehicle's length. */
export const AXLES: Record<Vehicle, readonly (readonly [share: number, back: number])[]> = {
  axle: [[1, 0]],
  pair: [[1, 0], [1, 1]],
  truck: [[35 / 145, 0], [1, 0.5], [1, 1]],
};

export type InfluenceState = {
  length: number; supports: number[];
  effect: Effect; /** The section watched, m. */ at: number; /** The support watched. */ support: number;
  vehicle: Vehicle; /** The heaviest axle, kN. */ axle: number; /** From the first axle to the last, m. */ base: number; /** Driving to the left. */ back: boolean;
  /** A load that fills whatever stretches make the effect worse, kN/m. */
  lane: number;
  /** Where the front axle is, m from the left end. It may be off the beam. */
  front: number;
  code: CodeId; section: string;
};

export const LIMITS = { length: [4, 60, 0.5], axle: [1, 500, 1], base: [0.5, 15, 0.1], lane: [0, 50, 0.5] } as const;
export const defaultState = (code: CodeId): InfluenceState => ({
  length: 24, supports: [0, 12, 24], effect: 'moment', at: 5, support: 1, vehicle: 'truck', axle: 72, base: 8.6, back: false, lane: 0, front: 11, code, section: '',
});
export const SCHEMA: Schema<InfluenceState> = {
  length: number(LIMITS.length[0], LIMITS.length[1]), supports: listOf(number(0, LIMITS.length[1]), 2, MAX_SUPPORTS),
  effect: oneOf(EFFECTS), at: number(0, LIMITS.length[1]), support: number(0, MAX_SUPPORTS - 1),
  vehicle: oneOf(VEHICLES), axle: number(LIMITS.axle[0], LIMITS.axle[1]), base: number(LIMITS.base[0], LIMITS.base[1]), back: flag,
  lane: number(LIMITS.lane[0], LIMITS.lane[1]), front: number(-LIMITS.base[1], LIMITS.length[1] + LIMITS.base[1]), code: oneOf(CODES), section: sectionName,
};

const inside = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
export const vehicleLength = (s: Pick<InfluenceState, 'vehicle' | 'base'>) => (s.vehicle === 'axle' ? 0 : s.base);

/** Where the front axle can be with some of the vehicle still on the beam. */
export const track = (s: Pick<InfluenceState, 'length' | 'vehicle' | 'base' | 'back'>): [number, number] => (s.back ? [-vehicleLength(s), s.length] : [0, s.length + vehicleLength(s)]);

/** A state read from a link put in order: supports apart and on the beam, the section, the support and the vehicle where they can be. */
export function settle(s: InfluenceState): InfluenceState {
  const gap = MIN_GAP * s.length, n = s.supports.length, supports = [...s.supports].sort((a, b) => a - b).map(x => inside(x, 0, s.length));
  for (let k = 1; k < n; k++) supports[k] = Math.max(supports[k], supports[k - 1] + gap);
  for (let k = n - 1; k >= 0; k--) supports[k] = Math.min(supports[k], k === n - 1 ? s.length : supports[k + 1] - gap);
  const [from, to] = track(s);
  return { ...s, supports, at: inside(s.at, 0, s.length), support: Math.round(inside(s.support, 0, n - 1)), front: inside(s.front, from, to) };
}

/** The same beam at another length: supports, section and vehicle keep their proportions. */
export const stretch = (s: InfluenceState, length: number): Partial<InfluenceState> => {
  const f = length / s.length;
  return { length, supports: s.supports.map(x => x * f), at: s.at * f, front: s.front * f };
};

/** The axles with the front one at `front`: place and load, those off the beam included. */
export const axles = (s: Pick<InfluenceState, 'vehicle' | 'axle' | 'base' | 'back'>, front: number): { x: number; p: number }[] =>
  AXLES[s.vehicle].map(([share, back]) => ({ x: front + (s.back ? 1 : -1) * back * s.base, p: share * s.axle }));
