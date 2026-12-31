// Diagram calculation: M(x), V(x), N(x) along each element
// Given end forces and distributed load, compute intermediate values

import { computeDeformedShape as wasmComputeDeformedShape } from './wasm-solver';
import { chordMoment, checkedCurveValue, curveExtrema, diagramCurvePoints, diagramLineValue, distributedActionTerms, fullSpanFallback, indexDiagramExtrema, memberDiagram, unavailableDiagramExtrema, type DiagramStation } from './member-diagram';

export interface DiagramPoint extends DiagramStation {
  /** World coordinates */
  x: number;
  y: number;
  /** Value at this point */
  value: number;
}

export interface ElementDiagram {
  elementId: number;
  points: DiagramPoint[];
  maxValue: number;
  minValue: number;
  /** Position of max absolute value (for label) */
  maxAbsT: number;
  maxAbsValue: number;
}

type PlanarKind = 'moment' | 'shear' | 'axial';

type PlanarForces = {
  mStart: number; mEnd: number; vStart: number; vEnd: number; nStart: number; nEnd: number;
  qI: number; qJ: number; length: number;
  pointLoads?: Array<{ a: number; p: number; px?: number; my?: number }>;
  distributedLoads?: Array<{ qI: number; qJ: number; a: number; b: number }>;
  distributedLoadsX?: Array<{ qI: number; qJ: number; a: number; b: number }>;
};

export function planarCurve(kind: PlanarKind, ef: PlanarForces) {
  const { length } = ef;
  const points = [...(ef.pointLoads ?? [])].sort((a, b) => a.a - b.a);
  if (kind === 'axial') {
    const loads = ef.distributedLoadsX ?? [];
    const axial = points.filter(p => p.px).map(p => ({ a: p.a, jump: -p.px! }));
    const pointTotal = axial.reduce((sum, p) => sum - p.jump, 0);
    const distributedTotal = loads.reduce((sum, load) => sum + distributedActionTerms(load, length)[0], 0);
    return memberDiagram(length, ef.nStart, ef.nEnd + pointTotal + distributedTotal - ef.nStart, loads, axial, 'force', -1);
  }
  const loads = fullSpanFallback(length, ef.distributedLoads, ef.qI, ef.qJ);
  if (kind === 'shear') return memberDiagram(length, ef.vStart, 0, loads, points.map(p => ({ a: p.a, jump: p.p })));
  const jumps = points.map(p => ({ a: p.a, jump: p.my ?? 0, slope: -p.p }));
  return memberDiagram(length, ef.mStart, chordMoment(length, { start: ef.mStart, end: ef.mEnd, rate: -ef.vStart, axial: [ef.nStart, ef.nEnd] }, loads, jumps, -1), loads, jumps, 'moment', -1, -ef.vStart);
}

function buildDiagram(
  kind: PlanarKind,
  ef: PlanarForces,
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
): ElementDiagram {
  const curve = planarCurve(kind, ef);
  const points: DiagramPoint[] = [];
  let maxVal = -Infinity, minVal = Infinity;
  let maxAbsT = 0, maxAbsValue = 0;

  for (const point of diagramCurvePoints(curve, curveExtrema(curve, ef.length))) {
    const { t, value } = point;
    const x = nodeIx + t * (nodeJx - nodeIx);
    const y = nodeIy + t * (nodeJy - nodeIy);

    points.push({ ...point, x, y });

    if (value > maxVal) maxVal = value;
    if (value < minVal) minVal = value;
    if (Math.abs(value) > Math.abs(maxAbsValue)) {
      maxAbsT = t;
      maxAbsValue = value;
    }
  }

  return { elementId: 0, points, maxValue: maxVal, minValue: minVal, maxAbsT, maxAbsValue };
}

export function computeElementDiagram(
  kind: 'moment' | 'shear' | 'axial',
  ef: Parameters<typeof computeDiagramValueAt>[2],
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
): ElementDiagram {
  return buildDiagram(kind, ef, nodeIx, nodeIy, nodeJx, nodeJy);
}

/**
 * Compute moment diagram M(x) along element (full-length loads only: `qI`, `qJ`)
 */
