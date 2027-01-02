import type { Side } from './punching-moment';

export interface PlanPoint { x: number; y: number }

const TURN = 2 * Math.PI;
const forward = (a: number) => ((a % TURN) + TURN) % TURN;
const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx;

const ON = 1e-6;

/** The sweep an opening covers seen from the column's centre, as where it starts and how wide it is, radians. The whole turn where the centre lies within it. */
export function sweepOf(opening: readonly PlanPoint[]): { from: number; width: number } | null {
  const n = opening.length;
  if (n < 3) return null;
  const through = opening.findIndex((a, i) => {
    const b = opening[(i + 1) % n]!, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
    const t = l > 0 ? Math.max(0, Math.min(1, -(a.x * dx + a.y * dy) / (l * l))) : 0;
    return Math.hypot(a.x + t * dx, a.y + t * dy) < ON;
  });
  const order = (through < 0 ? [...opening] : Array.from({ length: n }, (_, k) => opening[(through + 1 + k) % n]!)).filter((p) => Math.hypot(p.x, p.y) >= ON);
  if (order.length < 2) return null;
  const turn = (a: PlanPoint, b: PlanPoint) => Math.atan2(cross(a.x, a.y, b.x, b.y), a.x * b.x + a.y * b.y);
  let at = 0, low = 0, high = 0;
  for (let i = 1; i < order.length; i++) { at += turn(order[i - 1]!, order[i]!); low = Math.min(low, at); high = Math.max(high, at); }
  if (through < 0 && Math.abs(at + turn(order.at(-1)!, order[0]!)) > Math.PI) return { from: 0, width: TURN };
  return { from: Math.atan2(order[0]!.y, order[0]!.x) + low, width: Math.min(TURN, high - low) };
}

/** The parts of a critical section's sides outside the straight lines from the column's centre tangent to each opening, the openings about that centre, m. */
export function sidesOutside(sides: readonly Side[], openings: ReadonlyArray<readonly PlanPoint[]>): Side[] {
  let left = [...sides];
  for (const opening of openings) {
    const sweep = sweepOf(opening);
    if (!sweep) continue;
    left = left.flatMap((s) => {
      const dx = s.x1 - s.x0, dy = s.y1 - s.y0;
      const cuts = [0, 1];
      for (const angle of [sweep.from, sweep.from + sweep.width]) {
        const ux = Math.cos(angle), uy = Math.sin(angle), across = cross(ux, uy, dx, dy);
        if (Math.abs(across) < 1e-12) continue;
        const t = -cross(ux, uy, s.x0, s.y0) / across;
        if (t > 1e-9 && t < 1 - 1e-9 && (s.x0 + dx * t) * ux + (s.y0 + dy * t) * uy > 0) cuts.push(t);
      }
      cuts.sort((a, b) => a - b);
      const point = (t: number) => ({ x: s.x0 + dx * t, y: s.y0 + dy * t });
      return cuts.slice(1).flatMap((end, i) => {
        const start = cuts[i]!, middle = point((start + end) / 2);
        if (end - start < 1e-9 || forward(Math.atan2(middle.y, middle.x) - sweep.from) <= sweep.width) return [];
        const a = point(start), b = point(end);
        return [{ x0: a.x, y0: a.y, x1: b.x, y1: b.y }];
      });
    });
  }
  return left;
}
