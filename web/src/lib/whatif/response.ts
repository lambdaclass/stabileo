/**
 * The handful of numbers "What if?" compares while the reader moves things: the maximum nodal
 * translation, internal forces along every member (not only at its ends, where a span load's
 * peak is not) and support reaction.
 */
import type { AnalysisResults, FullEnvelope } from '../engine/types';
import type { AnalysisResults3D, FullEnvelope3D } from '../engine/types-3d';
import { computeElementDiagram, envelopeExtrema } from '../engine/diagrams';
import { computeGlobalMax3D, transverseResultantMax3D } from '../engine/diagrams-3d';
import { get2DDisplayDisplacementVertical } from '../geometry/coordinate-system';
import type { Quantity } from '../utils/units';
import { DIAGRAM_EXTREMA_UNAVAILABLE } from '../engine/member-diagram';

export type ResponseKey = 'delta' | 'moment' | 'shear' | 'axial' | 'reaction';
export type Response = Record<ResponseKey, number> & { componentEnvelopeBound?: boolean; nodalEnvelopeBound?: boolean };
export type ResponseRows = { members: readonly number[]; nodes: readonly number[]; supports: readonly number[] };

export const RESPONSE_QUANTITY: Record<ResponseKey, Quantity> = {
  delta: 'displacement', moment: 'moment', shear: 'force', axial: 'force', reaction: 'force',
};

function peak(values: Iterable<number>): number {
  let maximum = -Infinity;
  for (const value of values) {
    if (!Number.isFinite(value)) return NaN;
    maximum = Math.max(maximum, Math.abs(value));
  }
  return maximum === -Infinity ? NaN : maximum;
}

function covers(expected: readonly number[], present: Iterable<number>): boolean {
  const ids = new Set(present);
  return expected.every(id => ids.has(id));
}

function nodalPeak<T extends { nodeId: number }>(expected: readonly number[] | undefined, rows: T[], norm: (row: T) => number) {
  return expected && !covers(expected, rows.map(row => row.nodeId)) ? NaN : peak(rows.map(norm));
}

export function response2D(result: AnalysisResults, rows?: ResponseRows, envelope?: FullEnvelope | null): Response {
  const expected = rows?.members ?? [];
  const r = envelope?.maxAbsResults ?? result;
  const complete = covers(expected, r.elementForces.map(ef => ef.elementId));
  const along = (kind: 'moment' | 'shear' | 'axial') => {
    if (envelope) return envelopePeak(envelope[kind], expected);
    return complete ? peak(r.elementForces.map(ef => computeElementDiagram(kind, ef, 0, 0, ef.length, 0).maxAbsValue)) : NaN;
  };
  return {
    ...(envelope ? { nodalEnvelopeBound: true } : {}),
    delta: nodalPeak(rows?.nodes, r.displacements, d => Math.hypot(d.ux, get2DDisplayDisplacementVertical(d))),
    moment: along('moment'),
    shear: along('shear'),
    axial: along('axial'),
    reaction: nodalPeak(rows?.supports, r.reactions, x => Math.hypot(x.rx, x.rz)),
  };
}

function envelopePeak(diagram: Parameters<typeof envelopeExtrema>[0], expected: readonly number[]): number {
  if (!diagram) return NaN;
  const ranges = envelopeExtrema(diagram);
  if (ranges.size !== diagram.elements.length || !covers(expected, ranges.keys())) return NaN;
  return peak([...ranges.values()].map(range => Math.max(range.maxValue, -range.minValue)));
}

/** A resultant whose extrema the diagrams cannot determine reads as not a number, which the panel says in words. */
function undeterminedAsNaN(read: () => { maximum: number; bounded: boolean }): { maximum: number; bounded: boolean } {
  try { return read(); } catch (e) {
    if (e instanceof Error && e.message === DIAGRAM_EXTREMA_UNAVAILABLE) return { maximum: NaN, bounded: false };
    throw e;
  }
}

export function response3D(result: AnalysisResults3D, rows?: ResponseRows, envelope?: FullEnvelope3D | null): Response {
  const r = envelope?.maxAbsResults3D ?? result;
  const expected = rows?.members ?? [];
  const ef = r.elementForces;
  const complete = covers(expected, ef.map(f => f.elementId));
  const resultant = (kind: 'moment' | 'shear') => envelope ? {
    maximum: Math.hypot(envelopePeak(kind === 'moment' ? envelope.momentY : envelope.shearY, expected),
      envelopePeak(kind === 'moment' ? envelope.momentZ : envelope.shearZ, expected)), bounded: true,
  } : undeterminedAsNaN(() => transverseResultantMax3D(ef, kind));
  const moment = resultant('moment');
  const shear = resultant('shear');
  return {
    ...(envelope || r.magnitude ? { nodalEnvelopeBound: true } : {}),
    delta: nodalPeak(rows?.nodes, r.displacements, d => Math.hypot(d.ux, d.uy, d.uz)),
    ...(r.magnitude || moment.bounded || shear.bounded ? { componentEnvelopeBound: true } : {}),
    moment: envelope || complete ? moment.maximum : NaN,
    shear: envelope || complete ? shear.maximum : NaN,
    axial: envelope ? envelopePeak(envelope.axial, expected) : complete ? undeterminedAsNaN(() => ({ maximum: computeGlobalMax3D(ef, 'axial'), bounded: true })).maximum : NaN,
    reaction: nodalPeak(rows?.supports, r.reactions, x => Math.hypot(x.fx, x.fy, x.fz)),
  };
}

/** The change from `before`, in percent; null when there is nothing to compare against. */
export function percentChange(before: number, now: number): number | null {
  if (!Number.isFinite(before) || !Number.isFinite(now)) return null;
  if (before === 0) return now === 0 ? 0 : null;
  return ((now - before) / Math.abs(before)) * 100;
}
