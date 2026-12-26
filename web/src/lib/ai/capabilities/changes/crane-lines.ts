import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { columnParts } from './columns';
import { roofParts } from './roofs';
import { type Data, entries, idOf, nodeMap } from './snap';

/** One column of a frame: its chords across the shed when it is latticed, one line when it is not. */
export interface CraneColumn { u: number[]; v: number; z0: number; top: number; members: number[]; lacing: number[] }
/** A line of columns along the shed; `end` −1 or 1 at its two walls, 0 between two spans. */
export interface CraneLine { at: number; end: -1 | 0 | 1; columns: CraneColumn[] }
export interface CraneShed { across: 'x' | 'y'; frames: number[]; lines: CraneLine[] }

const SAME_M = 0.05;
export const LATTICE_WIDTH_M = 2;

/** Across the shed is the way its trusses or rafters run. */
function acrossOf(snap: Json, data: Data, at: string): 'x' | 'y' {
  if (data.across === 'x' || data.across === 'y') return data.across;
  if (data.across !== undefined) throw new AiActionError(`${at}.across must be x or y: the way the frames span`);
  const { trusses, rafters } = roofParts(snap, true), roof = new Set([...trusses.flat(), ...rafters]), nodes = nodeMap(snap);
  let x = 0, y = 0;
  for (const [id, e] of entries(snap, 'elements')) {
    if (!roof.has(id)) continue;
    const a = nodes.get(idOf(e.nodeI))!, b = nodes.get(idOf(e.nodeJ))!;
    x += Math.abs(a[0] - b[0]);
    y += Math.abs(a[1] - b[1]);
  }
  if (x === y) throw new AiActionError(`${at}: the model has no roof trusses or rafters to tell which way its frames span; give across: "x" or "y"`);
  return x > y ? 'x' : 'y';
}

/** The frames of a shed and the lines of columns every one of them has: posts of the gables are in two frames only and are not among them. */
export function craneLines(snap: Json, data: Data, at: string): CraneShed {
  const across = acrossOf(snap, data, at), k = across === 'x' ? 0 : 1, nodes = nodeMap(snap), parts = columnParts(snap, true);
  interface Post { u: number; v: number; z0: number; z1: number; members: number[]; lattice: boolean }
  const posts: Post[] = [];
  for (const [id, e] of entries(snap, 'elements')) {
    if (!parts.all.has(id) || parts.lacing.has(id)) continue;
    const a = nodes.get(idOf(e.nodeI))!, b = nodes.get(idOf(e.nodeJ))!, z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
    const p = posts.find((q) => Math.abs(q.u - a[k]) < SAME_M && Math.abs(q.v - a[1 - k]!) < SAME_M);
    if (p) { p.z0 = Math.min(p.z0, z0); p.z1 = Math.max(p.z1, z1); p.members.push(id); p.lattice ||= parts.chords.has(id); }
    else posts.push({ u: a[k], v: a[1 - k]!, z0, z1, members: [id], lattice: parts.chords.has(id) });
  }
  const columns: CraneColumn[] = [];
  for (const p of posts.sort((a, b) => a.v - b.v || a.u - b.u)) {
    const last = columns.at(-1);
    if (last && p.lattice && Math.abs(last.v - p.v) < SAME_M && p.u - last.u.at(-1)! <= LATTICE_WIDTH_M && posts.some((q) => q.lattice && q.v === last.v && q.u === last.u.at(-1))) {
      last.u.push(p.u);
      last.z0 = Math.min(last.z0, p.z0);
      last.top = Math.max(last.top, p.z1);
      last.members.push(...p.members);
    } else columns.push({ u: [p.u], v: p.v, z0: p.z0, top: p.z1, members: [...p.members], lacing: [] });
  }
  const columnOf = new Map(columns.flatMap((c) => c.members.map((id) => [id, c] as const))), nodeOf = new Map<number, CraneColumn>();
  for (const [id, e] of entries(snap, 'elements')) { const c = columnOf.get(id); if (c) nodeOf.set(idOf(e.nodeI), c).set(idOf(e.nodeJ), c); }
  for (const [id, e] of entries(snap, 'elements')) {
    const c = parts.lacing.has(id) ? nodeOf.get(idOf(e.nodeI)) ?? nodeOf.get(idOf(e.nodeJ)) : undefined;
    if (c) { c.lacing.push(id); c.members.push(id); }
  }

  const middle = (c: CraneColumn) => (c.u[0]! + c.u.at(-1)!) / 2, all: CraneLine[] = [];
  for (const c of columns) {
    const line = all.find((l) => l.columns[0]!.u.length === c.u.length && l.columns[0]!.u.every((u, i) => Math.abs(u - c.u[i]!) < SAME_M));
    if (line) line.columns.push(c);
    else all.push({ at: middle(c), end: 0, columns: [c] });
  }
  const most = Math.max(0, ...all.map((l) => l.columns.length));
  let lines = all.filter((l) => l.columns.length === most).sort((a, b) => a.at - b.at);
  if (data.between !== undefined) {
    const pair = data.between as number[];
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((n) => typeof n === 'number' && Number.isFinite(n))) throw new AiActionError(`${at}.between must be [a, b]: where across the shed the two column lines are, m`);
    const near = pair.map((x) => lines.reduce((best, l) => (Math.abs(l.at - x) < Math.abs(best.at - x) ? l : best), lines[0]!)).sort((a, b) => a.at - b.at);
    if (!near[0] || near[0] === near[1] || near.some((l, i) => Math.abs(l.at - [...pair].sort((a, b) => a - b)[i]!) > LATTICE_WIDTH_M)) throw new AiActionError(`${at}.between: there are column lines at ${across} = ${lines.map((l) => l.at.toFixed(2)).join(', ')} m`);
    const walls = [lines[0], lines.at(-1)];
    lines = near.map((l, i) => ({ ...l, end: walls.includes(l) ? (i ? 1 : -1) : 0 }));
  } else lines = lines.map((l, i) => ({ ...l, end: i === 0 ? -1 : i === lines.length - 1 ? 1 : 0 }));
  if (lines.length < 2 || most < 2) throw new AiActionError(`${at}: a crane needs two lines of columns with at least two frames, and the model has ${lines.length} with ${most}`);
  const frames = lines[0]!.columns.map((c) => c.v);
  if (lines.some((l) => l.columns.some((c, i) => Math.abs(c.v - frames[i]!) > SAME_M))) throw new AiActionError(`${at}: the two column lines do not stand at the same frames; give between: [a, b] with two that do`);
  return { across, frames, lines };
}
