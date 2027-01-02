import type { Level } from '../../model/grid';
import { dot, length, sub, unit, type Vec3 } from '../solids';
import { placeJoint } from './solids';
import { extentOf, FALLS, sizeOf, type Joint, type NetworkData, type Run, type Section, type System } from './types';

export type NewId = (prefix: string) => string;
export interface Spot { levelId: string; x: number; y: number; h: number }
type Plan = { x: number; y: number };

const r4 = (v: number) => Math.round(v * 1e4) / 1e4 + 0;
const runsAt = (net: NetworkData, joint: string): Run[] => net.runs.filter((r) => r.a === joint || r.b === joint);
const placed = (net: NetworkData, levels: readonly Level[]) => new Map(net.joints.map((j) => [j.id, placeJoint(j, levels)]));
/** The height a point has over a level, from its height in the building. */
export const over = (levels: readonly Level[], levelId: string, z: number): number => r4(z - (levels.find((l) => l.id === levelId)?.z ?? 0));

/**
 * What of a system a tap on the plan of a level takes hold of: one of its points, or a place along one of
 * its runs. Where several stand one over the other, the one nearest the height `z`; a riser is taken at it.
 */
export function grab(net: NetworkData, levels: readonly Level[], systemId: string, p: Plan, reach: number, zone: { z0: number; z1: number }, z: number): { joint: string } | { run: string; at: Vec3 } | null {
  const at = placed(net, levels), mine = net.runs.filter((r) => r.systemId === systemId && at.has(r.a) && at.has(r.b)), inZone = (v: number) => v > zone.z0 - 1e-6 && v < zone.z1 + 1e-6;
  const upright = (r: Run) => Math.hypot(at.get(r.a)![0] - at.get(r.b)![0], at.get(r.a)![1] - at.get(r.b)![1]) < 1e-3;
  const points: Array<{ d: number; off: number; hit: { joint: string } | { run: string; at: Vec3 } }> = [], lines: typeof points = [];
  const take = (list: typeof points, q: Vec3, hit: (typeof points)[number]['hit'], more = 0) => { const d = Math.hypot(q[0] - p.x, q[1] - p.y); if (d <= reach && inZone(q[2])) list.push({ d, off: Math.abs(q[2] - z) + more, hit }); };
  for (const id of new Set(mine.flatMap((r) => [r.a, r.b]))) take(points, at.get(id)!, { joint: id });
  for (const r of mine) {
    const a = at.get(r.a)!, b = at.get(r.b)!;
    if (upright(r)) { const v = Math.max(Math.min(a[2], b[2]), Math.min(Math.max(a[2], b[2]), z)), q: Vec3 = [a[0], a[1], v]; take(points, q, { run: r.id, at: q }, 0.05); continue; }
    const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (dx * dx + dy * dy))), q: Vec3 = [a[0] + dx * k, a[1] + dy * k, a[2] + (b[2] - a[2]) * k];
    take(lines, q, { run: r.id, at: q });
  }
  const best = (list: typeof points) => list.sort((m, n) => (Math.abs(m.d - n.d) > 1e-3 ? m.d - n.d : m.off - n.off))[0]?.hit ?? null;
  return best(points) ?? best(lines);
}

/** Opens a run at a place along it: two runs and the point between them, from which another can leave. The point goes up and down with the level stated. */
export function splitRun(net: NetworkData, levels: readonly Level[], runId: string, at: Vec3, id: NewId, levelId: string = net.joints.find((j) => j.id === net.runs.find((r) => r.id === runId)!.a)!.levelId): { net: NetworkData; joint: string } {
  const [x, y, z] = at, joint: Joint = { id: id('j'), levelId, x: r4(x), y: r4(y), h: over(levels, levelId, z) };
  return { joint: joint.id, net: { ...net, joints: [...net.joints, joint], runs: net.runs.flatMap((r) => (r.id === runId ? [{ ...r, b: joint.id }, { ...r, id: id('t'), a: joint.id }] : [r])) } };
}

export function addJoint(net: NetworkData, s: Spot, id: NewId): { net: NetworkData; joint: string } {
  const { x, y, h } = s, joint: Joint = { id: id('j'), levelId: s.levelId, x: r4(x), y: r4(y), h: r4(h) };
  return { net: { ...net, joints: [...net.joints, joint] }, joint: joint.id };
}

