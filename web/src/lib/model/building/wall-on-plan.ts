import { loadNodeId, modelStore } from '../../store/model.svelte';
import { supportWallBase } from '../foundation/generate';
import type { Level } from '../grid';
import { meshWall, openingsFit, type WallOpening } from './build-on-grid';
import { declare, nextName } from './declare';
import { columnsAtLevel, nodeFinder, type Footprint, type P2, nodeZ } from './draw-on-plan';
import { editWallSystem, MASONRY_WALLS } from './wall-systems';
import type { WallMasonry } from './masonry-units';
import { onAfterPlateMeshes, onConformedShells } from '../../store/physical-plates';
import { plateSurfaceOf } from '../physical/plate';

export interface WallOnPlan {
  a: P2; b: P2; thickness: number;
  levels: readonly Level[]; levelFrom: string; levelTo: string;
  materialId: number; meshSize: number; typology?: string;
  /** Its base held, when it starts on the lowest level. */
  fixBase?: boolean;
  /** Doors and windows, on every storey it spans, from its start (`wallStorey`). */
  openings?: WallOpening[];
  /** A masonry wall's units and mortar (`wall-systems.ts`). */
  masonry?: Partial<WallMasonry>;
}
/** `system`: why a masonry wall stayed as shells of the drawing's material (an infill or partition with nothing under it). */
export interface WallPlaced { created: number; shells: number; refused?: string; skipped?: number; groups: number[]; system?: string }

const RIGID_DOFS = [0, 1, 2, 3, 4, 5];

function inFootprint(f: Footprint, p: P2, tol = 0.01): boolean {
  const dx = p.x - f.center.x, dy = p.y - f.center.y;
  return Math.abs(dx * f.u.x + dy * f.u.y) <= f.b / 2 + tol && Math.abs(dx * f.v.x + dy * f.v.y) <= f.h / 2 + tol;
}

/** The column on level `z` whose footprint holds `p`, by its node. */
function columnAt(p: P2, z: number): number | null {
  for (const c of columnsAtLevel(z)) if (inFootprint(c.footprint, p)) return c.node;
  return null;
}

/**
 * Where a wall's end inside a column's footprint goes, the wall kept on its line: the column's node
 * when the line runs through it; else the foot of the column's axis on the line, tied to the column.
 * So a wall drawn flush with the columns' outer faces stays there and still carries with them.
 */
function endAtColumn(p: P2, dir: P2, z: number): P2 {
  const id = columnAt(p, z);
  if (id === null) return p;
  const n = modelStore.nodes.get(id)!;
  const s = (n.x - p.x) * dir.x + (n.y - p.y) * dir.y;
  const foot = { x: p.x + dir.x * s, y: p.y + dir.y * s };
  return Math.hypot(foot.x - n.x, foot.y - n.y) < 0.01 ? { x: n.x, y: n.y } : foot;
}

/** Tie the wall's edge node at `p`, `z` to the column whose footprint holds it there, unless it is the column's own node or held by a support. */
function tieToColumn(p: P2, z: number, nodeAt: (x: number, y: number, z: number) => number) {
  const column = columnAt(p, z);
  if (column === null) return;
  const c = modelStore.nodes.get(column)!;
  if (Math.hypot(c.x - p.x, c.y - p.y) < 0.01) return;
  const wall = nodeAt(p.x, p.y, z);
  if ([...modelStore.supports.values()].some((s) => s.nodeId === wall)) return;
  if (modelStore.constraints.some((k) => 'slaveNode' in k && k.slaveNode === wall)) return;
  modelStore.addConstraint({ type: 'rigidLink', masterNode: column, slaveNode: wall, dofs: RIGID_DOFS });
}

/** Mesh one storey of a wall from `a` to `b`; the shells, or why not. */
export function meshStorey(a: P2, b: P2, z0: number, z1: number, o: { thickness: number; materialId: number; meshSize: number; openings: readonly WallOpening[]; grid?: boolean }) {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  const t = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
  return meshWall((s, z) => [a.x + t.x * s, a.y + t.y * s, z], L, z0, z1, o.openings, { size: o.meshSize, materialId: o.materialId, thickness: o.thickness, ...(o.grid ? { grid: true } : {}) });
}

