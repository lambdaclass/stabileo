/**
 * A slab panel as the floor systems read it: the shells of a physical slab group, their plan box
 * and level, the direction the system spans (the person's, at any angle, else the shorter axis), and along it,
 * row by row, the mean of each combination's bending moment across the width (the largest and the
 * smallest over the combinations), the largest transverse shear, and the dead and live loads the
 * panel carries by case, apart from the system's own weight. Shared by the joist floors and the special slabs (ribbed, hollow-core,
 * composite deck), so they read a panel one way.
 */
import { modelStore } from './model.svelte';
import { activePerCombo3D } from './active-results';
import { resultsStore } from './results.svelte';
import { concreteFc } from '../model/design-data';
import type { physicalGroups } from './physical';
import { angleAxis, spanVector } from '../model/building/slab-span';
import { ribSystem, RIB_GROUP_KIND } from '../model/building/slab-ribs';
import { evaluateDiagramAt } from '../engine/diagrams-3d';
import type { ElementForces3D } from '../engine/types-3d';

type Group = ReturnType<typeof physicalGroups>[number];
/** A panel's shell: a quad or a triangle (their ids are distinct). */
type Quad = { id: number; nodes: number[]; materialId: number; thickness: number };

export interface PanelReading {
  quads: Quad[];
  box: { x0: number; x1: number; y0: number; y1: number }; z: number;
  dir: 'x' | 'y';
  /** The direction read along, degrees from X: `dir`'s axis unless the system runs at another angle. */
  angle: number;
  span: number; width: number;
  pos: Array<{ at: number; m: number }>; neg: Array<{ at: number; m: number }>;
  /** Largest transverse shear on the direction's face, kN/m (0 when the shells do not recover it). */
  vMax: number;
  /** Dead and live area loads on the panel, kPa (the shells' own weight apart). */
  dead: number; live: number;
  fc: number; Ec: number;
}

export function readSlabPanel(g: Group, direction?: 'x' | 'y', angle?: number): PanelReading | null {
  const quads = [...(g.members.quads ?? []).map((id) => modelStore.quads.get(id)), ...(g.members.plates ?? []).map((id) => modelStore.plates.get(id))].filter(Boolean) as Quad[];
  if (!quads.length) return null;
  const pts = quads.flatMap((q) => q.nodes.map((n) => modelStore.nodes.get(n)!)).filter(Boolean);
  const box = { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) };
  const dir = angle !== undefined ? angleAxis(angle) : direction ?? ((box.x1 - box.x0) <= (box.y1 - box.y0) ? 'x' : 'y');
  const deg = angle ?? (dir === 'x' ? 0 : 90);
  const u = spanVector(deg);
  const along = pts.map((p) => p.x * u.x + p.y * u.y), across = pts.map((p) => -p.x * u.y + p.y * u.x);
  const span = Math.max(...along) - Math.min(...along), width = Math.max(...across) - Math.min(...across);
  const per = activePerCombo3D();
  const rowsBy = rowsAlong(quads, deg);
  const pos: Array<{ at: number; m: number }> = [], neg: Array<{ at: number; m: number }> = [];
  let vMax = 0;
  const ids = new Set(quads.map((q) => q.id));
  for (const r of per.values()) for (const s of [...(r.quadStresses ?? []), ...(r.plateStresses ?? [])]) if (ids.has(s.elementId)) vMax = Math.max(vMax, Math.abs((s.qx ?? 0) * u.x + (s.qy ?? 0) * u.y));
  const ribs = ribsAlong(g, deg);
  const first = Math.min(...along);
  if (ribs) for (const r of per.values()) vMax = Math.max(vMax, ribShear(r, ribs));
  for (const [at, rowIds] of rowsBy) {
    let hi = 0, lo = 0;
    for (const r of per.values()) {
      const plate = rowMean(r, rowIds, deg);
      const t = ribs ? ribMoments(r, ribs, first + at) : null;
      if (plate === null && t === null) continue;
      hi = Math.max(hi, (plate ?? 0) + (t?.hi ?? 0)); lo = Math.min(lo, (plate ?? 0) + (t?.lo ?? 0));
    }
    pos.push({ at, m: hi }); neg.push({ at, m: lo });
  }
  let dead = 0, live = 0;
  const own = systemWeightLoads(g);
  for (const l of modelStore.model.loads) {
    if (l.type !== 'surface3d') continue;
    const d = l.data as { quadId: number; q: number; caseId?: number; fromDef?: number };
    if (!ids.has(d.quadId) || (d.fromDef !== undefined && own.has(d.fromDef))) continue;
    const type = modelStore.model.loadCases.find((c) => c.id === (d.caseId ?? 1))?.type ?? 'D';
    if (type === 'L' || type === 'Lr') live += d.q / quads.length; else if (type === 'D' || type === '') dead += d.q / quads.length;
  }
  const mat = modelStore.materials.get(quads[0]!.materialId);
  return { quads, box, z: pts[0]!.z ?? 0, dir, angle: deg, span, width, pos, neg, vMax, dead, live, fc: (mat ? concreteFc(mat) : undefined) ?? 25, Ec: mat?.e ?? 25000 };
}

