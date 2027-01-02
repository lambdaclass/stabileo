import { add, dot, sub, type Bounds, type Vec3 } from '../solids';

/** A plane that hides what is on one side of it: `n` looks at what stays. */
export interface Cut { id: number; p: Vec3; n: Vec3 }

const scaled = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
/** How far inside what stays a point is, m; negative where it is hidden. */
export const inside = (c: Pick<Cut, 'p' | 'n'>, q: Vec3): number => dot(sub(q, c.p), c.n);
export const kept = (cuts: readonly Cut[], q: Vec3, play = 1e-4): boolean => cuts.every((c) => inside(c, q) >= -play);

/** The way a cut is moved along: out of the eye for one that stands, up for one that lies. */
export const wayOf = (c: Pick<Cut, 'n'>): Vec3 => { const first = Math.abs(c.n[2]) > 0.5 ? c.n[2] : Math.abs(c.n[0]) >= Math.abs(c.n[1]) ? c.n[0] : c.n[1]; return first < 0 ? scaled(c.n, -1) : c.n; };
/** Where a cut stands along its way, and from where to where it meets the building. */
export function spanOf(c: Pick<Cut, 'p' | 'n'>, b: Bounds): { at: number; from: number; to: number } {
  const w = wayOf(c), ends = Array.from({ length: 8 }, (_, i): number => dot([i & 1 ? b.max[0] : b.min[0], i & 2 ? b.max[1] : b.min[1], i & 4 ? b.max[2] : b.min[2]], w));
  return { at: dot(c.p, w), from: Math.min(...ends), to: Math.max(...ends) };
}
export const moved = (c: Cut, at: number): Cut => { const w = wayOf(c); return { ...c, p: add(c.p, scaled(w, at - dot(c.p, w))) }; };
export const turned = (c: Cut): Cut => ({ ...c, n: scaled(c.n, -1) });

export type CutWay = 'level' | 'long' | 'cross';
/** A cut through a place, by its way; what is above it goes, or what is between it and the eye. */
export function cutBy(way: CutWay, at: Vec3, b: Bounds, eye: Vec3): Omit<Cut, 'id'> {
  if (way === 'level') return { p: at, n: [0, 0, -1] };
  const alongX = b.max[0] - b.min[0] >= b.max[1] - b.min[1], n: Vec3 = (way === 'long') === alongX ? [0, 1, 0] : [1, 0, 0];
  return { p: at, n: dot(sub(eye, at), n) > 0 ? scaled(n, -1) : n };
}