/** Tie a storey's four end corners to the columns they stand in; after the base is held, which needs no tie. */
export function tieEnds(a: P2, b: P2, z0: number, z1: number) {
  const nodeAt = nodeFinder();
  for (const p of [a, b]) for (const z of [z0, z1]) tieToColumn(p, z, nodeAt);
}

/** The walls standing from `z0` to `z1`, meshed, with their line. */
function storeyWalls(z0: number, z1: number): Array<{ gid: number; w: WallStorey }> {
  const out: Array<{ gid: number; w: WallStorey }> = [];
  for (const g of modelStore.model.groups.values()) {
    if ((g.data as { kind?: string } | undefined)?.kind !== 'wall') continue;
    const w = wallStorey(g.id);
    if (w && Math.abs(w.z0 - z0) < 1e-6 && Math.abs(w.z1 - z1) < 1e-6) out.push({ gid: g.id, w });
  }
  return out;
}

const dot = (p: P2, q: P2) => p.x * q.x + p.y * q.y;
const minus = (p: P2, q: P2): P2 => ({ x: p.x - q.x, y: p.y - q.y });
const along = (p: P2, u: P2, s: number): P2 => ({ x: p.x + u.x * s, y: p.y + u.y * s });
/** Walls that meet at less than this sine are taken as running on: no corner between them. */
const SQUARE_ENOUGH = 0.17;
const SNAP = 0.05;

/**
 * Where a wall's end `p` goes when it lies within another wall's thickness, the wall drawn by a
 * face, captured from the template or ending on the other's face: along its own line, onto the
 * other's axis, so the two share the corner's line of nodes. `out` points from the wall out
 * through this end. Also which end of the other wall moves there to close an L, or none (a T).
 */
function endAtWall(p: P2, out: P2, t: number, walls: ReadonlyArray<{ gid: number; w: WallStorey }>): { p: P2; meet?: { gid: number; end: 'a' | 'b' | null } } {
  for (const o of walls) {
    const L = o.w.length;
    if (L < 1e-6) continue;
    const e = { x: (o.w.b.x - o.w.a.x) / L, y: (o.w.b.y - o.w.a.y) / L }, n = { x: -e.y, y: e.x };
    const un = dot(out, n);
    if (Math.abs(un) < SQUARE_ENOUGH) continue;
    const off = dot(minus(p, o.w.a), n), s = dot(minus(p, o.w.a), e), half = o.w.thickness / 2;
    if (Math.abs(off) > half + SNAP || s < -half - t / 2 - SNAP || s > L + half + t / 2 + SNAP) continue;
    const x = along(p, out, -off / un), sx = dot(minus(x, o.w.a), e);
    const end = Math.abs(sx) <= t / 2 + SNAP ? 'a' : Math.abs(sx - L) <= t / 2 + SNAP ? 'b' : null;
    return { p: x, meet: { gid: o.gid, end } };
  }
  return { p };
}

/**
 * A wall drawn on the plan by its axis, from one level to another, one meshed panel per storey,
 * like the walls placed between axes: the columns and beams in its plane are cut to share its
 * mesh, an end flush with a column's face is tied to it, and on the lowest level its base is held.
 * Declared one physical wall per storey.
 */