/** Joins two points, unless they are one or are joined already. */
export function joinJoints(net: NetworkData, systemId: string, a: string, b: string, id: NewId, size?: Section): NetworkData {
  if (a === b || net.runs.some((r) => r.systemId === systemId && ((r.a === a && r.b === b) || (r.a === b && r.b === a)))) return net;
  return { ...net, runs: [...net.runs, { id: id('t'), systemId, a, b, ...(size ? { size } : {}) }] };
}

/** How high the next point is when drawn from another: as high, or lower by the fall of what runs by its own weight. */
export function heightAlong(system: System, from: Vec3, to: Plan): number {
  return FALLS.has(system.service) ? from[2] - (system.fall ?? 0) * Math.hypot(to.x - from[0], to.y - from[1]) : from[2];
}

/**
 * One stretch drawn from a point to a place on the plan. Where the two are at other heights a riser
 * closes the difference at the far end, which is how a branch comes down to a main or up to a fixture.
 */
export function drawTo(net: NetworkData, levels: readonly Level[], systemId: string, from: string, to: { spot: Plan & { levelId: string } } | { joint: string }, id: NewId, size?: Section): { net: NetworkData; joint: string } {
  const system = net.systems.find((s) => s.id === systemId)!, a = placeJoint(net.joints.find((j) => j.id === from)!, levels);
  if ('spot' in to) {
    if (Math.hypot(to.spot.x - a[0], to.spot.y - a[1]) < 1e-3) return { net, joint: from };
    const made = addJoint(net, { ...to.spot, h: over(levels, to.spot.levelId, heightAlong(system, a, to.spot)) }, id);
    return { net: joinJoints(made.net, systemId, from, made.joint, id, size), joint: made.joint };
  }
  const target = net.joints.find((j) => j.id === to.joint)!, b = placeJoint(target, levels), z = heightAlong(system, a, { x: b[0], y: b[1] });
  const flat = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (Math.abs(z - b[2]) < 0.005 || flat < 1e-3 || (FALLS.has(system.service) && b[2] < a[2] && (a[2] - b[2]) / flat < 0.1)) return { net: joinJoints(net, systemId, from, to.joint, id, size), joint: to.joint };
  const corner = addJoint(net, { levelId: target.levelId, x: b[0], y: b[1], h: over(levels, target.levelId, z) }, id);
  return { net: joinJoints(joinJoints(corner.net, systemId, from, corner.joint, id, size), systemId, corner.joint, to.joint, id, size), joint: to.joint };
}

/** Goes straight up or down from a point, to a height over a level. */
export function riseTo(net: NetworkData, levels: readonly Level[], systemId: string, from: string, levelId: string, h: number, id: NewId, size?: Section): { net: NetworkData; joint: string } {
  const a = placeJoint(net.joints.find((j) => j.id === from)!, levels), z = (levels.find((l) => l.id === levelId)?.z ?? 0) + h;
  if (Math.abs(z - a[2]) < 1e-3) return { net, joint: from };
  const made = addJoint(net, { levelId, x: a[0], y: a[1], h }, id);
  return { net: joinJoints(made.net, systemId, from, made.joint, id, size), joint: made.joint };
}

/** Drops points nothing reaches, and makes one run of two in line that a branch no longer parts. */
export function tidy(net: NetworkData, levels: readonly Level[], keep: ReadonlySet<string> = new Set()): NetworkData {
  let { runs } = net;
  const at = placed(net, levels), sized = (r: Run) => { const e = extentOf(sizeOf(r, net.systems.find((s) => s.id === r.systemId)!)); return `${r.systemId}|${e.w}|${e.h}|${'d' in sizeOf(r, net.systems.find((s) => s.id === r.systemId)!)}`; };
  for (const j of net.joints) {
    const here = runs.filter((r) => r.a === j.id || r.b === j.id);
    if (here.length !== 2 || keep.has(j.id) || sized(here[0]!) !== sized(here[1]!)) continue;
    const [p, q] = here as [Run, Run], farP = p.a === j.id ? p.b : p.a, farQ = q.a === j.id ? q.b : q.a, o = at.get(j.id)!;
    if (farP === farQ || dot(unit(sub(at.get(farP)!, o)), unit(sub(at.get(farQ)!, o))) > -1 + 1e-7) continue;
    runs = runs.filter((r) => r !== q).map((r) => (r === p ? { ...p, a: farP, b: farQ } : r));
  }
  const used = new Set(runs.flatMap((r) => [r.a, r.b]));
  return { ...net, runs, joints: net.joints.filter((j) => used.has(j.id) || keep.has(j.id)) };
}

