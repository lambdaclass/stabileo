import { modelStore } from '../../store/model.svelte';
import { CUT_TOL, splitAtNodes } from '../edit/cut-members';
import { setWallOpenings, wallStorey } from '../building/wall-on-plan';
import { editCirculationWhy } from '../building/element-edits';
import type { JointFinding, P3 } from './find';

type End = 'nodeI' | 'nodeJ';
export type StairChoice = 'join' | 'asLoads';
export interface JointFixReport { fixed: string[]; failed: Array<{ key: string; reason: string }> }

const p3 = (n: { x: number; y: number; z?: number }): P3 => ({ x: n.x, y: n.y, z: n.z ?? 0 });
const sub = (a: P3, b: P3): P3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: P3, b: P3) => a.x * b.x + a.y * b.y + a.z * b.z;
const len = (a: P3) => Math.hypot(a.x, a.y, a.z);

/** The node at `p`, made when none is within the cut tolerance. */
function nodeAt(p: P3): number {
  for (const [id, n] of modelStore.nodes) if (Math.hypot(n.x - p.x, n.y - p.y, (n.z ?? 0) - p.z) <= CUT_TOL) return id;
  return modelStore.addNode(p.x, p.y, p.z);
}

/** The members on the line a member had when found: itself, or the pieces a cut before this one left of it. */
function onLine(line: [P3, P3]): number[] {
  const [a, b] = line, ab = sub(b, a), L2 = dot(ab, ab);
  const on = (p: P3) => { const t = dot(sub(p, a), ab) / L2; return t > -1e-6 && t < 1 + 1e-6 && len(sub(p, { x: a.x + ab.x * t, y: a.y + ab.y * t, z: a.z + ab.z * t })) <= CUT_TOL; };
  const out: number[] = [];
  for (const e of modelStore.elements.values()) {
    const i = modelStore.nodes.get(e.nodeI), j = modelStore.nodes.get(e.nodeJ);
    if (i && j && on(p3(i)) && on(p3(j))) out.push(e.id);
  }
  return out;
}

/** Member `id`'s end `end` moved to node `to`, its axis kept where it was drawn by an offset there. */
function reattach(id: number, end: End, to: number, drawn: P3): void {
  const e = modelStore.elements.get(id)!;
  const n = modelStore.nodes.get(to)!;
  const here = { x: drawn.x - n.x, y: drawn.y - n.y, z: drawn.z - (n.z ?? 0) };
  const g = e.offset?.frame === 'global' ? e.offset : undefined;
  const keep = (end === 'nodeI' ? g?.j : g?.i) ?? { x: 0, y: 0, z: 0 };
  const i = end === 'nodeI' ? here : keep, j = end === 'nodeI' ? keep : here;
  const any = [i, j].some((v) => Math.hypot(v.x, v.y, v.z) > 1e-9);
  const from = e[end];
  modelStore.updateElement(id, { [end]: to, offset: any ? { frame: 'global', i, j } : undefined } as never);
  const used = [...modelStore.elements.values()].some((x) => x.nodeI === from || x.nodeJ === from)
    || [...modelStore.quads.values(), ...modelStore.plates.values()].some((s) => s.nodes.includes(from))
    || [...modelStore.supports.values()].some((s) => s.nodeId === from);
  if (!used && modelStore.nodes.has(from)) modelStore.removeNode(from);
}

const wallNodes = (gid: number) => {
  const g = modelStore.model.groups.get(gid);
  const out = new Set<number>();
  for (const q of g?.members.quads ?? []) for (const n of modelStore.quads.get(q)?.nodes ?? []) out.add(n);
  for (const q of g?.members.plates ?? []) for (const n of modelStore.plates.get(q)?.nodes ?? []) out.add(n);
  return out;
};

/**
 * The given joints made, as one undo step: stairs joined to their slab or put as loads, members
 * moved onto a node of the wall where they reach it (the wall meshed again through it), free ends
 * framed into the member they stop at, crossings and passed nodes cut. Each is found again on the
 * model as it stands when its turn comes, so the order they were found in does not matter; one
 * that cannot be made is said with why, and the rest are made.
 */
export function fixJoints(findings: readonly JointFinding[], stairs: ReadonlyMap<string, StairChoice> = new Map()): JointFixReport {
  const report: JointFixReport = { fixed: [], failed: [] };
  const todo = findings.filter((f) => !f.blocked);
  for (const f of findings) if (f.blocked) report.failed.push({ key: f.key, reason: f.blocked });
  const order = ['stairOnSlab', 'barToWall', 'freeEnd', 'barsCross', 'nodeOnBar'] as const;
  modelStore.batch(() => {
    for (const kind of order) {
      const list = todo.filter((f) => f.kind === kind);
      if (kind === 'barToWall') { wallFixes(list, report); continue; }
      for (const f of list) {
        const why = fixOne(f, stairs.get(f.key) ?? 'join');
        if (why) report.failed.push({ key: f.key, reason: why }); else report.fixed.push(f.key);
      }
    }
  });
  return report;
}

