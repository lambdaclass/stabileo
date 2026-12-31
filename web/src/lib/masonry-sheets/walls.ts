/** The masonry walls of a building, storey by storey: their panels, tie columns and beams, and the forces each load case leaves at their base. */
import { wallDemands, type DemandInput } from '../rc-sheets/demands';
import type { WallDemand } from '../rc-sheets/wall-row';
import { extractForcesAtStation } from '../engine/station-forces';
import type { AnalysisResults3D } from '../engine/types-3d';

export interface TieAt { elementId: number; /** Along the wall's axis from its start, m. */ s: number; b: number; h: number; low: 'i' | 'j' }
export interface MasonryWall {
  key: string; groupId: number; name: string; level?: string;
  z: number; h: number; t: number;
  /** Between the ends of its shells, and with the halves of its end tie columns outside them, m. */
  axis: number; L: number;
  plan: { x1: number; y1: number; x2: number; y2: number }; direction: 'x' | 'y';
  storey: number;
  columns: TieAt[]; beam?: { b: number; h: number };
  /** The wall it stands on, by key. */
  below?: string;
  /** Held at both ends, by a tie column or a wall across it. */
  held?: boolean;
  openings: number;
}
/** At a wall's base, kN and kN·m: axial load down, shear and moment in its plane, with their signs in one case. */
export interface BaseForces { n: number; v: number; m: number; /** Bending across the wall, kN·m/m. */ across: number; /** Down each tie column. */ columns: number[] }

const TOUCH = 0.03;
const zOf = (p: { z?: number }) => p.z ?? 0;

function geometry(d: WallDemand, m: DemandInput): Omit<MasonryWall, 'storey' | 'below' | 'key' | 'groupId'> | null {
  if (!d.plan || d.z === undefined) return null;
  const { x1, y1, x2, y2 } = d.plan, axis = Math.hypot(x2 - x1, y2 - y1);
  if (!(axis > 0)) return null;
  const u = [(x2 - x1) / axis, (y2 - y1) / axis] as const, z = d.z, h = d.unsupported ?? d.height;
  const place = (p: { x: number; y: number }) => ({ s: (p.x - x1) * u[0] + (p.y - y1) * u[1], off: Math.abs((p.x - x1) * -u[1] + (p.y - y1) * u[0]) });
  const columns: TieAt[] = [];
  let beam: MasonryWall['beam'];
  for (const e of m.elements.values()) {
    const a = m.nodes.get(e.nodeI), b = m.nodes.get(e.nodeJ), sec = m.sections.get(e.sectionId);
    if (!a || !b || !sec?.b || !sec.h) continue;
    const pa = place(a), pb = place(b);
    if (Math.max(pa.off, pb.off) > TOUCH || Math.min(pa.s, pb.s) < -TOUCH || Math.max(pa.s, pb.s) > axis + TOUCH) continue;
    if (Math.abs(pa.s - pb.s) < TOUCH) {
      const low = zOf(a) <= zOf(b) ? 'i' : 'j';
      if (Math.abs(Math.min(zOf(a), zOf(b)) - z) < TOUCH) columns.push({ elementId: e.id, s: pa.s, b: sec.b, h: sec.h, low });
    } else if (Math.abs(zOf(a) - (z + h)) < TOUCH && Math.abs(zOf(b) - (z + h)) < TOUCH) beam ??= { b: sec.b, h: sec.h };
  }
  columns.sort((p, q) => p.s - q.s);
  const atStart = columns[0] && columns[0].s < TOUCH ? columns[0].h / 2 : 0, last = columns[columns.length - 1];
  const atEnd = last && last.s > axis - TOUCH ? last.h / 2 : 0;
  return {
    name: d.name, ...(d.level ? { level: d.level } : {}), z, h, t: d.thickness, axis, L: axis + atStart + atEnd, plan: d.plan,
    direction: Math.abs(u[0]) >= Math.abs(u[1]) ? 'x' : 'y', columns, ...(beam ? { beam } : {}), openings: d.openings?.length ?? 0,
  };
}

