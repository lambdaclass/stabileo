import { shellLocalAxes } from '../shell-results';
import type { FloorNode, FloorShellStress } from './run-floor-design';

/** A wall shell's stresses and moments turned from its own axes, which follow the corner it is numbered from, to `n` × up along the wall and up; the same object when they already are. */
export function stressAlongWall(stress: FloorShellStress, pts: readonly FloorNode[], n: { x: number; y: number }): FloorShellStress {
  const axes = shellLocalAxes(pts.length === 4 ? 'quad' : 'plate', pts.map((p) => ({ x: p.x, y: p.y, z: p.z ?? 0 }) as never));
  const l = Math.hypot(n.x, n.y);
  if (!axes || !(l > 0)) return stress;
  const { ex, ey } = axes, u = [-n.y / l, n.x / l];
  const a = ex[0]! * u[0]! + ex[1]! * u[1]!, b = ey[0]! * u[0]! + ey[1]! * u[1]!, c = ex[2]!, d = ey[2]!;
  if (Math.abs(a - 1) < 1e-9 && Math.abs(d - 1) < 1e-9) return stress;
  const turned = (x: number, y: number, xy: number) => [a * a * x + b * b * y + 2 * a * b * xy, c * c * x + d * d * y + 2 * c * d * xy, a * c * x + b * d * y + (a * d + b * c) * xy] as const;
  const [sigmaXx, sigmaYy, tauXy] = turned(stress.sigmaXx, stress.sigmaYy, stress.tauXy), [mx, my, mxy] = turned(stress.mx, stress.my, stress.mxy);
  return { ...stress, sigmaXx, sigmaYy, tauXy, mx, my, mxy, ...(stress.sets ? { sets: stress.sets.map((s) => { const m = turned(s.mx, s.my, s.mxy); return { mx: m[0], my: m[1], mxy: m[2] }; }) } : {}) };
}