export function placeWallOnPlan(d: WallOnPlan): WallPlaced {
  const lo = d.levels.find((l) => l.id === d.levelFrom), hi = d.levels.find((l) => l.id === d.levelTo);
  if (!lo || !hi || lo.z >= hi.z) return { created: 0, shells: 0, refused: 'levels', groups: [] };
  const lv = d.levels.filter((l) => l.z >= lo.z - 1e-9 && l.z <= hi.z + 1e-9).sort((p, q) => p.z - q.z);
  // Its start is the end of lower x, then lower y, as `wallStorey` reads it: openings are measured from there.
  const [s0, s1] = d.a.x > d.b.x + 1e-6 || (Math.abs(d.a.x - d.b.x) <= 1e-6 && d.a.y > d.b.y) ? [d.b, d.a] : [d.a, d.b];
  const L0 = Math.hypot(s1.x - s0.x, s1.y - s0.y);
  if (d.thickness < 0.01 || L0 < 0.1) return { created: 0, shells: 0, refused: 'size', groups: [] };
  const dir = { x: (s1.x - s0.x) / L0, y: (s1.y - s0.y) / L0 };
  const openings = d.openings ?? [];
  const lowest = Math.min(...d.levels.map((l) => l.z));
  const name = nextName('M');
  const out: WallPlaced = { created: 0, shells: 0, groups: [] };
  modelStore.batch(() => {
    for (let k = 0; k + 1 < lv.length; k++) {
      const z0 = lv[k]!.z, z1 = lv[k + 1]!.z;
      let a = endAtColumn(s0, dir, z0), b = endAtColumn(s1, dir, z0);
      // Its ends onto the axes of the walls they reach, and the ends of other walls that reach it onto its own axis.
      const others = storeyWalls(z0, z1);
      const back = { x: -dir.x, y: -dir.y };
      const atA = a === s0 ? endAtWall(a, back, d.thickness, others) : { p: a }, atB = b === s1 ? endAtWall(b, dir, d.thickness, others) : { p: b };
      a = atA.p; b = atB.p;
      const moves: Array<{ gid: number; end: 'a' | 'b'; to: P2 }> = [];
      if (atA.meet?.end) moves.push({ gid: atA.meet.gid, end: atA.meet.end, to: a });
      if (atB.meet?.end) moves.push({ gid: atB.meet.gid, end: atB.meet.end, to: b });
      // Another wall ending in this one's thickness: its end moved onto this axis.
      const self = [{ gid: -1, w: { ...others[0]?.w, a, b, z0, z1, thickness: d.thickness, materialId: d.materialId, length: Math.hypot(b.x - a.x, b.y - a.y), mesh: d.meshSize } as WallStorey }];
      for (const o of others) {
        const u = { x: (o.w.b.x - o.w.a.x) / o.w.length, y: (o.w.b.y - o.w.a.y) / o.w.length };
        for (const end of ['a', 'b'] as const) {
          if (moves.some((m) => m.gid === o.gid && m.end === end)) continue;
          const r = endAtWall(o.w[end], end === 'a' ? { x: -u.x, y: -u.y } : u, o.w.thickness, self);
          if (r.meet) moves.push({ gid: o.gid, end, to: r.p });
        }
      }
      const lines = new Map<number, { a: P2; b: P2 }>();
      for (const m of moves) {
        const o = others.find((x) => x.gid === m.gid)!;
        lines.set(m.gid, { ...(lines.get(m.gid) ?? { a: o.w.a, b: o.w.b }), [m.end]: m.to });
      }
      for (const [gid, line] of lines) reshapeWall(gid, others.find((x) => x.gid === gid)!.w, line);
      // Its openings stay where they were drawn, measured from where it now starts.
      const shift = atA.meet ? dot(minus(s0, a), dir) : 0;
      const here = openings.map((o) => ({ ...o, offset: o.offset + shift }));
      if (!openingsFit(here, Math.hypot(b.x - a.x, b.y - a.y), z1 - z0)) { out.refused = 'opening'; out.skipped = (out.skipped ?? 0) + 1; continue; }
      const r = meshStorey(a, b, z0, z1, { ...d, openings: here });
      if ('refused' in r) { out.refused = r.refused; out.skipped = (out.skipped ?? 0) + 1; continue; }
      // The walls it meets meshed again to meet its corner's line of nodes.
      for (const m of [atA.meet, atB.meet]) if (m && modelStore.model.groups.has(m.gid)) setWallOpenings(m.gid, wallOpeningsOf(m.gid));
      const id = declare(name(), r, {
        kind: 'wall', provenance: 'declared', levelFrom: lv[k]!.id, levelTo: lv[k + 1]!.id, meshSize: d.meshSize, ...(d.typology ? { typology: MASONRY_WALLS.has(d.typology) ? 'concrete' : d.typology } : {}),
        ...(here.length ? { openings: here } : {}),
      });
      out.created++; out.shells += r.quads.length + r.plates.length; out.groups.push(id);
      if (d.fixBase && Math.abs(z0 - lowest) < 1e-9 && id !== undefined) supportWallBase(id);
      tieEnds(a, b, z0, z1);
    }
    if (out.groups.length && d.typology && MASONRY_WALLS.has(d.typology)) {
      const masonry = d.masonry ? { masonry: d.masonry } : {};
      out.system = editWallSystem(out.groups[0]!, { typology: d.typology, ...masonry }) ?? undefined;
      if (out.system) editWallSystem(out.groups[0]!, { typology: 'masonry', ...masonry });
    }
  });
  return out;
}

