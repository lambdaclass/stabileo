import { planarNodalMoment } from '../engine/planar-point-load';
import { planarNodalPartsOffPlane, type DrawPlane } from '../geometry/plane-projection';

type StoredLoad = { type: string; data: object };
type PlanarNodal = { fx?: number; fz?: number; fy?: number; my?: unknown; mz?: unknown };

const leavesPartOut = (plane: DrawPlane, load: StoredLoad): boolean => {
  if (load.type !== 'nodal') return false;
  const d = load.data as PlanarNodal;
  return planarNodalPartsOffPlane(plane, { fx: d.fx ?? 0, fz: d.fz ?? d.fy ?? 0, my: planarNodalMoment(d) ?? 0 }).length > 0;
};

/** The chosen plane leaves part of a planar nodal load out and the model also lies in XY, where it acts in full: the choice is offered again. */
export function planeChoiceReopens(plane: DrawPlane | undefined, nodes: Iterable<{ z?: number }>, loads: readonly StoredLoad[]): boolean {
  if (plane === undefined || plane === 'xy' || !loads.some((load) => leavesPartOut(plane, load))) return false;
  for (const node of nodes) if (node.z) return false;
  return true;
}

/** The analysis waits for the person to choose the drawing plane, which nothing else can settle. */
export function planeAwaitsPerson(plane: DrawPlane | undefined, nodes: Iterable<{ z?: number }>, loads: readonly StoredLoad[]): boolean {
  return plane === undefined || planeChoiceReopens(plane, nodes, loads);
}
