import type { WallDemand, WallRow } from '../wall-row';
import type { CriticalWall103, FrameCases103, WallPlace103, WallShare103 } from './types';

const TOL = 0.05;
/** Bases closer than this in height are one level of the building, m. */
const LEVEL = 1.5;
/** The cases that bend a wall's foot at least this share of the one that bends it most speak of its shear too. */
const SPEAKS = 0.7;

type Plan = NonNullable<WallDemand['plan']>;
export type Placed103 = Omit<WallPlace103, 'critical' | 'coupled' | 'axis'> & { /** The storeys whose feet are its critical sections, itself where it is one. */ feet: string[] };

/** The top of a wall's storey: a pier beside a door is as tall as its door, and its storey goes on over it. */
const topOf = (d: WallDemand): number => (d.z ?? 0) + (d.segment ? d.unsupported ?? d.height : d.height);

function overlap(p: Plan, q: Plan): boolean {
  const l = Math.hypot(q.x2 - q.x1, q.y2 - q.y1), m = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
  if (l < 1e-6 || m < 1e-6) return false;
  const u = [(q.x2 - q.x1) / l, (q.y2 - q.y1) / l] as const;
  const at = (x: number, y: number) => ({ s: (x - q.x1) * u[0] + (y - q.y1) * u[1], off: Math.abs((x - q.x1) * -u[1] + (y - q.y1) * u[0]) });
  const a = at(p.x1, p.y1), b = at(p.x2, p.y2);
  return a.off < TOL && b.off < TOL && Math.min(l, Math.max(a.s, b.s)) - Math.max(0, Math.min(a.s, b.s)) > 0.5 * Math.min(l, m);
}

/** The walls each one stands on, a storey down along its line, whole or left by openings; a pier over a sill stands on none. */
export function wallsBelow(walls: readonly WallDemand[]): Map<string, string[]> {
  const whole = walls.filter((d) => d.plan && d.z !== undefined && !d.segment?.cut), out = new Map<string, string[]>();
  for (const up of whole) {
    const under = whole.filter((lo) => lo !== up && Math.abs(topOf(lo) - up.z!) < TOL && overlap(lo.plan!, up.plan!));
    if (under.length) out.set(up.key, under.map((x) => x.key));
  }
  return out;
}

/** A wall's own actions of a cut's resultant about the plan's origin: along it, about its middle. */
export function alongWall(p: Plan, g: { n: number; mx: number; my: number; vx: number; vy: number }): { m: number; v: number; n: number } {
  const l = Math.hypot(p.x2 - p.x1, p.y2 - p.y1) || 1, ux = (p.x2 - p.x1) / l, uy = (p.y2 - p.y1) / l, cx = (p.x1 + p.x2) / 2, cy = (p.y1 + p.y2) / 2;
  return { m: -g.mx * uy + g.my * ux + g.n * (ux * cx + uy * cy), v: g.vx * ux + g.vy * uy, n: g.n };
}

const levelsOf = (zs: readonly number[]): number => { let count = 0, last = -Infinity; for (const z of [...zs].sort((a, b) => a - b)) if (z - last > LEVEL) { count++; last = z; } return count; };

const reachOf = (key: string, next: ReadonlyMap<string, string[]>): Set<string> => { const seen = new Set([key]); for (const k of seen) for (const n of next.get(k) ?? []) seen.add(n); return seen; };
function stacking(walls: readonly WallDemand[]) {
  const below = wallsBelow(walls), above = new Map<string, string[]>();
  for (const [up, list] of below) for (const lo of list) above.set(lo, [...(above.get(lo) ?? []), up]);
  return { below, above, byKey: new Map(walls.map((d) => [d.key, d] as const)), standing: walls.filter((d) => !d.segment?.cut && !below.has(d.key)) };
}

/** What the walls take of each case, the columns inside them (`inside`, by key) with them. */
export function wallShares103(walls: readonly WallDemand[], cases: FrameCases103 | undefined, inside: ReadonlySet<string> = new Set()): WallShare103[] {
  if (!cases) return [];
  const { above, byKey, standing } = stacking(walls), feet = standing.map((d) => d.z ?? 0), columns = cases.columns.filter((d) => inside.has(d.key) && d.plan && feet.some((z) => Math.abs(z - d.plan!.z) < TOL));
  const tall = standing.map((d) => Math.max(...[...reachOf(d.key, above)].map((k) => topOf(byKey.get(k)!))) - (d.z ?? 0));
  return cases.quakes.map((q) => {
    const push = Math.hypot(...q.push);
    if (!(push > 0)) return { share: 0, height: 0 };
    const along = (g: { vx: number; vy: number } | undefined) => (g ? (g.vx * q.push[0] + g.vy * q.push[1]) / push : 0);
    const own = standing.map((d, i) => ({ h: tall[i]!, v: along(cases.walls.find((w) => w.key === d.key)?.combos.find((k) => k.combo === q.name)?.global) })).sort((a, b) => b.h - a.h);
    const all = own.reduce((t, w) => t + w.v, 0), more = columns.reduce((t, d) => t + along(d.cases.find((k) => k.combo === q.name)?.base), 0);
    let sum = 0;
    const height = own.find((w) => (sum += w.v) >= all / 2 - 1e-9)?.h ?? 0;
    return { share: Math.min(1, Math.max(0, (all + more) / push)), height };
  });
}