/** One storey of a wall as it stands: its line from its start (the end of lower x, then lower y) to its end, its floor and top, thickness and material. */
export interface WallStorey { a: P2; b: P2; z0: number; z1: number; thickness: number; materialId: number; length: number; /** Its shells' size, m. */ mesh: number }

export function wallStorey(groupId: number): WallStorey | null {
  const g = modelStore.model.groups.get(groupId);
  if (!g || (g.data as { kind?: string } | undefined)?.kind !== 'wall') return null;
  const shells = [...(g.members.quads ?? []).map((q) => modelStore.quads.get(q)), ...(g.members.plates ?? []).map((q) => modelStore.plates.get(q))].filter((x): x is NonNullable<typeof x> => !!x);
  // A plate drawn with the plate tool and not meshed yet stands on its outline.
  const surface = (g.data as { surface?: { loops: number[]; thickness: number; materialId: number } } | undefined)?.surface;
  const outline = !shells.length && surface ? (g.members.nodes ?? []).slice(0, surface.loops[0] ?? 0) : [];
  const pts = [...new Set([...shells.flatMap((q) => q.nodes), ...outline])].map((n) => modelStore.nodes.get(n)).filter((n): n is NonNullable<typeof n> => !!n);
  if (pts.length < 3 || (!shells.length && !outline.length)) return null;
  let a = pts[0]!, b = pts[0]!, far = -1;
  for (const p of pts) for (const q of pts) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d > far) { far = d; a = p; b = q; } }
  if (a.x > b.x + 1e-6 || (Math.abs(a.x - b.x) <= 1e-6 && a.y > b.y)) [a, b] = [b, a];
  const zs = pts.map((p) => p.z ?? 0);
  const first = (shells[0] ?? { thickness: surface!.thickness, materialId: surface!.materialId, nodes: outline }) as { thickness?: number; materialId?: number; nodes: number[] };
  // The largest edge of any shell: one shell next to a line drawn through the wall is smaller than the size it was meshed at.
  const edges = (shells.length ? shells : [first]).flatMap((sh) => {
    const c = sh.nodes.map((n) => modelStore.nodes.get(n)!).filter(Boolean);
    return c.map((p, i) => { const q = c[(i + 1) % c.length]!; return Math.hypot(q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)); });
  });
  const mesh = Math.max(0.1, ...edges);
  const declared = (g.data as { meshSize?: number } | undefined)?.meshSize;
  return { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, z0: Math.min(...zs), z1: Math.max(...zs), thickness: first.thickness ?? 0.2, materialId: first.materialId ?? 1, length: far, mesh: declared ?? Math.min(mesh, 1) };
}

/**
 * One storey of a wall meshed again with these doors and windows, measured from its start
 * (`wallStorey`), or along another `line`: its group, name, typology, held base and ties kept.
 * One undo step; the storey's group, or why not (`mesh` leaves it meshed as it was).
 */
