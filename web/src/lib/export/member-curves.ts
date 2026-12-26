import { modelStore } from '../store/model.svelte';
import { projectNodeToScene } from '../geometry/coordinate-system';
import { computeDeformedShape3DPair, type ElementEI } from '../three/deformed-shape-3d';
import { memberStations } from '../three/member-stations';
import { eiOf } from '../engine/member-deflection';
import { takesNoBending } from '../engine/member-loads';
import type { AnalysisResults3D } from '../engine/types-3d';
import type { P3 } from '../canvas/free-body';

export interface MemberCurve { id: number; p0: P3[]; p1: P3[] }

/**
 * Each member's displaced curve at scale 1, in scene coordinates: its span loads' shape when the
 * result has its forces, else (a mode shape) the shape of its end motions, straight for a member
 * that takes no bending.
 */
export function memberCurves(r3d: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, project2D: boolean, modeShape = false): MemberCurve[] {
  const disp = new Map(r3d.displacements.map((d) => [d.nodeId, d]));
  const efMap = new Map(r3d.elementForces.map((f) => [f.elementId, f]));
  const out: MemberCurve[] = [];
  for (const e of modelStore.elements.values()) {
    const nI = modelStore.nodes.get(e.nodeI), nJ = modelStore.nodes.get(e.nodeJ);
    const dI = disp.get(e.nodeI), dJ = disp.get(e.nodeJ), ef = efMap.get(e.id);
    if (!nI || !nJ || !dI || !dJ) continue;
    const pI = projectNodeToScene(nI, project2D), pJ = projectNodeToScene(nJ, project2D);
    const ei: ElementEI | undefined = eiOf(modelStore.materials.get(e.materialId), modelStore.sections.get(e.sectionId), modelStore.analysis);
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
      dI, dJ, ef, ei, localY, roll || undefined,
    );
    out.push({ id: e.id, p0: pair.p0, p1: pair.p1 });
  }
  return out;
}