export function computeMomentDiagram(
  mStart: number, _mEnd: number,
  vStart: number, qI: number, qJ: number,
  length: number,
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
  pointLoads: Array<{ a: number; p: number; px?: number; my?: number }> = [],
): ElementDiagram {
  const ef = { mStart, mEnd: _mEnd, vStart, vEnd: 0, nStart: 0, nEnd: 0, qI, qJ, length, pointLoads };
  return buildDiagram('moment', ef, nodeIx, nodeIy, nodeJx, nodeJy);
}

/**
 * Compute shear diagram V(x)
 */
export function computeShearDiagram(
  vStart: number, qI: number, qJ: number,
  length: number,
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
  pointLoads: Array<{ a: number; p: number; px?: number; my?: number }> = [],
): ElementDiagram {
  const ef = { mStart: 0, mEnd: 0, vStart, vEnd: 0, nStart: 0, nEnd: 0, qI, qJ, length, pointLoads };
  return buildDiagram('shear', ef, nodeIx, nodeIy, nodeJx, nodeJy);
}

/**
 * Compute axial force diagram N(x)
 */
export function computeAxialDiagram(
  nStart: number, nEnd: number,
  length: number,
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
  pointLoads: Array<{ a: number; p: number; px?: number; my?: number }> = [],
): ElementDiagram {
  const ef = { mStart: 0, mEnd: 0, vStart: 0, vEnd: 0, nStart, nEnd, qI: 0, qJ: 0, length, pointLoads };
  return buildDiagram('axial', ef, nodeIx, nodeIy, nodeJx, nodeJy);
}

/**
 * Compute the value of a diagram (M, V, or N) at a given normalized position t ∈ [0,1]
 */
export function computeDiagramValueAt(kind: PlanarKind, t: number, ef: PlanarForces, right = false): number {
  const { length } = ef;
  if (!(length > 0 && Number.isFinite(length))) throw unavailableDiagramExtrema();
  if (kind === 'axial') {
    if (!ef.distributedLoadsX?.length && !ef.pointLoads?.some(p => p.px)) {
      return diagramLineValue(ef.nStart, ef.nEnd - ef.nStart, 0, t * length, t);
    }
  } else if (!ef.distributedLoads?.length && !ef.pointLoads?.length && !ef.qI && !ef.qJ) {
    if (kind === 'shear') return diagramLineValue(ef.vStart, 0, 0, t * length, t);
    const change = chordMoment(length, { start: ef.mStart, end: ef.mEnd, rate: -ef.vStart, axial: [ef.nStart, ef.nEnd] }, [], [], -1);
    return diagramLineValue(ef.mStart, change, -ef.vStart, t * length, t);
  }
  const curve = planarCurve(kind, ef);
  const station = { t, right };
  if (!curve.hasDistributedActions) return curve.value(station);
  return checkedCurveValue(curve, station, indexDiagramExtrema(curveExtrema(curve, length, t)));
}

export function prepareDiagramValueAt(kind: PlanarKind, ef: PlanarForces): (t: number) => number {
  const curve = planarCurve(kind, ef);
  if (!curve.hasDistributedActions) return t => curve.value({ t });
  let extrema: ReturnType<typeof indexDiagramExtrema> | undefined;
  return t => {
    extrema ??= indexDiagramExtrema(curveExtrema(curve, ef.length));
    return checkedCurveValue(curve, { t }, extrema);
  };
}

type PlanarRecoveryRequest = {
  nodeIx: number; nodeIy: number; nodeJx: number; nodeJy: number;
  uIx: number; uIy: number; rIz: number; uJx: number; uJy: number; rJz: number;
  length: number; hingeStart: boolean; hingeEnd: boolean;
  ei: number | undefined; gas: number | undefined;
  loadQi: number | undefined; loadQj: number | undefined;
  loadPoints: Array<{ a: number; p: number; my?: number }> | undefined;
  distLoads: Array<{ qI: number; qJ: number; a: number; b: number }> | undefined;
};