export function setWallOpenings(groupId: number, openings: readonly WallOpening[], size?: number, line?: { a: P2; b: P2 }, grid = false): number | 'fit' | 'mesh' {
  const stood = wallStorey(groupId);
  const w = stood && line ? { ...stood, a: line.a, b: line.b, length: Math.hypot(line.b.x - line.a.x, line.b.y - line.a.y) } : stood;
  const meshSize = size ?? w?.mesh ?? 0.5;
  const g = modelStore.model.groups.get(groupId);
  if (!w || !g) return 'mesh';
  if (!openingsFit(openings, w.length, w.z1 - w.z0)) return 'fit';
  const data = { ...(g.data as Record<string, unknown>) };
  const old = new Set<number>();
  for (const q of g.members.quads ?? []) for (const n of modelStore.quads.get(q)?.nodes ?? []) old.add(n);
  for (const q of g.members.plates ?? []) for (const n of modelStore.plates.get(q)?.nodes ?? []) old.add(n);
  const held = [...old].some((n) => Math.abs(nodeZ(n) - w.z0) < 1e-6 && [...modelStore.supports.values()].some((s) => s.nodeId === n));
  let failed: 'mesh' | null = null;
  let made = groupId;
  // Read with the wall standing: a strip footing's nodes are the ones its wall has.
  const carrying = carryingNodes();
  modelStore.batch(() => {
    for (const q of g.members.quads ?? []) if (modelStore.quads.has(q)) modelStore.removeQuad(q);
    for (const q of g.members.plates ?? []) if (modelStore.plates.has(q)) modelStore.removePlate(q);
    // Its old mesh's nodes would be met by a line each way and the new grid would fill with them.
    removeUnused([...old].filter((n) => !carrying.has(n)));
    const was = (data.openings as WallOpening[] | undefined) ?? [];
    let use: readonly WallOpening[] = openings;
    let r = meshStorey(w.a, w.b, w.z0, w.z1, { thickness: w.thickness, materialId: w.materialId, meshSize, openings, grid });
    // Refused, it is meshed back as it was.
    if ('refused' in r) { failed = 'mesh'; use = was; r = meshStorey(w.a, w.b, w.z0, w.z1, { thickness: w.thickness, materialId: w.materialId, meshSize, openings: was }); }
    if ('refused' in r) return;
    const { openings: _drop, ...rest } = data;
    const id = g.id;
    modelStore.setGroupMembers(id, { ...(modelStore.model.groups.get(id)?.members ?? {}), quads: r.quads, plates: r.plates });
    modelStore.setGroupData(id, { ...rest, ...(use.length ? { openings: use.map((o) => ({ ...o })) } : {}) });
    removeUnused(old);
    made = id;
    if (held) supportWallBase(id);
    tieEnds(w.a, w.b, w.z0, w.z1);
  });
  return failed ?? made;
}

/** The nodes something besides a shell or a member stands on, which removing the node would take with it. */
function carryingNodes(): Set<number> {
  const { footings, connectors, constraints, massSource } = modelStore.model;
  const out = new Set<number>();
  for (const l of modelStore.loads) { const n = loadNodeId(l); if (n !== undefined) out.add(n); }
  for (const f of footings.values()) for (const n of [f.nodeId, ...(f.supportedNodeIds ?? [])]) out.add(n);
  for (const c of connectors.values()) { out.add(c.nodeI); out.add(c.nodeJ); }
  for (const p of massSource?.points ?? []) out.add(p.nodeId);
  for (const c of constraints) {
    if (c.type === 'linearMPC') for (const term of c.terms) out.add(term.nodeId);
    else for (const n of [c.masterNode, ...(c.type === 'diaphragm' ? c.slaveNodes : [c.slaveNode])]) out.add(n);
  }
  // `supportWallBase` puts a plain fixed support back by itself; any other is the person's.
  for (const { id: _id, nodeId, type, ...own } of modelStore.supports.values()) {
    if (type !== 'fixed3d' || Object.values(own).some((v) => v !== undefined)) out.add(nodeId);
  }
  return out;
}

function removeUnused(nodes: Iterable<number>): void {
  const used = new Set<number>();
  for (const e of modelStore.elements.values()) { used.add(e.nodeI); used.add(e.nodeJ); }
  for (const q of modelStore.quads.values()) for (const n of q.nodes) used.add(n);
  for (const q of modelStore.plates.values()) for (const n of q.nodes) used.add(n);
  for (const x of modelStore.model.groups.values()) for (const n of x.members.nodes ?? []) used.add(n);
  for (const n of nodes) if (!used.has(n) && modelStore.nodes.has(n)) modelStore.removeNode(n);
}

const wallOpeningsOf = (gid: number): WallOpening[] => ((modelStore.model.groups.get(gid)?.data as { openings?: WallOpening[] } | undefined)?.openings ?? []);

/** A storey of a wall meshed again along a new line, its doors and windows kept where they stand. */
function reshapeWall(gid: number, was: WallStorey, line: { a: P2; b: P2 }): void {
  if (Math.hypot(line.a.x - was.a.x, line.a.y - was.a.y) + Math.hypot(line.b.x - was.b.x, line.b.y - was.b.y) < 1e-6) return;
  const e = { x: (was.b.x - was.a.x) / was.length, y: (was.b.y - was.a.y) / was.length };
  const shift = dot(minus(was.a, line.a), e);
  setWallOpenings(gid, wallOpeningsOf(gid).map((o) => ({ ...o, offset: o.offset + shift })), was.mesh, line);
}

const isUpright = (nodes: readonly number[]) => {
  const zs = nodes.map(nodeZ);
  return Math.max(...zs) - Math.min(...zs) > 1e-4;
};

