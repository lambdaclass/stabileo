import { add, dot, type Vec3 } from '../solids';

export const EYE = 1.65;
const STEP = 0.45, DROP = 0.9, BODY = 0.3, PACE = 1.6, RUN = 4.5;

export interface Walker { /** The feet, m. */ at: Vec3; /** Which way it looks: round from +x, and up, radians. */ turn: number; tilt: number }
export interface Steps { ahead: number; side: number; fast: boolean }
/** What there is around: the height of what is stood on under a place, looking down from `from`; and the face met going one way, looking back. */
export interface Around { floor: (q: Vec3, from: number) => number | null; wall: (q: Vec3, way: Vec3, reach: number) => Vec3 | null }

export const lookOf = (w: Walker): Vec3 => [Math.cos(w.turn) * Math.cos(w.tilt), Math.sin(w.turn) * Math.cos(w.tilt), Math.sin(w.tilt)];
export const turnedBy = (w: Walker, dx: number, dy: number): Walker => ({ ...w, turn: w.turn - dx, tilt: Math.min(1.4, Math.max(-1.4, w.tilt - dy)) });

/** One moment of walking: along walls instead of through them, up and down steps, and level over what is deeper than a step. */
export function walked(w: Walker, s: Steps, seconds: number, around: Around): Walker {
  const size = Math.hypot(s.ahead, s.side);
  if (size < 1e-6) return w;
  const far = (s.fast ? RUN : PACE) * seconds * Math.min(1, size), c = Math.cos(w.turn), q = Math.sin(w.turn);
  let move: Vec3 = [((c * s.ahead + q * s.side) / size) * far, ((q * s.ahead - c * s.side) / size) * far, 0];
  for (let i = 0; i < 3; i++) {
    const L = Math.hypot(move[0], move[1]);
    if (L < 1e-9) return w;
    const n = around.wall(add(w.at, [0, 0, STEP + 0.5]), [move[0] / L, move[1] / L, 0], L + BODY);
    if (!n) break;
    const flat = Math.hypot(n[0], n[1]);
    if (flat < 0.2 || i === 2) return w;
    const k = dot(move, [n[0] / flat, n[1] / flat, 0]);
    move = [move[0] - (k * n[0]) / flat, move[1] - (k * n[1]) / flat, 0];
  }
  const at = add(w.at, move), z = around.floor(at, w.at[2] + STEP);
  return { ...w, at: z !== null && w.at[2] - z <= DROP ? [at[0], at[1], z] : at };
}
/** The next storey up or down from where the feet are, or three metres of air where there is none. */
export function storey(w: Walker, levels: readonly number[], up: boolean): Walker {
  const sorted = [...levels].sort((a, b) => a - b), z = up ? sorted.find((l) => l > w.at[2] + 0.3) : sorted.reverse().find((l) => l < w.at[2] - 0.3);
  return { ...w, at: [w.at[0], w.at[1], z ?? w.at[2] + (up ? 3 : -3)] };
}
