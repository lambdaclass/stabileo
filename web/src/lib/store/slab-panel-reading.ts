/**
 * A slab panel as the floor systems read it: the shells of a physical slab group, their plan box
 * and level, the direction the system spans (the person's, at any angle, else the shorter axis), and along it,
 * row by row, the mean of each combination's bending moment across the width (the largest and the
 * smallest over the combinations), the largest transverse shear, and the dead and live loads the
 * panel carries by case. Shared by the joist floors and the special slabs (ribbed, hollow-core,
 * composite deck), so they read a panel one way.
 */
import { modelStore } from './model.svelte';
import { activePerCombo3D } from './active-results';
import { resultsStore } from './results.svelte';
import { concreteFc } from '../model/design-data';
import type { physicalGroups } from './physical';
import { angleAxis, spanVector } from '../model/building/slab-span';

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
  for (const [at, rowIds] of rowsBy) {
    let hi = 0, lo = 0;
    for (const r of per.values()) {
      const mean = rowMean(r, rowIds, deg);
      if (mean === null) continue;
      hi = Math.max(hi, mean); lo = Math.min(lo, mean);
    }
    pos.push({ at, m: hi }); neg.push({ at, m: lo });
  }
  let dead = 0, live = 0;
  for (const l of modelStore.model.loads) {
    if (l.type !== 'surface3d') continue;
    const d = l.data as { quadId: number; q: number; caseId?: number };
    if (!ids.has(d.quadId)) continue;
    const type = modelStore.model.loadCases.find((c) => c.id === (d.caseId ?? 1))?.type ?? 'D';
    if (type === 'L' || type === 'Lr') live += d.q / quads.length; else if (type === 'D' || type === '') dead += d.q / quads.length;
  }
  const mat = modelStore.materials.get(quads[0]!.materialId);
  return { quads, box, z: pts[0]!.z ?? 0, dir, angle: deg, span, width, pos, neg, vMax, dead, live, fc: (mat ? concreteFc(mat) : undefined) ?? 25, Ec: mat?.e ?? 25000 };
}

type Results = ReturnType<typeof activePerCombo3D> extends Map<number, infer R> ? R : never;

/** The panel's shells by row across the direction, keyed by the row's distance along it from the panel's first row. */
function rowsAlong(quads: readonly Quad[], deg: number): Array<[number, number[]]> {
  const u = spanVector(deg);
  const centroid = (q: Quad) => { const ps = q.nodes.map((n) => modelStore.nodes.get(n)!); return { x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length }; };
  const lo = Math.min(...quads.flatMap((q) => q.nodes.map((n) => { const p = modelStore.nodes.get(n)!; return p.x * u.x + p.y * u.y; })));
  const rowsBy = new Map<number, number[]>();
  for (const q of quads) { const c = centroid(q); const at = Math.round((c.x * u.x + c.y * u.y - lo) * 100) / 100; rowsBy.set(at, [...(rowsBy.get(at) ?? []), q.id]); }
  return [...rowsBy].sort((a, b) => a[0] - b[0]);
}

/** Mean bending moment across a row, per metre, about the face normal to the direction `deg`, in one result set; null when the row has none. */
function rowMean(r: Results, rowIds: readonly number[], deg: number): number | null {
  const st = new Map([...(r.quadStresses ?? []), ...(r.plateStresses ?? [])].map((s) => [s.elementId, s]));
  const u = spanVector(deg);
  const vals = rowIds.map((id) => st.get(id)).filter(Boolean).map((s) => s!.mx * u.x * u.x + s!.my * u.y * u.y + 2 * s!.mxy * u.x * u.y);
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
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
