/**
 * The handful of numbers "What if?" compares while the reader moves things: the maximum nodal
 * translation, internal forces along every member (not only at its ends, where a span load's
 * peak is not) and support reaction.
 */
import type { AnalysisResults, FullEnvelope } from '../engine/types';
import type { AnalysisResults3D } from '../engine/types-3d';
import { computeElementDiagram, envelopeExtrema } from '../engine/diagrams';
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

function coversMembers(expected: readonly number[], present: Iterable<number>): boolean {
  const ids = new Set(present);
  return expected.every(id => ids.has(id));
}

export function response2D(result: AnalysisResults, expected: readonly number[] = [], envelope?: FullEnvelope | null): Response {
  const r = envelope?.maxAbsResults ?? result;
  const complete = coversMembers(expected, r.elementForces.map(ef => ef.elementId));
  const along = (kind: 'moment' | 'shear' | 'axial') => {
    if (envelope) {
      const ranges = envelopeExtrema(envelope[kind]);
      if (!envelope[kind] || !coversMembers(expected, ranges.keys())) return NaN;
      return peak([...ranges.values()].map(range => Math.max(range.maxValue, -range.minValue)));
    }
    return complete ? peak(r.elementForces.map(ef => computeElementDiagram(kind, ef, 0, 0, ef.length, 0).maxAbsValue)) : NaN;
  };
  return {
    delta: peak(r.displacements.map((d) => Math.hypot(d.ux, get2DDisplayDisplacementVertical(d)))),
    moment: along('moment'),
    shear: along('shear'),
    axial: along('axial'),
    reaction: peak(r.reactions.map((x) => Math.hypot(x.rx, x.rz))),
  };
}

export function response3D(r: AnalysisResults3D, expected: readonly number[] = []): Response {
  const ef = r.elementForces;
  const complete = coversMembers(expected, ef.map(f => f.elementId));
  const moment = transverseResultantMax3D(ef, 'moment');
  const shear = transverseResultantMax3D(ef, 'shear');
  return {
    delta: peak(r.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz))),
    ...(r.magnitude || moment.bounded || shear.bounded ? { componentEnvelopeBound: true } : {}),
    moment: complete ? moment.maximum : NaN,
    shear: complete ? shear.maximum : NaN,
    axial: complete ? computeGlobalMax3D(ef, 'axial') : NaN,
    reaction: peak(r.reactions.map((x) => Math.hypot(x.fx, x.fy, x.fz))),
  };
}

/** The change from `before`, in percent; null when there is nothing to compare against. */
export function percentChange(before: number, now: number): number | null {
  if (!Number.isFinite(before) || !Number.isFinite(now)) return null;
  if (before === 0) return now === 0 ? 0 : null;
  return ((now - before) / Math.abs(before)) * 100;
}
