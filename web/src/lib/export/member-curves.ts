import { modelStore } from '../store/model.svelte';
import { projectNodeToScene } from '../geometry/coordinate-system';
import { computeDeformedShape3DPair, type ElementEI } from '../three/deformed-shape-3d';
import { memberStations } from '../three/member-stations';
import { eiOf } from '../engine/member-deflection';
import { movedMemberEnds } from '../engine/member-offsets';
import { solveStiffnessFactors } from '../engine/member-behaviour';
import { takesNoBending } from '../engine/member-loads';
import type { AnalysisResults3D } from '../engine/types-3d';
import type { P3 } from '../canvas/free-body';

export interface MemberCurve { id: number; p0: P3[]; p1: P3[] }

/**
 * Each member's displaced curve at scale 1, in scene coordinates: its span loads' shape when the
 * result has its forces, else (a mode shape) the shape of its end motions, straight for a member
 * that takes no bending.
 */
const cache = new WeakMap<object, Map<string, MemberCurve[]>>();

/**
 * The curves of one result, computed once per result object and kind: an answer, its view and its
 * figures read the same ones. A result object is replaced on every solve, so a cached entry never
 * outlives the model it was drawn from.
 */
export function memberCurves(r3d: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, project2D: boolean, modeShape = false, segments?: number, only?: ReadonlySet<number>): MemberCurve[] {
  if (only) return computeCurves(r3d, project2D, modeShape, segments, only);
  const key = `${project2D}|${modeShape}|${segments ?? ''}|${modelStore.elements.size}`;
  let byKey = cache.get(r3d);
  if (!byKey) { byKey = new Map(); cache.set(r3d, byKey); }
  const hit = byKey.get(key);
  if (hit) return hit;
  const out = computeCurves(r3d, project2D, modeShape, segments);
  byKey.set(key, out);
  return out;
}

function computeCurves(r3d: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, project2D: boolean, modeShape: boolean, segments?: number, only?: ReadonlySet<number>): MemberCurve[] {
  const disp = new Map(r3d.displacements.map((d) => [d.nodeId, d]));
  const efMap = new Map(r3d.elementForces.map((f) => [f.elementId, f]));
  const out: MemberCurve[] = [];
  for (const e of modelStore.elements.values()) {
    if (only && !only.has(e.id)) continue;
    const nI = modelStore.nodes.get(e.nodeI), nJ = modelStore.nodes.get(e.nodeJ);
    const jointI = disp.get(e.nodeI), jointJ = disp.get(e.nodeJ), ef = efMap.get(e.id);
    if (!nI || !nJ || !jointI || !jointJ) continue;
    const sceneI = projectNodeToScene(nI, project2D), sceneJ = projectNodeToScene(nJ, project2D);
    const { pI, pJ, dI, dJ } = project2D
      ? { pI: sceneI, pJ: sceneJ, dI: jointI, dJ: jointJ }
      : movedMemberEnds(e, sceneI, sceneJ, jointI, jointJ, modelStore.sections.get(e.sectionId)?.rotation);
    const ei: ElementEI | undefined = eiOf(modelStore.materials.get(e.materialId), modelStore.sections.get(e.sectionId), modelStore.analysis, solveStiffnessFactors(modelStore.model, e.id));
    const localY = (e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined) ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
    const roll = (e.rollAngle ?? 0) + (modelStore.sections.get(e.sectionId)?.rotation ?? 0);
    const along = (t: number): P3 => ({ x: pI.x + (pJ.x - pI.x) * t, y: pI.y + (pJ.y - pI.y) * t, z: (pI.z ?? 0) + ((pJ.z ?? 0) - (pI.z ?? 0)) * t });
    const stations = modeShape && !ef && !takesNoBending(e)
      ? memberStations(e, { nodeI: { x: pI.x, y: pI.y, z: pI.z ?? 0 }, nodeJ: { x: pJ.x, y: pJ.y, z: pJ.z ?? 0 }, dispI: dI, dispJ: dJ, roll })
      : null;
    if (stations) {
      const p0 = stations.xi.map(along);
      out.push({ id: e.id, p0, p1: p0.map((p, k) => ({ x: p.x + stations.u[k * 3]!, y: p.y + stations.u[k * 3 + 1]!, z: (p.z ?? 0) + stations.u[k * 3 + 2]! })) });
      continue;
    }
    if (takesNoBending(e) || !ef || !ei) {
      out.push({
        id: e.id, p0: [pI, pJ], p1: [
          { x: pI.x + dI.ux, y: pI.y + dI.uy, z: (pI.z ?? 0) + dI.uz },
          { x: pJ.x + dJ.ux, y: pJ.y + dJ.uy, z: (pJ.z ?? 0) + dJ.uz },
        ],
      });
      continue;
    }
    const pair = computeDeformedShape3DPair(
      { id: e.nodeI, x: pI.x, y: pI.y, z: pI.z ?? 0 }, { id: e.nodeJ, x: pJ.x, y: pJ.y, z: pJ.z ?? 0 },
      dI, dJ, ef, ei, localY, roll || undefined, false, segments,
    );
    out.push({ id: e.id, p0: pair.p0, p1: pair.p1 });
  }
  return out;
}

/** The peak of samples `f` at positions `x`, refined on the parabola through the largest one and its neighbours. */
export function refinedPeak(x: readonly number[], f: readonly number[]): { at: number; value: number; index: number } {
  let k = 0;
  for (let i = 1; i < f.length; i++) if (f[i]! > f[k]!) k = i;
  if (k === 0 || k === f.length - 1) return { at: x[k]!, value: f[k]!, index: k };
  const [x0, x1, x2] = [x[k - 1]!, x[k]!, x[k + 1]!], [y0, y1, y2] = [f[k - 1]!, f[k]!, f[k + 1]!];
  const d = (x0 - x1) * (x0 - x2) * (x1 - x2);
  const A = (x2 * (y1 - y0) + x1 * (y0 - y2) + x0 * (y2 - y1)) / d;
  const B = (x2 * x2 * (y0 - y1) + x1 * x1 * (y2 - y0) + x0 * x0 * (y1 - y2)) / d;
  if (!(A < 0)) return { at: x1, value: y1, index: k };
  const at = Math.min(x2, Math.max(x0, -B / (2 * A)));
  const C = y1 - A * x1 * x1 - B * x1;
  return { at, value: Math.max(y1, A * at * at + B * at + C), index: k };
}