export function removeRuns(net: NetworkData, levels: readonly Level[], ids: ReadonlySet<string>): NetworkData {
  return tidy({ ...net, runs: net.runs.filter((r) => !ids.has(r.id)) }, levels);
}

/** Carries a run sideways or up with its two points; what else meets there stretches after it. */
export function moveRuns(net: NetworkData, ids: ReadonlySet<string>, by: Vec3): NetworkData {
  const mine = new Set(net.runs.filter((r) => ids.has(r.id)).flatMap((r) => [r.a, r.b]));
  const joints = new Set(mine);
  const at = new Map(net.joints.map((j) => [j.id, j])), [dx, dy, dz] = by;
  if (dx || dy) for (let grew = true; grew;) {
    grew = false;
    for (const r of net.runs) for (const [p, q] of [[r.a, r.b], [r.b, r.a]] as const) {
      const a = at.get(p), b = at.get(q);
      if (a && b && joints.has(p) && !joints.has(q) && Math.hypot(a.x - b.x, a.y - b.y) < 1e-3) { joints.add(q); grew = true; }
    }
  }
  return { ...net, joints: net.joints.map((j) => { const { x, y, h } = j; return joints.has(j.id) ? { ...j, x: r4(x + dx), y: r4(y + dy), h: mine.has(j.id) ? r4(h + dz) : h } : j; }) };
}

/** Everything joined to a run, through any number of points. */
export function connected(net: NetworkData, runId: string): Set<string> {
  const out = new Set<string>(), next = [runId];
  while (next.length) { const id = next.pop()!; if (out.has(id)) continue; out.add(id); const r = net.runs.find((x) => x.id === id); if (r) for (const j of [r.a, r.b]) for (const o of runsAt(net, j)) if (!out.has(o.id)) next.push(o.id); }
  return out;
}

export const runLength = (net: NetworkData, levels: readonly Level[], r: Run): number => { const a = net.joints.find((j) => j.id === r.a), b = net.joints.find((j) => j.id === r.b); return a && b ? length(sub(placeJoint(b, levels), placeJoint(a, levels))) : 0; };

/** The runs that stand on one level, on others in place of theirs. What reaches a riser there joins it. */
export function copyRuns(net: NetworkData, levels: readonly Level[], from: string, targets: readonly string[], id: NewId): { net: NetworkData; n: number } {
  const on = new Map(net.joints.map((j) => [j.id, j.levelId])), within = (level: string) => net.runs.filter((r) => on.get(r.a) === level && on.get(r.b) === level), own = within(from), joints = new Map(net.joints.map((j) => [j.id, j]));
  let out = removeRuns(net, levels, new Set(targets.flatMap((t) => within(t).map((r) => r.id)))), n = 0;
  for (const levelId of targets) {
    const made = new Map<string, string>();
    const standing = (key: string, systemId: string): string => {
      if (made.has(key)) return made.get(key)!;
      const j = joints.get(key)!, p = placeJoint({ ...j, levelId }, levels), at = placed(out, levels), mine = out.runs.filter((r) => r.systemId === systemId), near = (q: Vec3) => length(sub(q, p)) < 2e-3;
      let joint = mine.flatMap((r) => [r.a, r.b]).find((k) => near(at.get(k)!));
      if (!joint) {
        const through = mine.find((r) => { const a = at.get(r.a)!, v = sub(at.get(r.b)!, a), l = length(v); if (l < 1e-6) return false; const s = dot(sub(p, a), v) / l; return s > 1e-3 && s < l - 1e-3 && near([a[0] + (v[0] * s) / l, a[1] + (v[1] * s) / l, a[2] + (v[2] * s) / l]); });
        const r = through ? splitRun(out, levels, through.id, p, id, levelId) : addJoint(out, { levelId, x: j.x, y: j.y, h: j.h }, id);
        out = r.net; joint = r.joint;
      }
      made.set(key, joint);
      return joint;
    };
    for (const r of own) { const a = standing(r.a, r.systemId), b = standing(r.b, r.systemId), before = out; out = joinJoints(out, r.systemId, a, b, id, r.size); if (out !== before) n++; }
  }
  return { net: out, n };
}
