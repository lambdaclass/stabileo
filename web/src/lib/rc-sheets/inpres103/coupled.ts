import { COUPLED, couplingAxial } from '../../codes/inpres103/wall';
import { OVERSTRENGTH_103 } from '../../codes/inpres103/basis';
import type { LintelDemand, WallDemand, WallRow } from '../wall-row';
import { wallStrength } from './section';
import type { CoupledPlace103, FrameCases103 } from './types';
import { verticalBars103 } from './wall';
import { alongWall, wallsBelow, type Placed103 } from './walls';

/** A storey of a line of piers: each over the pier of the same place at its foot, and the lintels between two of them. */
export interface CoupledStorey { piers: Array<WallDemand | undefined>; lintels: Array<{ demand: LintelDemand; left: number; right: number }>; length: number }
export interface CoupledWalls { storeys: CoupledStorey[] }

/** The walls that doors split from their foot up into piers that lintels join. */
export function coupledWalls103(walls: readonly WallDemand[]): CoupledWalls[] {
  const below = wallsBelow(walls), groups = new Map<string, WallDemand[]>();
  for (const d of walls) if (d.segment?.cut === 0 && d.plan) groups.set(d.segment.of, [...(groups.get(d.segment.of) ?? []), d]);
  const sorted = (of: string) => [...groups.get(of)!].sort((p, q) => p.segment!.index - q.segment!.index);
  const storeyOf = (of: string, at: Array<WallDemand | undefined>): CoupledStorey => {
    const own = sorted(of), first = own.find((d) => d.lintels?.length), doors = [...new Set((first?.openings ?? []).filter((o) => o.z0 <= 1e-3).map((o) => o.u0))].sort((p, q) => p - q);
    const lintels = (first?.lintels ?? []).flatMap((demand) => {
      const j = demand.box.z0 <= 1e-3 ? doors.indexOf(demand.box.u0) : -1, left = j < 0 ? -1 : at.findIndex((d) => d && d === own[j]), right = j < 0 ? -1 : at.findIndex((d) => d && d === own[j + 1]);
      return left >= 0 && right >= 0 ? [{ demand, left, right }] : [];
    });
    return { piers: at, lintels, length: first?.storey?.length ?? 0 };
  };
  return [...groups.keys()].flatMap((of) => {
    const base = sorted(of);
    if (base.length < 2 || base.some((d) => below.has(d.key))) return [];
    const storeys = [storeyOf(of, base)];
    for (let now: Array<WallDemand | undefined> = base; ;) {
      const next = now.map((d) => (d ? walls.find((w) => w.segment?.cut === 0 && below.get(w.key)?.includes(d.key)) : undefined)), over = next.find(Boolean)?.segment?.of;
      if (!over || next.filter((d) => d?.segment?.of === over).length < 2) break;
      now = next.map((d) => (d?.segment?.of === over ? d : undefined));
      storeys.push(storeyOf(over, now));
    }
    return storeys.some((s) => s.lintels.length) ? [{ storeys }] : [];
  });
}

export interface CoupledInput {
  walls: CoupledWalls; cases: FrameCases103; places: ReadonlyMap<string, Placed103>;
  /** Vob of each lintel as designed, kN, by its key. */
  over: (key: string) => number;
  /** A pier of the lowest storey as designed, with its cover and materials. */
  row: (key: string) => { row: WallRow; cover: number; mat: { fc: number; fy: number } } | undefined;
}

/**
 * What the piers of a coupled wall, as designed, and the lintels over them, at their overstrength,
 * ask of every storey: φow of the whole and each pier's part of it, whichever way the earthquake
 * pushes. Nothing where they are coupled too little to work together.
 */