function planarRecoveryRequest({ distLoads, loadPoints, ...input }: PlanarRecoveryRequest) {
  return { ...input, scale: 1, loadPoints: loadPoints ?? [],
    distLoads: (distLoads?.length ? distLoads : [{ qI: input.loadQi ?? 0, qJ: input.loadQj ?? 0, a: 0, b: input.length }])
      .map(d => [d.qI, d.qJ, d.a, d.b]) };
}

export function computeDeformedShape(
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
  uIx: number, uIy: number, rIz: number,
  uJx: number, uJy: number, rJz: number,
  scale: number,
  length: number,
  hingeStart: boolean = false,
  hingeEnd: boolean = false,
  EI?: number,
  loadQI?: number,
  loadQJ?: number,
  loadPoints?: Array<{ a: number; p: number; my?: number }>,
  distLoads?: Array<{ qI: number; qJ: number; a: number; b: number }>,
  gas?: number,
): { x: number; y: number }[] {
  return wasmComputeDeformedShape({ ...planarRecoveryRequest({
    nodeIx, nodeIy, nodeJx, nodeJy, uIx, uIy, rIz, uJx, uJy, rJz,
    length, hingeStart, hingeEnd, ei: EI, gas, loadQi: loadQI, loadQj: loadQJ, loadPoints, distLoads,
  }), scale });
}

/**
 * Compute the actual displacement (ux, uz in metres) at parameter t ∈ [0,1]
 * along an element, using Hermite cubic + particular solution.
 *
 * Unlike linear interpolation, this correctly captures mid-span deflection
 * even when both end-nodes have zero displacement (e.g. simply supported beam).
 */
export function computeDisplacementAt(
  t: number,
  nodeIx: number, nodeIy: number,
  nodeJx: number, nodeJy: number,
  uIx: number, uIy: number, rIz: number,
  uJx: number, uJy: number, rJz: number,
  length: number,
  hingeStart: boolean = false,
  hingeEnd: boolean = false,
  EI?: number,
  loadQI?: number,
  loadQJ?: number,
  loadPoints?: Array<{ a: number; p: number; my?: number }>,
  distLoads?: Array<{ qI: number; qJ: number; a: number; b: number }>,
  gas?: number,
): { ux: number; uz: number; ry: number } {
  if (length < 1e-12) return { ux: uIx, uz: uIy, ry: rIz };
  const sample = wasmComputeDeformedShape({ ...planarRecoveryRequest({
    nodeIx, nodeIy, nodeJx, nodeJy, uIx, uIy, rIz, uJx, uJy, rJz,
    length, hingeStart, hingeEnd, ei: EI, gas, loadQi: loadQI, loadQj: loadQJ, loadPoints, distLoads,
  }), displacementsOnly: true, positions: [Math.max(0, Math.min(1, t))] })[0];
  if (!sample || !Number.isFinite(sample.ux) || !Number.isFinite(sample.uz) || !Number.isFinite(sample.ry)) {
    throw new Error('Member displacement recovery did not return finite displacement and rotation.');
  }
  return sample;
}

export function envelopeExtrema(data?: { elements: { elementId: number; tPositions: number[]; posValues: number[]; negValues: number[] }[] }) {
  const ranges = new Map<number, { minValue: number; maxValue: number }>();
  for (const { elementId, tPositions, posValues, negValues } of data?.elements ?? []) {
    if (!Array.isArray(tPositions) || !Array.isArray(posValues) || !Array.isArray(negValues) ||
        tPositions[0] !== 0 || tPositions.at(-1) !== 1 ||
        tPositions.length !== posValues.length || tPositions.length !== negValues.length) continue;
    let maxValue = 0, minValue = 0;
    const valid = tPositions.every((station, i) => {
      const positive = posValues[i], negative = negValues[i];
      if (!Number.isFinite(station) || (i > 0 && station < tPositions[i - 1]!) || !Number.isFinite(positive) || !Number.isFinite(negative) || positive < 0 || negative > 0) return false;
      maxValue = Math.max(maxValue, positive);
      minValue = Math.min(minValue, negative);
      return true;
    });
    if (valid) ranges.set(elementId, { maxValue, minValue });
  }
  return ranges;
}
