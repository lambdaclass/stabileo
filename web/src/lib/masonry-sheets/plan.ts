/** The walls of one storey in plan, to a scale that fits a box: each wall's outline, its tie columns and its name. */
import type { MasonryWall } from './walls';

export interface PlanWall { key: string; name: string; outline: Array<[number, number]>; ties: Array<Array<[number, number]>>; label: { x: number; y: number; angle: number } }
export interface MasonryPlan { width: number; height: number; scale: number; walls: PlanWall[] }

export function masonryPlan(walls: readonly MasonryWall[], width: number, tallest: number, pad = 22): MasonryPlan | null {
  if (!walls.length) return null;
  const xs = walls.flatMap((w) => [w.plan.x1, w.plan.x2]), ys = walls.flatMap((w) => [w.plan.y1, w.plan.y2]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const scale = Math.min((width - 2 * pad) / Math.max(x1 - x0, 0.5), (tallest - 2 * pad) / Math.max(y1 - y0, 0.5));
  const height = (y1 - y0) * scale + 2 * pad, off = (width - (x1 - x0) * scale) / 2;
  const at = (x: number, y: number): [number, number] => [off + (x - x0) * scale, pad + (y1 - y) * scale];
  return {
    width, height, scale,
    walls: walls.map((w) => {
      const { x1: ax, y1: ay, x2: bx, y2: by } = w.plan, u = [(bx - ax) / w.axis, (by - ay) / w.axis] as const, n = [-u[1], u[0]] as const;
      const box = (s0: number, s1: number, t: number): Array<[number, number]> => ([[s0, 1], [s1, 1], [s1, -1], [s0, -1]] as const).map(([s, k]) => at(ax + u[0] * s + (n[0] * k * t) / 2, ay + u[1] * s + (n[1] * k * t) / 2));
      const stops = [0, ...w.columns.map((c) => c.s).sort((p, q) => p - q), w.axis];
      const gap = stops.slice(1).reduce((best, s, i) => (s - stops[i]! > best[1] - best[0] + 1e-6 ? [stops[i]!, s] as const : best), [0, 0] as readonly [number, number]);
      const mid = (gap[0] + gap[1]) / 2, [mx, my] = at(ax + u[0] * mid, ay + u[1] * mid), clear = (w.t * scale) / 2 + 9, upright = Math.abs(u[1]) > Math.abs(u[0]);
      return { key: w.key, name: w.name.split(' · ')[0]!, outline: box(0, w.axis, w.t), ties: w.columns.map((c) => box(c.s - c.h / 2, c.s + c.h / 2, c.b)), label: { x: upright ? mx - clear : mx, y: upright ? my : my - clear, angle: upright ? -90 : 0 } };
    }),
  };
}