export function coupledPlaces103(o: CoupledInput): Map<string, CoupledPlace103> {
  const out = new Map<string, CoupledPlace103>(), foot = o.walls.storeys[0]!, piers = foot.piers.map((d) => d!), read = piers.map((d) => o.row(d.key));
  const alone = new Map(o.cases.walls.map((d) => [d.key, new Map(d.combos.map((k) => [k.combo, k.global] as const))] as const));
  const at = (d: WallDemand, name: string) => { const g = alone.get(d.key)?.get(name); return g ? alongWall(d.plan!, g) : { m: NaN, v: NaN, n: NaN }; };
  const p0 = piers[0]!.plan!, l = Math.hypot(p0.x2 - p0.x1, p0.y2 - p0.y1) || 1, u = [(p0.x2 - p0.x1) / l, (p0.y2 - p0.y1) / l] as const;
  const raw = piers.map((d) => ((d.plan!.x1 + d.plan!.x2) / 2) * u[0] + ((d.plan!.y1 + d.plan!.y2) / 2) * u[1]), area = piers.map((d) => d.length * d.thickness), mid = raw.reduce((t, s, k) => t + s * area[k]!, 0) / area.reduce((t, a) => t + a, 0), s = raw.map((x) => x - mid);
  const me = Math.max(0, ...o.cases.quakes.map((q) => Math.abs(piers.reduce((t, d, k) => { const g = at(d, q.name); return t + g.m - g.n * s[k]!; }, 0)) * q.factor));
  if (!(me > 1e-6) || read.some((r) => !r)) return out;
  const pairs = new Map<string, { left: number; right: number; v: number[] }>();
  for (const st of o.walls.storeys) for (const x of st.lintels) { const key = `${x.left}:${x.right}`, has = pairs.get(key) ?? { left: x.left, right: x.right, v: [] }; has.v.push(o.over(x.demand.key)); pairs.set(key, has); }
  const push = piers.map(() => 0);
  for (const x of pairs.values()) { const t = couplingAxial(x.v); push[x.left]! -= t; push[x.right]! += t; }
  const dead = piers.map((d) => o.cases.dead.reduce((t, name) => t + at(d, name).n, 0)), couple = Math.abs(push.reduce((t, p, k) => t + p * s[k]!, 0));
  const ways = [1, -1].map((w) => {
    const mo = piers.map((d, k) => { const r = read[k]!; return OVERSTRENGTH_103 * wallStrength(d.length, d.thickness, verticalBars103(d, r.cover, r.row.adopted), r.mat, dead[k]! + w * push[k]!).mn; }), sum = mo.reduce((t, x) => t + x, 0);
    return { phi: (sum + couple) / me, degree: couple / Math.max(sum + couple, 1e-9), parts: mo.map((x) => (sum > 0 ? x / sum : 1 / mo.length)) };
  });
  const degree = Math.min(...ways.map((x) => x.degree)), phi = Math.max(...ways.map((x) => x.phi));
  if (degree < COUPLED.least || !Number.isFinite(phi)) return out;
  for (const st of o.walls.storeys) {
    const v = st.piers.reduce((t, d) => t + (d ? o.places.get(d.key)?.quake.v ?? 0 : 0), 0);
    st.piers.forEach((d, k) => { if (d) out.set(d.key, { phi, degree, v, part: Math.max(...ways.map((x) => (x.phi * x.parts[k]!) / phi)), ...(degree > COUPLED.most ? { whole: st.length } : {}) }); });
  }
  return out;
}

const ROUNDS = 4, SETTLED = 0.005;

/** The coupled walls of a building with their lowest piers designed until what they ask of each other settles. */
export function settleCoupled103(o: Omit<CoupledInput, 'walls' | 'row'> & { walls: readonly WallDemand[]; skip: (key: string) => boolean; design: (d: WallDemand, places: ReadonlyMap<string, CoupledPlace103>) => NonNullable<ReturnType<CoupledInput['row']>> }): Map<string, CoupledPlace103> {
  const out = new Map<string, CoupledPlace103>();
  for (const walls of coupledWalls103(o.walls)) {
    const piers = walls.storeys[0]!.piers.map((d) => d!);
    if (piers.some((d) => o.skip(d.key))) continue;
    let now = new Map<string, CoupledPlace103>();
    for (let round = 0; round < ROUNDS; round++) {
      const rows = new Map(piers.map((d) => [d.key, o.design(d, now)] as const)), next = coupledPlaces103({ ...o, walls, row: (k) => rows.get(k) });
      const still = piers.every((d) => { const a = now.get(d.key), b = next.get(d.key); return (!a && !b) || (!!a && !!b && Math.abs(a.phi * a.part - b.phi * b.part) <= SETTLED * b.phi * b.part); });
      now = next;
      if (still) break;
    }
    for (const [k, p] of now) out.set(k, p);
  }
  return out;
}
