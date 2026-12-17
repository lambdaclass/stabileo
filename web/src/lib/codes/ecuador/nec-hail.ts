import { msg, round } from '../message';
import type { LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { GravityLayout } from '../../engine/loads/plan-gravity';
import { roofMembers } from '../../engine/loads/wind-cases';
import { onSnowRoof } from '../../engine/loads/snow-roof-surfaces';
import { snowSlopes } from '../../engine/loads/snow-loads';
import { EC_ADAPTER, codeInput, type NecHailInput } from './inputs';
import { NEC_CG } from './refs';

export const HAIL_ALTITUDE_M = 1500;
/** §3.2.5: ρ of hail, 1000 kg/m³, as a weight. */
export const HAIL_WEIGHT_KNM3 = 9.81;

/** §3.2.5: the minimum hail load by roof slope in percent: 1.0 kN/m² under 5 %, 0.50 under 15 %, none given above. */
export function hailMinimum(slopePercent: number): number {
  return slopePercent < 5 ? 1.0 : slopePercent < 15 ? 0.5 : 0;
}

export function hailLoad(slopePercent: number, depthM: number): number {
  return Math.max(HAIL_WEIGHT_KNM3 * Math.max(0, depthM), hailMinimum(slopePercent));
}

export function planNecHail(input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean {
  if (!input.snow?.enabled) return false;
  const hi = codeInput<NecHailInput>(input, EC_ADAPTER.snow);
  if (!Number.isFinite(hi.altitudeM)) { sink.blockedKeys.push(msg('loads.nec.hail.blocked.altitude')); return false; }
  const refs = [NEC_CG('3.2.5', 'cargas de granizo')];
  if (hi.altitudeM! <= HAIL_ALTITUDE_M) {
    sink.refs.push(...refs);
    sink.derivation.push(msg('loads.nec.hail.derivation.below', { altitude: round(hi.altitudeM!, 0), limit: HAIL_ALTITUDE_M }));
    return false;
  }
  const chosen = input.snow.roof ? new Set(input.snow.roof) : undefined;
  const roof = roofMembers(input.model, chosen);
  if (!roof.length) { sink.unsupportedKeys.push(msg(chosen ? 'snow.note.emptyRegion' : 'snow.note.noRoof')); return false; }
  const ids = new Set(roof.map((r) => r.id));
  const depth = hi.depthM ?? 0;
  sink.refs.push(...refs);
  sink.derivation.push(msg('loads.nec.hail.derivation.site', { altitude: round(hi.altitudeM!, 0), limit: HAIL_ALTITUDE_M, depth: round(depth, 3), gamma: HAIL_WEIGHT_KNM3 }));
  const slopes = snowSlopes(input.model, layout);
  const seen = new Map<string, { percent: number; min: number; s: number }>();
  const pressure = (id: number, panel?: number) => {
    const deg = slopes.of(id, panel);
    const percent = Math.tan((deg * Math.PI) / 180) * 100;
    const s = hailLoad(percent, depth);
    const min = hailMinimum(percent);
    seen.set(`${round(percent, 1)}|${min}|${s}`, { percent: round(percent, 1), min, s });
    return s;
  };
  const index = sink.cases.length;
  const before = sink.distributed.length + sink.nodal.length;
  if (layout) {
    for (const pc of layout.pieces) {
      if (!onSnowRoof(layout, pc, chosen && ids)) continue;
      const p = pressure(pc.elementId, pc.panel);
      if (p > 0) sink.distributed.push({ elementId: pc.elementId, caseType: 'S', caseIndex: index, q: -p * pc.wI, qJ: -p * pc.wJ, ...(pc.a !== undefined ? { a: pc.a, b: pc.b } : {}), frame: 'projected' });
    }
    for (const pt of layout.points) {
      if (!onSnowRoof(layout, pt, chosen && ids)) continue;
      const p = pressure(pt.elementId, pt.panel);
      if (p > 0) sink.nodal.push({ nodeId: pt.nodeId, caseType: 'S', caseIndex: index, fx: 0, fy: 0, fz: -p * pt.w, carrier: pt.elementId });
    }
    for (const w of layout.widthMembers) {
      if (!(chosen ? ids.has(w.elementId) : layout.roof.has(w.elementId))) continue;
      if (w.spans?.length === 0) continue;
      const p = pressure(w.elementId);
      if (!(p > 0)) continue;
      if (!w.spans) { sink.distributed.push({ elementId: w.elementId, caseType: 'S', caseIndex: index, q: -p * input.tributaryWidth, frame: 'projected' }); continue; }
      for (const s of w.spans) sink.distributed.push({ elementId: w.elementId, caseType: 'S', caseIndex: index, q: -p * s.width, a: s.t0 * w.length, b: s.t1 * w.length, frame: 'projected' });
    }
    if (layout.roofQuads.size > 0) sink.unsupportedKeys.push(msg('loads.nec.hail.note.shells'));
  } else {
    for (const id of ids) {
      const p = pressure(id);
      if (p > 0) sink.distributed.push({ elementId: id, caseType: 'S', caseIndex: index, q: -p * input.tributaryWidth, frame: 'projected' });
    }
  }
  for (const { percent, min, s } of [...seen.values()].sort((a, b) => a.percent - b.percent || b.min - a.min)) sink.derivation.push(msg('loads.nec.hail.derivation.slope', { percent, min, s: round(s, 3) }));
  if (sink.distributed.length + sink.nodal.length === before) { sink.derivation.push(msg('loads.nec.hail.derivation.none')); return false; }
  const values = new Set([...seen.values()].map((v) => v.s));
  const uniform = values.size === 1 ? values.values().next().value : undefined;
  sink.cases.push({ existingId: null, type: 'S', nameKey: uniform === undefined ? 'loads.nec.hail.caseVariable' : 'loads.nec.hail.case',
    ...(uniform === undefined ? {} : { nameParams: { s: round(uniform, 3) } }) });
  sink.unsupportedKeys.push(msg('loads.nec.hail.note.eaves'));
  return true;
}
