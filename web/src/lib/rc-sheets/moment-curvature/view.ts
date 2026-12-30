import type { CurvaturePoint, MomentCurvature } from '../../engine/moment-curvature-types';

export type CurveEvent = 'cracking' | 'firstYield' | 'nominal' | 'spalling' | 'peak' | 'ultimate';
export interface MarkedPoint { event: CurveEvent; point: CurvaturePoint }

const ORDER: readonly CurveEvent[] = ['cracking', 'firstYield', 'nominal', 'spalling', 'peak', 'ultimate'];

/** What happens along the curve, in the order it happens. */
export function eventsOf(c: MomentCurvature): MarkedPoint[] {
  const at = (e: CurveEvent) => (e === 'ultimate' ? c.ultimate?.point : c[e]) ?? null;
  return ORDER.flatMap((event) => { const point = at(event); return point ? [{ event, point }] : []; })
    .sort((p, q) => p.point.curvature - q.point.curvature || ORDER.indexOf(p.event) - ORDER.indexOf(q.event));
}

/** The point of the curve at a curvature, between the two computed round it. */
export function pointAt(points: readonly CurvaturePoint[], curvature: number): CurvaturePoint | null {
  if (!points.length) return null;
  const j = points.findIndex((p) => p.curvature >= curvature);
  if (j <= 0) return points[j < 0 ? points.length - 1 : 0]!;
  const a = points[j - 1]!, b = points[j]!, k = (curvature - a.curvature) / (b.curvature - a.curvature), mix = (x: number, y: number) => x + (y - x) * k;
  return {
    curvature, moment: mix(a.moment, b.moment), transverse: mix(a.transverse, b.transverse), edgeStrain: mix(a.edgeStrain, b.edgeStrain),
    coreStrain: mix(a.coreStrain, b.coreStrain), barStrain: mix(a.barStrain, b.barStrain), neutralAxis: a.neutralAxis === null || b.neutralAxis === null ? null : mix(a.neutralAxis, b.neutralAxis),
  };
}

export interface CurveReading {
  ductility: number | null;
  /** kN·m, of the idealised curve. */
  moment: number | null;
  /** Of the slope to the first yield over the uncracked concrete's. */
  stiffnessShare: number | null;
}

export const readingOf = (c: MomentCurvature): CurveReading => ({
  ductility: c.bilinear?.ductility ?? null, moment: c.bilinear?.moment ?? null, stiffnessShare: c.bilinear && c.grossStiffness > 0 ? c.bilinear.stiffness / c.grossStiffness : null,
});

/** The curve as text a spreadsheet pastes: one row per computed point, columns parted by tabs. */
export function curveTable(c: MomentCurvature, headers: readonly string[], fmt: (v: number, digits: number) => string): string {
  const rows = c.points.map((p) => [fmt(p.curvature * 1000, 4), fmt(p.moment, 2), fmt(p.edgeStrain * 1000, 4), fmt(p.barStrain * 1000, 4), p.neutralAxis === null ? '' : fmt(p.neutralAxis * 100, 2)].join('\t'));
  return [headers.join('\t'), ...rows].join('\n');
}