/** Every storey of every wall in its system: how high it stands over the critical section, and what the earthquake alone gives it there. */
export function wallPlaces103(walls: readonly WallDemand[], columnBases: readonly number[], cases: FrameCases103 | undefined, shares: readonly WallShare103[] = wallShares103(walls, cases)): Map<string, Placed103> {
  const out = new Map<string, Placed103>();
  if (!cases?.quakes.length) return out;
  const { byKey, below, above } = stacking(walls), reach = reachOf;
  const alone = new Map(cases.walls.map((d) => [d.key, new Map(d.combos.map((k) => [k.combo, k] as const))] as const));
  const read = (d: WallDemand, name: string) => { const g = alone.get(d.key)?.get(name)?.global; return g && d.plan ? alongWall(d.plan, g) : { m: NaN, v: NaN, n: NaN }; };
  const building = levelsOf([...walls.filter((d) => !d.segment?.cut).map((d) => d.z ?? 0), ...columnBases]);
  for (const d of walls) {
    if (!d.plan || d.z === undefined) continue;
    const parents = d.segment?.cut ? walls.filter((x) => !x.segment?.cut && (x.key === d.segment!.of || x.segment?.of === d.segment!.of)) : [d];
    if (!parents.length) continue;
    const down = new Set(parents.flatMap((p) => [...reach(p.key, below)])), feet = [...down].filter((k) => !below.has(k)).map((k) => byKey.get(k)!);
    const tower = new Set(feet.flatMap((f) => [...reach(f.key, above)])), foot = Math.min(...feet.map((f) => f.z!)), z = d.z;
    const stack = [...tower].map((k) => byKey.get(k)!), top = Math.max(...stack.map(topOf)), bases = stack.map((x) => x.z!);
    const bent = cases.quakes.map((q) => feet.reduce((t, f) => t + Math.abs(read(f, q.name).m), 0) * q.factor);
    const lead = bent.reduce((w, x, i) => (x > bent[w]! ? i : w), 0), main = cases.quakes.flatMap((_, i) => (bent[i]! >= SPEAKS * bent[lead]! ? [i] : []));
    const own = cases.quakes.map((q) => read(d, q.name)), sign = Math.sign(feet.reduce((t, f) => t + read(f, cases.quakes[lead]!.name).m, 0));
    const turned = Math.max(0, ...stack.map((x) => -sign * read(x, cases.quakes[lead]!.name).m)) * cases.quakes[lead]!.factor;
    out.set(d.key, {
      feet: feet.map((f) => f.key), building, storeys: d.segment?.cut ? 1 : levelsOf(bases), storey: levelsOf(bases.filter((b) => b <= z + TOL)),
      height: Math.max(top - foot, d.height), above: Math.max(0, z - foot), share: shares[lead]?.share ?? 1, head: bent[lead]! > 0 ? Math.min(1, turned / bent[lead]!) : 0,
      ...(d.segment?.cut ? { whole: { lw: Math.max(...parents.map((p) => p.storey?.length ?? p.length)) } } : {}),
      quake: { m: Math.abs(own[lead]!.m) * cases.quakes[lead]!.factor, v: Math.max(...main.map((i) => (bent[i]! > 0 ? bent[lead]! / bent[i]! : 1) * Math.abs(own[i]!.v) * cases.quakes[i]!.factor)) },
      gravity: Math.max(0, ...cases.gravities.map((g) => Math.abs(g.reduce((t, [name, k]) => t + k * read(d, name).v, 0)))),
    });
  }
  return out;
}

/** A storey's place with its critical section as designed, of its feet the one that asks most. */
export function placed103(p: Placed103, key: string, done: ReadonlyMap<string, WallRow>): WallPlace103 {
  const { feet, ...place } = p;
  if (feet.includes(key)) return place;
  const read = feet.flatMap((k): CriticalWall103[] => { const c = done.get(k)?.seismic?.capacity; return c ? [c] : []; });
  if (!read.length) return place;
  const most = (of: (c: CriticalWall103) => number) => Math.max(...read.map(of));
  return { ...place, critical: { phi: most((c) => c.phi), vu: most((c) => c.vu), mn: most((c) => c.mn), steel: most((c) => c.steel) } };
}