/** How much of its length a wall shares, in plan, with one it could stand on, m. */
function shared(a: MasonryWall, b: MasonryWall): number {
  if (a.direction !== b.direction) return 0;
  const p = a.plan, u = [(p.x2 - p.x1) / a.axis, (p.y2 - p.y1) / a.axis] as const;
  const at = (x: number, y: number) => ({ s: (x - p.x1) * u[0] + (y - p.y1) * u[1], off: Math.abs((x - p.x1) * -u[1] + (y - p.y1) * u[0]) });
  const c = at(b.plan.x1, b.plan.y1), d = at(b.plan.x2, b.plan.y2);
  if (Math.max(c.off, d.off) > 0.1) return 0;
  return Math.max(0, Math.min(a.axis, Math.max(c.s, d.s)) - Math.max(0, Math.min(c.s, d.s)));
}

/** Whether each end of a wall has a tie column or another wall of its storey standing across it, as high as it is. */
export function heldAtEnds(w: Pick<MasonryWall, 'plan' | 'axis' | 'columns' | 'storey' | 'z' | 'h'>, all: readonly Pick<MasonryWall, 'plan' | 'axis' | 'storey' | 'z' | 'h'>[]): boolean {
  const { x1, y1, x2, y2 } = w.plan, ux = (x2 - x1) / w.axis, uy = (y2 - y1) / w.axis;
  return ([[x1, y1, 0], [x2, y2, w.axis]] as const).every(([x, y, s]) => w.columns.some((c) => Math.abs(c.s - s) < TOUCH) || all.some((o) => {
    if (o.storey !== w.storey || o.z + o.h < w.z + w.h - TOUCH) return false;
    const vx = (o.plan.x2 - o.plan.x1) / o.axis, vy = (o.plan.y2 - o.plan.y1) / o.axis;
    if (Math.abs(ux * vy - uy * vx) < 0.5) return false;
    const dx = x - o.plan.x1, dy = y - o.plan.y1, along = dx * vx + dy * vy;
    return Math.abs(dx * vy - dy * vx) < TOUCH && along > -TOUCH && along < o.axis + TOUCH;
  }));
}

export interface WallReading { wall: MasonryWall; demand: WallDemand }

/** The walls with their forces in each of the input's sets. A pier over a sill is the wall of its storey's base, not another. */
type Group = DemandInput['groups'][number];

/** The groups with the pieces of one straight wall read as that wall: the plates end where another wall meets them, the wall does not, and each piece keeps the whole wall's openings. Pieces with openings of their own stay apart. */
export function joinedInLine(groups: readonly Group[], shells: DemandInput['shells']): Group[] {
  const read = groups.map((g) => {
    const own = [...(g.quads ?? []).map((id) => shells.quads?.get(id)), ...(g.plates ?? []).map((id) => shells.plates?.get(id))].filter((x) => !!x);
    const nodes = new Set(own.flatMap((x) => x.nodes)), at = [...nodes].map((id) => shells.nodes.get(id)).filter((x) => !!x);
    const zs = at.map(zOf);
    return { nodes, at, t: own[0]?.thickness, openings: JSON.stringify(g.openings ?? []), lo: Math.min(...zs), hi: Math.max(...zs) };
  });
  const root = groups.map((_, i) => i), find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
  const meet = (i: number, j: number): boolean => {
    const a = read[i]!, b = read[j]!;
    if (a.t === undefined || a.t !== b.t || a.openings !== b.openings || Math.abs(a.lo - b.lo) > TOUCH || Math.abs(a.hi - b.hi) > TOUCH) return false;
    const edge = [...a.nodes].filter((id) => b.nodes.has(id)).map((id) => shells.nodes.get(id)!);
    const e = edge[0];
    if (!e || edge.some((p) => Math.hypot(p.x - e.x, p.y - e.y) > TOUCH) || Math.max(...edge.map(zOf)) - Math.min(...edge.map(zOf)) < TOUCH) return false;
    const far = (at: typeof a.at) => at.reduce((m, p) => (Math.hypot(p.x - e.x, p.y - e.y) > Math.hypot(m.x - e.x, m.y - e.y) ? p : m));
    const p = far(a.at), q = far(b.at), px = p.x - e.x, py = p.y - e.y, qx = q.x - e.x, qy = q.y - e.y;
    const lp = Math.hypot(px, py), lq = Math.hypot(qx, qy);
    return lp > TOUCH && lq > TOUCH && px * qx + py * qy < 0 && Math.abs(px * qy - py * qx) < 0.01 * lp * lq;
  };
  for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) if (find(i) !== find(j) && meet(i, j)) {
    const a = find(i), b = find(j), first = groups[a]!.id < groups[b]!.id ? a : b;
    root[first === a ? b : a] = first;
  }
  return groups.flatMap((g, i) => {
    if (find(i) !== i) return [];
    const all = groups.filter((_, k) => find(k) === i);
    if (all.length === 1) return [g];
    return [{ ...g, quads: all.flatMap((x) => x.quads ?? []), plates: all.flatMap((x) => x.plates ?? []) }];
  });
}

