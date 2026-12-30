/** What a flight's ends bear on, read from the model: the beam or the wall that crosses its run there. */
import type { StairBearing } from './stair-figure';
import type { StairDemand } from './stair-row';

type P3 = { x: number; y: number; z: number };
export interface BearingBeam { a: P3; b: P3; width: number; depth: number }
export interface BearingWall { points: readonly P3[]; thickness: number }

const REACH = 0.45, LEVEL = 0.6;

/** Where the line `a`–`b` crosses the run through `p` along `d`, measured along it, m; null when it runs along the flight or passes to a side. */
function crossing(p: P3, d: { x: number; y: number }, half: number, a: P3, b: P3): number | null {
  const l = Math.hypot(b.x - a.x, b.y - a.y);
  if (l < 1e-6) return null;
  const u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l }, sin = d.x * u.y - d.y * u.x;
  if (Math.abs(sin) < 0.8) return null;
  const w = { x: a.x - p.x, y: a.y - p.y }, s = (w.x * u.y - w.y * u.x) / sin, t = (w.x * d.y - w.y * d.x) / sin;
  return t >= -half && t <= l + half ? s : null;
}

export function stairBearings(d: Pick<StairDemand, 'place' | 'spec'>, run: number, rise: number, beams: readonly BearingBeam[], walls: readonly BearingWall[]): { foot?: StairBearing; head?: StairBearing } {
  const p = d.place;
  if (!p) return {};
  const half = d.spec.width / 2;
  const at = (s: number, z: number, out: 1 | -1): StairBearing | undefined => {
    const o = { x: p.x + p.dir.x * s, y: p.y + p.dir.y * s, z };
    const near = (x: number | null) => x !== null && Math.abs(x) <= REACH;
    let best: { gap: number; is: StairBearing } | null = null;
    const offer = (gap: number, is: StairBearing) => { if (!best || gap < best.gap) best = { gap, is }; };
    const dir = { x: p.dir.x * out, y: p.dir.y * out };
    for (const b of beams) {
      if (Math.abs(b.a.z - b.b.z) > 0.05 || Math.abs((b.a.z + b.b.z) / 2 - z) > LEVEL) continue;
      const x = crossing(o, dir, half, b.a, b.b);
      if (near(x)) offer(Math.abs(x!), { kind: 'beam', b: b.width, h: b.depth });
    }
    for (const w of walls) {
      const zs = w.points.map((q) => q.z);
      if (Math.min(...zs) > z + 0.05 || Math.max(...zs) < z - 0.05) continue;
      for (let i = 0; i < w.points.length; i++) {
        const a = w.points[i]!, b = w.points[(i + 1) % w.points.length]!;
        if (Math.abs(a.z - b.z) > 0.05) continue;
        const x = crossing(o, dir, half, a, b);
        if (near(x)) { offer(Math.abs(x!) + 1e-3, { kind: 'wall', b: w.thickness, h: 0 }); break; }
      }
    }
    return (best as { gap: number; is: StairBearing } | null)?.is;
  };
  const foot = at(-d.spec.landingBottom, p.z, -1), head = at(run + d.spec.landingTop, p.z + rise, 1);
  return { ...(foot ? { foot } : {}), ...(head ? { head } : {}) };
}