/** The loads that make up the slab system's own weight (`slab-systems.ts`): the floor designs add the system's weight themselves. */
function systemWeightLoads(g: Group): Set<number> {
  const d = g.data as { ribs?: { loadId?: number }; precast?: { loadId?: number }; dropLoads?: number[] } | undefined;
  return new Set([d?.ribs?.loadId, d?.precast?.loadId, ...(d?.dropLoads ?? [])].filter((x): x is number => x !== undefined));
}

type Results = ReturnType<typeof activePerCombo3D> extends Map<number, infer R> ? R : never;

/** The panel's shells by row across the direction, keyed by the row's distance along it from the panel's first row. */
export function rowsAlong(quads: readonly Quad[], deg: number): Array<[number, number[]]> {
  const u = spanVector(deg);
  const centroid = (q: Quad) => { const ps = q.nodes.map((n) => modelStore.nodes.get(n)!); return { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }; };
  const lo = Math.min(...quads.flatMap((q) => q.nodes.map((n) => { const p = modelStore.nodes.get(n)!; return p.x * u.x + p.y * u.y; })));
  const rowsBy = new Map<number, number[]>();
  const square = Math.abs(u.x) > 0.999 || Math.abs(u.y) > 0.999;
  const sizes = quads.map((q) => { const ps = q.nodes.map((n) => modelStore.nodes.get(n)!); return Math.max(...ps.map((p, i) => { const r = ps[(i + 1) % ps.length]!; return Math.hypot(r.x - p.x, r.y - p.y); })); }).sort((a, b) => a - b);
  const strip = sizes[Math.floor(sizes.length / 2)] ?? 1;
  for (const q of quads) {
    const c = centroid(q), along = c.x * u.x + c.y * u.y - lo;
    const at = square ? Math.round(along * 100) / 100 : Math.round((Math.floor(along / strip) + 0.5) * strip * 100) / 100;
    rowsBy.set(at, [...(rowsBy.get(at) ?? []), q.id]);
  }
  return [...rowsBy].sort((a, b) => a[0] - b[0]);
}

/** Mean bending moment across a row, per metre, about the face normal to the direction `deg`, in one result set; null when the row has none. */
export function rowMean(r: Results, rowIds: readonly number[], deg: number): number | null {
  const st = new Map([...(r.quadStresses ?? []), ...(r.plateStresses ?? [])].map((s) => [s.elementId, s]));
  const u = spanVector(deg);
  const vals = rowIds.map((id) => st.get(id)).filter(Boolean).map((s) => (s!.mx ?? 0) * u.x * u.x + (s!.my ?? 0) * u.y * u.y + 2 * (s!.mxy ?? 0) * u.x * u.y);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}