export function readMasonryWalls(input: DemandInput): WallReading[] {
  const found = wallDemands(input).filter((d) => !d.segment || d.segment.cut === 0).flatMap((d) => {
    const g = geometry(d, input), groupId = Number(d.key.split(':')[1]);
    return g ? [{ demand: d, wall: { ...g, key: d.key, groupId, storey: 1 } as MasonryWall }] : [];
  });
  const levels = [...new Set(found.map((f) => Math.round(f.wall.z * 20) / 20))].sort((a, b) => a - b);
  for (const f of found) f.wall.storey = levels.indexOf(Math.round(f.wall.z * 20) / 20) + 1;
  const all = found.map((f) => f.wall);
  for (const f of found) {
    f.wall.held = heldAtEnds(f.wall, all);
    let best = 0;
    for (const o of found) {
      if (o === f || Math.abs(o.wall.z + o.wall.h - f.wall.z) > 0.6 || o.wall.storey === f.wall.storey) continue;
      const s = shared(f.wall, o.wall);
      if (s > best + 1e-6) { best = s; f.wall.below = o.wall.key; }
    }
  }
  return found.sort((a, b) => a.wall.storey - b.wall.storey || a.wall.name.localeCompare(b.wall.name, undefined, { numeric: true }));
}

export const storeysOf = (walls: readonly Pick<MasonryWall, 'storey'>[]): number => Math.max(0, ...walls.map((w) => w.storey));

/** Longest distance between tie columns, m; the whole wall with fewer than two. */
export function longestPanel(w: Pick<MasonryWall, 'columns' | 'axis'>): number {
  const s = w.columns.map((c) => c.s);
  return s.length < 2 ? w.axis : Math.max(...s.slice(1).map((x, i) => x - s[i]!));
}

const memberForces = new WeakMap<AnalysisResults3D, Map<number, AnalysisResults3D['elementForces'][number]>>();
function forcesOf(result: AnalysisResults3D) {
  let m = memberForces.get(result);
  if (!m) memberForces.set(result, (m = new Map(result.elementForces.map((f) => [f.elementId, f]))));
  return m;
}

type Axes = (elementId: number) => { ex: readonly number[]; ey: readonly number[]; ez: readonly number[] } | null;

/** The base of a wall in one set: its shells and its tie columns together, about the middle of its axis. */
export function baseForces({ wall, demand }: WallReading, set: string, result: AnalysisResults3D, axesOf: Axes): BaseForces | null {
  const c = demand.combos.find((x) => x.combo === set);
  if (!c?.global) return null;
  const { x1, y1, x2, y2 } = wall.plan, ux = (x2 - x1) / wall.axis, uy = (y2 - y1) / wall.axis, g = c.global;
  let n = g.n, v = -(g.vx * ux + g.vy * uy), m = g.mx * uy - g.my * ux - g.n * (((x1 + x2) / 2) * ux + ((y1 + y2) / 2) * uy);
  const columns: number[] = [];
  for (const col of wall.columns) {
    const ef = forcesOf(result).get(col.elementId);
    if (!ef) return null;
    const s = extractForcesAtStation(ef, col.low === 'i' ? 0 : 1), down = -s.n, ax = axesOf(col.elementId);
    columns.push(down);
    n += down;
    m += down * (col.s - wall.axis / 2);
    if (ax) v += (col.low === 'i' ? -1 : 1) * (s.vy * (ax.ey[0]! * ux + ax.ey[1]! * uy) + s.vz * (ax.ez[0]! * ux + ax.ez[1]! * uy));
  }
  return { n, v, m, across: c.muV, columns };
}
