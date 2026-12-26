/**
 * A mode shape as the eigen analysis found it: every member cut into its eigen divisions, the
 * shape read at the nodes inside it too. Listed on the members' end nodes only, a column fixed at
 * both ends buckles without moving them, and its mode would be drawn straight.
 */
import { modelStore } from '../store/model.svelte';
import { memberStations } from '../three/member-stations';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { solvedSections } from './results';
import type { MemberCurve } from '../export/member-curves';
import type { Displacement3D } from '../engine/types-3d';
import type { Subdivision } from '../model/edit/analysis-subdivision';

export type ModeCharacter = 'flexural' | 'torsional' | 'flexural-torsional';

/** Each member's curve, piece by piece, from the displacements of the subdivided model, scaled so the largest translation anywhere is 1. */
export function meshedModeCurves(displacements: readonly Displacement3D[], sub: Subdivision): { curves: MemberCurve[]; peak: number } {
  const disp = new Map(displacements.map((d) => [d.nodeId, d]));
  const peak = Math.max(1e-300, ...displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz)));
  const scaled = (d: Displacement3D): Displacement3D => ({ ...d, ux: d.ux / peak, uy: d.uy / peak, uz: d.uz / peak, rx: d.rx / peak, ry: d.ry / peak, rz: d.rz / peak });
  const curves: MemberCurve[] = [];
  for (const id of modelStore.elements.keys()) {
    const pieces = sub.segments.get(id);
    const list = pieces && pieces.length ? pieces : [id];
    const p0: MemberCurve['p0'] = [], p1: MemberCurve['p1'] = [];
    for (const pid of list) {
      const e = sub.model.elements.get(pid);
      if (!e) continue;
      const a = sub.model.nodes.get(e.nodeI), b = sub.model.nodes.get(e.nodeJ);
      const da = disp.get(e.nodeI), db = disp.get(e.nodeJ);
      if (!a || !b || !da || !db) continue;
      const nodeI = { x: a.x, y: a.y, z: a.z ?? 0 }, nodeJ = { x: b.x, y: b.y, z: b.z ?? 0 };
      const roll = (e.rollAngle ?? 0) + (sub.model.sections.get(e.sectionId)?.rotation ?? 0);
      const st = memberStations(e as never, { nodeI, nodeJ, dispI: scaled(da), dispJ: scaled(db), roll });
      const xi = st?.xi ?? [0, 1];
      xi.forEach((t, k) => {
        if (p0.length && k === 0) return;
        const base = { x: nodeI.x + (nodeJ.x - nodeI.x) * t, y: nodeI.y + (nodeJ.y - nodeI.y) * t, z: nodeI.z + (nodeJ.z - nodeI.z) * t };
        const u = st ? [st.u[k * 3]!, st.u[k * 3 + 1]!, st.u[k * 3 + 2]!] : (() => { const A = scaled(da), B = scaled(db); return [A.ux + (B.ux - A.ux) * t, A.uy + (B.uy - A.uy) * t, A.uz + (B.uz - A.uz) * t]; })();
        p0.push(base);
        p1.push({ x: base.x + u[0]!, y: base.y + u[1]!, z: base.z + u[2]! });
      });
    }
    if (p0.length >= 2) curves.push({ id, p0, p1 });
  }
  return { curves, peak };
}

/**
 * Whether a mode is the members bending, twisting, or both: its largest twist about a member's
 * axis times that section's polar radius of gyration, against its largest translation. A reading
 * of the shape, not a classification the engine proves.
 */
export function modeCharacter(displacements: readonly Displacement3D[], sub: Subdivision): ModeCharacter {
  const disp = new Map(displacements.map((d) => [d.nodeId, d]));
  const props = solvedSections();
  let translation = 0, twist = 0;
  for (const d of displacements) translation = Math.max(translation, Math.hypot(d.ux, d.uy, d.uz));
  for (const e of sub.model.elements.values()) {
    const a = sub.model.nodes.get(e.nodeI), b = sub.model.nodes.get(e.nodeJ);
    const s = props.get(e.sectionId);
    if (!a || !b || !s || !(s.a > 0)) continue;
    let ex: readonly number[];
    try { ex = computeLocalAxes3D({ id: 0, x: a.x, y: a.y, z: a.z ?? 0 }, { id: 1, x: b.x, y: b.y, z: b.z ?? 0 }).ex; } catch { continue; }
    const r0 = Math.sqrt((s.iy + s.iz) / s.a);
    for (const n of [e.nodeI, e.nodeJ]) {
      const d = disp.get(n);
      if (d) twist = Math.max(twist, Math.abs(d.rx * ex[0]! + d.ry * ex[1]! + d.rz * ex[2]!) * r0);
    }
  }
  if (twist >= 2 * translation) return 'torsional';
  if (twist >= 0.3 * translation) return 'flexural-torsional';
  return 'flexural';
}
