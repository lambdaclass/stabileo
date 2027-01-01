/**
 * The storeys of one wall: recognition makes a wall of each storey, so the storey above is the wall
 * whose base stands on this one's top along the same line in plan. Its verticals lap into that one.
 */
import type { WallDemand } from './wall-row';

const TOL = 0.05;

type Placed = Pick<WallDemand, 'key' | 'plan' | 'height' | 'z'>;
type Pt = [number, number];

const near = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < TOL;

function sameLine(p: NonNullable<WallDemand['plan']>, q: NonNullable<WallDemand['plan']>): boolean {
  const p1: Pt = [p.x1, p.y1], p2: Pt = [p.x2, p.y2], q1: Pt = [q.x1, q.y1], q2: Pt = [q.x2, q.y2];
  return (near(p1, q1) && near(p2, q2)) || (near(p1, q2) && near(p2, q1));
}

/** Each wall's storey below and above, by key; a wall with neither is left out. */
export function wallStacks(walls: readonly Placed[]): Map<string, { below?: string; above?: string }> {
  const out = new Map<string, { below?: string; above?: string }>();
  for (const lo of walls) {
    if (!lo.plan || lo.z === undefined) continue;
    const top = lo.z + lo.height;
    const up = walls.find((w) => w !== lo && !!w.plan && w.z !== undefined && Math.abs(w.z - top) < TOL && sameLine(lo.plan!, w.plan));
    if (!up) continue;
    out.set(lo.key, { ...out.get(lo.key), above: up.key });
    out.set(up.key, { ...out.get(up.key), below: lo.key });
  }
  return out;
}

/** Each wall storey's place in its whole wall (E.060 21.9.5.3, 21.9.7.4): its base over the lowest one's, the storeys below, and `plastic`, how far up the lowest storey may yield. */
export function wallPlaces<W extends Placed>(walls: readonly W[], plastic: (base: W) => number, stacks = wallStacks(walls)): Map<string, { above: number; storey: number; plastic: number }> {
  const byKey = new Map(walls.map((w) => [w.key, w] as const)), out = new Map<string, { above: number; storey: number; plastic: number }>();
  for (const w of walls) {
    const seen = new Set([w.key]);
    let base = w, storey = 0;
    for (let k = stacks.get(w.key)?.below; k !== undefined && !seen.has(k); k = stacks.get(k)?.below) { seen.add(k); base = byKey.get(k) ?? base; storey++; }
    out.set(w.key, { above: Math.max(0, (w.z ?? 0) - (base.z ?? 0)), storey, plastic: plastic(base) });
  }
  return out;
}

/** The height of the whole wall each storey belongs to, from the lowest storey's base to the highest one's top, by key. */
export function wallHeights(walls: readonly Placed[], stacks = wallStacks(walls)): Map<string, number> {
  const byKey = new Map(walls.map((w) => [w.key, w] as const));
  const end = (from: Placed, dir: 'below' | 'above') => {
    const seen = new Set([from.key]);
    let w = from;
    for (let next = stacks.get(w.key)?.[dir]; next !== undefined && !seen.has(next); next = stacks.get(w.key)?.[dir]) {
      seen.add(next);
      w = byKey.get(next) ?? w;
    }
    return w;
  };
  const out = new Map<string, number>();
  for (const w of walls) {
    const lo = end(w, 'below'), hi = end(w, 'above');
    out.set(w.key, lo.z !== undefined && hi.z !== undefined ? hi.z + hi.height - lo.z : w.height);
  }
  return out;
}