/** A ribbed or one-way slab's rib members running along `deg` (`slab-ribs.ts`), where each spans along it, and how its T reads. */
type Ribs = { lines: Array<{ id: number; s0: number; s1: number; across: number }>; drop: number; spacing: number };

function ribsAlong(g: Group, deg: number): Ribs | null {
  const sys = ribSystem(g.data as never, 0);
  const grp = sys && [...modelStore.model.groups.values()].find((x) => x.kind === RIB_GROUP_KIND && (x.data as { slab?: number } | undefined)?.slab === g.id);
  if (!sys || !grp) return null;
  const u = spanVector(deg);
  const lines: Ribs['lines'] = [];
  for (const id of grp.members.elements ?? []) {
    const e = modelStore.elements.get(id);
    const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
    if (!a || !b) continue;
    const s0 = a.x * u.x + a.y * u.y, s1 = b.x * u.x + b.y * u.y;
    if (Math.abs(Math.abs(s1 - s0) - Math.hypot(b.x - a.x, b.y - a.y)) > 1e-6) continue;
    lines.push({ id, s0, s1, across: Math.round((-a.x * u.y + a.y * u.x) * 1e4) / 1e4 });
  }
  return lines.length ? { lines, drop: sys.drop, spacing: sys.spacing } : null;
}

/**
 * The ribs' share of the moment per metre at `c` along the direction, in one result set: each rib
 * crossing there as the T it forms with the topping (its own moment plus its axial force at its
 * drop below the topping's middle), over the spacing; the most sagging and the most hogging rib,
 * since every rib is built as the worst. Null when no rib crosses there.
 */
function ribMoments(r: Results, ribs: Ribs, c: number): { hi: number; lo: number } | null {
  const forces = new Map((r.elementForces ?? []).map((f) => [f.elementId, f]));
  const seen = new Map<number, number>();
  for (const l of ribs.lines) {
    if (seen.has(l.across) || c < Math.min(l.s0, l.s1) - 1e-9 || c > Math.max(l.s0, l.s1) + 1e-9) continue;
    const f = forces.get(l.id) as ElementForces3D | undefined;
    if (!f) continue;
    const t = Math.min(1, Math.max(0, (c - l.s0) / (l.s1 - l.s0)));
    seen.set(l.across, evaluateDiagramAt(f, 'momentY', t) + evaluateDiagramAt(f, 'axial', t) * ribs.drop);
  }
  if (!seen.size) return null;
  const ms = [...seen.values()];
  return { hi: Math.max(...ms) / ribs.spacing, lo: Math.min(...ms) / ribs.spacing };
}

/** The ribs' largest shear per metre of slab in one result set. */
function ribShear(r: Results, ribs: Ribs): number {
  const want = new Set(ribs.lines.map((l) => l.id));
  let v = 0;
  for (const f of r.elementForces ?? []) if (want.has(f.elementId)) v = Math.max(v, Math.abs(f.vzStart ?? 0), Math.abs(f.vzEnd ?? 0));
  return v / ribs.spacing;
}

/**
 * Service moments per metre at the panel's rows, by load case: the dead cases summed, and the live
 * cases as the sum of those that sag and the sum of those that hog the row. Read by the
 * post-tensioned slabs, whose stresses are checked in service.
 */
export function panelServiceMoments(r: PanelReading): Array<{ at: number; dead: number; livePos: number; liveNeg: number }> {
  const types = new Map(modelStore.model.loadCases.map((c) => [c.id, c.type]));
  const cases = [...resultsStore.perCase3D];
  return rowsAlong(r.quads, r.angle).map(([at, ids]) => {
    let dead = 0, livePos = 0, liveNeg = 0;
    for (const [id, res] of cases) {
      const m = rowMean(res as Results, ids, r.angle);
      if (m === null) continue;
      const t = types.get(id) ?? 'D';
      if (t === 'D' || t === '') dead += m;
      else if (t === 'L' || t === 'Lr') { if (m > 0) livePos += m; else liveNeg += m; }
    }
    return { at, dead, livePos, liveNeg };
  });
}
