import { CODES, type CodeId } from '../kit/catalog';
import { flag, listOf, number, oneOf, type Codec, type Schema } from '../kit/query';

export type End = 'simple' | 'fixed';
export type PointLoad = { x: number; p: number };

export type BeamState = {
  length: number;
  /** Support positions from the left end, m, in order. */
  supports: number[];
  left: End; right: End;
  /** Load on the whole beam, and load on the bays switched on, kN/m. */
  dead: number; live: number;
  /** One switch per bay: the left overhang, each span, the right overhang. */
  on: boolean[];
  points: PointLoad[];
  code: CodeId; section: string;
};

export const LIMITS = {
  length: [2, 40, 0.5], load: [0, 100, 0.5], point: [0, 500, 1],
} as const satisfies Record<string, readonly [number, number, number]>;
export const MAX_SUPPORTS = 6;
export const MAX_POINTS = 4;
/** The least distance between two supports, as a share of the beam. */
export const MIN_GAP = 0.05;

export function defaultState(moving: boolean, code: CodeId): BeamState {
  return moving
    ? { length: 10, supports: [0, 3.5, 10], left: 'simple', right: 'simple', dead: 12, live: 0, on: [true, true, true, true], points: [], code, section: '' }
    : { length: 12, supports: [0, 6, 12], left: 'simple', right: 'simple', dead: 6, live: 10, on: [true, true, true, true], points: [], code, section: '' };
}

const point: Codec<PointLoad> = {
  read: raw => {
    const m = /^([\d.]+)_([\d.]+)$/.exec(raw);
    return m && Number(m[1]) <= LIMITS.length[1] && Number(m[2]) <= LIMITS.point[1] ? { x: Number(m[1]), p: Number(m[2]) } : undefined;
  },
  write: v => `${Number(v.x.toFixed(4))}_${Number(v.p.toFixed(3))}`,
};

export const SCHEMA: Schema<BeamState> = {
  length: number(LIMITS.length[0], LIMITS.length[1]),
  supports: listOf(number(0, LIMITS.length[1]), 2, MAX_SUPPORTS),
  left: oneOf(['simple', 'fixed'] as const), right: oneOf(['simple', 'fixed'] as const),
  dead: number(LIMITS.load[0], LIMITS.load[1]), live: number(LIMITS.load[0], LIMITS.load[1]),
  on: listOf(flag, 3, MAX_SUPPORTS + 1, ''), points: listOf(point, 0, MAX_POINTS, ';'),
  code: oneOf(CODES), section: { read: raw => (/^[\w .,/-]{0,40}$/.test(raw) ? raw : undefined), write: v => v },
};

const inside = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** A state read from a link put in order: supports apart and on the beam, fixed ends at the ends, a switch per bay. */
export function settle(s: BeamState): BeamState {
  const gap = MIN_GAP * s.length, n = s.supports.length;
  const supports = [...s.supports].sort((a, b) => a - b).map(x => inside(x, 0, s.length));
  if (s.left === 'fixed') supports[0] = 0;
  if (s.right === 'fixed') supports[n - 1] = s.length;
  for (let k = 1; k < n; k++) supports[k] = Math.max(supports[k], supports[k - 1] + gap);
  for (let k = n - 1; k >= 0; k--) supports[k] = Math.min(supports[k], s.length - gap * (n - 1 - k), k < n - 1 ? supports[k + 1] - gap : Infinity);
  return { ...s, supports, on: Array.from({ length: n + 1 }, (_, k) => s.on[k] ?? true), points: s.points.map(p => ({ ...p, x: inside(p.x, 0, s.length) })) };
}

/** How far support `k` can move without reaching its neighbours or leaving the beam. */
export function reach(s: Pick<BeamState, 'supports' | 'length' | 'left' | 'right'>, k: number): [number, number] {
  const gap = MIN_GAP * s.length, n = s.supports.length;
  if ((k === 0 && s.left === 'fixed') || (k === n - 1 && s.right === 'fixed')) return [s.supports[k], s.supports[k]];
  return [k === 0 ? 0 : s.supports[k - 1] + gap, k === n - 1 ? s.length : s.supports[k + 1] - gap];
}

/** The same beam at another length: supports and point loads keep their proportions. */
export function stretch(s: BeamState, length: number): BeamState {
  const f = length / s.length;
  return { ...s, length, supports: s.supports.map(x => x * f), points: s.points.map(p => ({ ...p, x: p.x * f })) };
}
