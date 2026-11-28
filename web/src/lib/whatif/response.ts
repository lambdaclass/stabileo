/**
 * The handful of numbers "What if?" compares while the reader moves things: the maximum nodal
 * translation, internal forces along every member (not only at its ends, where a span load's
 * peak is not) and support reaction.
 */
import type { AnalysisResults } from '../engine/types';
import type { AnalysisResults3D } from '../engine/types-3d';
import { computeElementDiagram } from '../engine/diagrams';
import { computeGlobalMax3D, transverseResultantMax3D } from '../engine/diagrams-3d';
import { get2DDisplayDisplacementVertical } from '../geometry/coordinate-system';
import type { Quantity } from '../utils/units';

export type ResponseKey = 'delta' | 'moment' | 'shear' | 'axial' | 'reaction';
export type Response = Record<ResponseKey, number> & { componentEnvelopeBound?: boolean };

export const RESPONSE_QUANTITY: Record<ResponseKey, Quantity> = {
  delta: 'displacement', moment: 'moment', shear: 'force', axial: 'force', reaction: 'force',
};

function peak(values: Iterable<number>): number {
  let maximum = 0;
  for (const value of values) {
    if (!Number.isFinite(value)) return NaN;
    maximum = Math.max(maximum, Math.abs(value));
  }
  return maximum;
}

export function response2D(r: AnalysisResults): Response {
  const along = (kind: 'moment' | 'shear' | 'axial') =>
    peak(r.elementForces.map((ef) => computeElementDiagram(kind, ef, 0, 0, ef.length, 0).maxAbsValue));
  return {
    delta: peak(r.displacements.map((d) => Math.hypot(d.ux, get2DDisplayDisplacementVertical(d)))),
    moment: along('moment'),
    shear: along('shear'),
    axial: along('axial'),
    reaction: peak(r.reactions.map((x) => Math.hypot(x.rx, x.rz))),
  };
}

export function response3D(r: AnalysisResults3D): Response {
  const ef = r.elementForces;
  const moment = transverseResultantMax3D(ef, 'moment');
  const shear = transverseResultantMax3D(ef, 'shear');
  return {
    delta: peak(r.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz))),
    ...(r.magnitude || moment.bounded || shear.bounded ? { componentEnvelopeBound: true } : {}),
    moment: moment.maximum,
    shear: shear.maximum,
    axial: computeGlobalMax3D(ef, 'axial'),
    reaction: peak(r.reactions.map((x) => Math.hypot(x.fx, x.fy, x.fz))),
  };
}

/** The change from `before`, in percent; null when there is nothing to compare against. */
export function percentChange(before: number, now: number): number | null {
  if (!Number.isFinite(before) || !Number.isFinite(now)) return null;
  if (before === 0) return now === 0 ? 0 : null;
  return ((now - before) / Math.abs(before)) * 100;
}