/** A storey with loads put by hand on its shells is left as it is: a new mesh would drop them. */
export function conformWallsToSlabs(): number {
  const slabNodes = new Set<number>();
  for (const shells of [modelStore.quads, modelStore.plates]) for (const s of shells.values()) if (!isUpright(s.nodes)) for (const n of s.nodes) slabNodes.add(n);
  if (!slabNodes.size) return 0;
  const byHand = new Set<string>();
  for (const l of modelStore.loads) {
    const d = l.data as { quadId?: number; on?: string; fromDef?: number };
    if (d.quadId !== undefined && d.fromDef === undefined) byHand.add(`${d.on === 'plate' ? 'p' : 'q'}${d.quadId}`);
  }
  const pts = [...slabNodes].map((id) => modelStore.nodes.get(id)).filter((n): n is NonNullable<typeof n> => !!n);
  const skip = new Set<number>();
  let before: ReturnType<typeof modelStore.snapshot> | null = null;
  for (;;) {
    let failed: number | null = null;
    const again = conformPass(pts, byHand, skip, () => { before ??= modelStore.snapshot(); }, (id) => { failed = id; });
    if (failed === null) return again;
    // A member along the wall cannot be cut where the new mesh meets it: every wall goes back, this one is skipped.
    modelStore.restore(before!);
    skip.add(failed);
  }
}

function conformPass(pts: Array<{ id: number; x: number; y: number; z?: number }>, byHand: ReadonlySet<string>, skip: ReadonlySet<number>, beforeFirst: () => void, fail: (id: number) => void): number {
  let again = 0;
  for (const g of [...modelStore.model.groups.values()]) {
    if (skip.has(g.id)) continue;
    if ((g.data as { kind?: string } | undefined)?.kind !== 'wall' || plateSurfaceOf(g)) continue;
    const quads = g.members.quads ?? [], plates = g.members.plates ?? [];
    if (!quads.length && !plates.length) continue;
    if (quads.some((q) => byHand.has(`q${q}`)) || plates.some((q) => byHand.has(`p${q}`))) continue;
    const w = wallStorey(g.id);
    if (!w || w.length < 1e-6) continue;
    const own = new Set<number>();
    for (const q of quads) for (const n of modelStore.quads.get(q)?.nodes ?? []) own.add(n);
    for (const q of plates) for (const n of modelStore.plates.get(q)?.nodes ?? []) own.add(n);
    const u = { x: (w.b.x - w.a.x) / w.length, y: (w.b.y - w.a.y) / w.length };
    const lacks = pts.some((p) => {
      if (own.has(p.id)) return false;
      const z = p.z ?? 0;
      if (z < w.z0 - 1e-6 || z > w.z1 + 1e-6) return false;
      const dx = p.x - w.a.x, dy = p.y - w.a.y, s = dx * u.x + dy * u.y;
      return Math.abs(dx * u.y - dy * u.x) <= 1e-4 && s > 1e-6 && s < w.length - 1e-6;
    });
    if (!lacks) continue;
    beforeFirst();
    try {
      if (typeof setWallOpenings(g.id, wallOpeningsOf(g.id), w.mesh, undefined, true) === 'number') again++;
    } catch {
      fail(g.id);
      return again;
    }
  }
  return again;
}

/** The shells of the walls `conformWallsToSlabs` meshes again: a drawn wall's, without loads put on them by hand. */
function conformableWallShells(): Set<string> {
  const byHand = new Set<string>();
  for (const l of modelStore.loads) {
    const d = l.data as { quadId?: number; on?: string; fromDef?: number };
    if (d.quadId !== undefined && d.fromDef === undefined) byHand.add(`${d.on === 'plate' ? 'p' : 'q'}${d.quadId}`);
  }
  const out = new Set<string>();
  for (const g of modelStore.model.groups.values()) {
    if ((g.data as { kind?: string } | undefined)?.kind !== 'wall' || plateSurfaceOf(g)) continue;
    const keys = [...(g.members.quads ?? []).map((q) => `q${q}`), ...(g.members.plates ?? []).map((q) => `p${q}`)];
    if (!keys.some((k) => byHand.has(k))) for (const k of keys) out.add(k);
  }
  return out;
}

onAfterPlateMeshes(conformWallsToSlabs);
onConformedShells(conformableWallShells);