function fixOne(f: JointFinding, stair: StairChoice): string | null {
  const x = f.fix;
  if (x.kind === 'stairOnSlab') {
    const g = modelStore.model.groups.get(x.group);
    const material = modelStore.quads.get(g?.members.quads?.[0] ?? -1)?.materialId ?? 1;
    const r = editCirculationWhy(x.group, stair === 'join' ? { joined: true } : { asLoads: true }, material);
    return 'id' in r ? null : r.refused === 'transfer' ? 'building.elements.refused.stairTransfer' : 'joints.failed.gone';
  }
  if (x.kind === 'nodeOnBar') {
    const nodes = x.nodes.filter((n) => modelStore.nodes.has(n));
    const bars = onLine(x.line);
    if (!nodes.length || !bars.length) return 'joints.failed.gone';
    const r = splitAtNodes(bars, nodes);
    return r.cut.length ? null : r.variableNotCut ? 'joints.failed.variable' : 'joints.failed.cut';
  }
  if (x.kind === 'barsCross') {
    const bars = [...new Set([...onLine(x.lines[0]), ...onLine(x.lines[1])])];
    if (bars.length < 2) return 'joints.failed.gone';
    const node = nodeAt(x.point);
    const r = splitAtNodes(bars, [node]);
    if (!r.cut.length) {
      if (![...modelStore.elements.values()].some((e) => e.nodeI === node || e.nodeJ === node)) modelStore.removeNode(node);
      return r.variableNotCut ? 'joints.failed.variable' : 'joints.failed.cut';
    }
    return null;
  }
  if (x.kind === 'freeEnd') {
    const e = modelStore.elements.get(x.element);
    if (!e || e[x.end] !== x.node) return 'joints.failed.gone';
    if (x.toEnd !== undefined) {
      if (!modelStore.nodes.has(x.toEnd)) return 'joints.failed.gone';
      reattach(x.element, x.end, x.toEnd, x.drawn);
      return null;
    }
    const bars = onLine(x.line);
    if (!bars.length) return 'joints.failed.gone';
    const node = nodeAt(x.foot);
    const r = splitAtNodes(bars, [node]);
    const held = [...modelStore.elements.values()].some((m) => m.id !== x.element && (m.nodeI === node || m.nodeJ === node));
    if (!r.cut.length && !held) { modelStore.removeNode(node); return r.variableNotCut ? 'joints.failed.variable' : 'joints.failed.cut'; }
    reattach(x.element, x.end, node, x.drawn);
    return null;
  }
  return 'joints.failed.gone';
}

/** Members moved onto the walls they reach, the walls meshed again once each through all of theirs; walls that will not mesh go back as they were, with their members. */
function wallFixes(list: readonly JointFinding[], report: JointFixReport): void {
  // Findings sharing a wall are made together: one mesh of each wall takes every member put on it.
  const groups: JointFinding[][] = [];
  const of = new Map<number, JointFinding[]>();
  for (const f of list) {
    if (f.fix.kind !== 'barToWall') continue;
    const joined = [...new Set(f.fix.walls.map((w) => of.get(w)).filter((g): g is JointFinding[] => !!g))];
    const g = joined[0] ?? [];
    if (!joined.length) groups.push(g);
    for (const other of joined.slice(1)) { g.push(...other); groups.splice(groups.indexOf(other), 1); }
    g.push(f);
    for (const x of g) if (x.fix.kind === 'barToWall') for (const w of x.fix.walls) of.set(w, g);
  }
  for (const fs of groups) {
    const before = modelStore.snapshot();
    const targets: Array<{ f: JointFinding; node: number }> = [];
    const walls = new Set<number>();
    for (const f of fs) {
      const x = f.fix;
      if (x.kind !== 'barToWall') continue;
      const e = modelStore.elements.get(x.element);
      if (!e || e[x.end] !== x.node || x.walls.some((w) => !wallStorey(w))) { report.failed.push({ key: f.key, reason: 'joints.failed.gone' }); continue; }
      const node = len(sub(x.point, p3(modelStore.nodes.get(x.node)!))) <= CUT_TOL ? x.node : nodeAt(x.point);
      if (node !== x.node) reattach(x.element, x.end, node, x.drawn);
      targets.push({ f, node });
      for (const w of x.walls) walls.add(w);
    }
    if (!targets.length) continue;
    let ok = true;
    const meshed = new Set<number>();
    for (const gid of walls) {
      const w = wallStorey(gid)!;
      const g = modelStore.model.groups.get(gid)!;
      const openings = ((g.data as { openings?: [] } | undefined)?.openings ?? []);
      let made: ReturnType<typeof setWallOpenings>;
      try { made = setWallOpenings(gid, openings, w.mesh, undefined, true); } catch { made = 'mesh'; }
      if (typeof made !== 'number') { ok = false; break; }
      for (const n of wallNodes(made)) meshed.add(n);
    }
    if (!ok || targets.some((t) => !meshed.has(t.node))) {
      modelStore.restore(before);
      for (const t of targets) report.failed.push({ key: t.f.key, reason: 'joints.failed.wallMesh' });
      continue;
    }
    for (const t of targets) report.fixed.push(t.f.key);
  }
}
