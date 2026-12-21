import { msg, round } from '../message';
import type { LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { GravityLayout } from '../../engine/loads/plan-gravity';
import { roofMembers } from '../../engine/loads/wind-cases';
import { onSnowRoof } from '../../engine/loads/snow-roof-surfaces';
import { snowSlopes } from '../../engine/loads/snow-loads';
import { CO_ADAPTER, codeInput, type NsrHailInput } from './inputs';
import { NSR_B } from './refs';

export const HAIL_ALTITUDE_M = 2000;
export const HAIL_KNM2 = 1.0;
export const HAIL_STEEP_KNM2 = 0.5;
export const HAIL_SLOPE_DEG = 15;

/** B.4.8.3.2: 1.0 kN/m², which roofs steeper than 15° may take as 0.5 kN/m². */
export function hailLoad(slopeDeg: number): number {
  return slopeDeg > HAIL_SLOPE_DEG + 1e-9 ? HAIL_STEEP_KNM2 : HAIL_KNM2;
}

export function planNsrHail(input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean {
  if (!input.snow?.enabled) return false;
  const hi = codeInput<NsrHailInput>(input, CO_ADAPTER.snow);
  const refs = [NSR_B('B.4.8.3', 'carga de granizo')];
  if (!hi.required && !(hi.altitudeM! >= 0)) { sink.blockedKeys.push(msg('loads.nsr.hail.blocked.altitude')); return false; }
  if (!hi.required && hi.altitudeM! <= HAIL_ALTITUDE_M) {
    sink.refs.push(...refs);
    sink.derivation.push(msg('loads.nsr.hail.derivation.below', { altitude: round(hi.altitudeM!, 0), limit: HAIL_ALTITUDE_M }));
    return false;
  }
  const chosen = input.snow.roof ? new Set(input.snow.roof) : undefined;
  const roof = roofMembers(input.model, chosen);
  if (!roof.length) { sink.unsupportedKeys.push(msg(chosen ? 'snow.note.emptyRegion' : 'snow.note.noRoof')); return false; }
  const ids = new Set(roof.map((r) => r.id));
  sink.refs.push(...refs);
  sink.derivation.push(hi.required
    ? msg('loads.nsr.hail.derivation.required')
    : msg('loads.nsr.hail.derivation.site', { altitude: round(hi.altitudeM!, 0), limit: HAIL_ALTITUDE_M }));
  const slopes = snowSlopes(input.model, layout);
  const seen = new Map<number, number>();
  const pressure = (id: number, panel?: number) => {
    const deg = slopes.of(id, panel);
    const s = hailLoad(deg);
    seen.set(round(deg, 1), s);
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
    if (layout.roofQuads.size > 0) sink.unsupportedKeys.push(msg('loads.nsr.hail.note.shells'));
  } else {
    for (const id of ids) {
      const p = pressure(id);
      if (p > 0) sink.distributed.push({ elementId: id, caseType: 'S', caseIndex: index, q: -p * input.tributaryWidth, frame: 'projected' });
    }
  }
  for (const [deg, s] of [...seen].sort((a, b) => a[0] - b[0])) sink.derivation.push(msg('loads.nsr.hail.derivation.slope', { deg, limit: HAIL_SLOPE_DEG, s: round(s, 3) }));
  if (sink.distributed.length + sink.nodal.length === before) { sink.derivation.push(msg('loads.nsr.hail.derivation.none')); return false; }
  const values = new Set(seen.values());
  const uniform = values.size === 1 ? values.values().next().value : undefined;
  sink.cases.push({ existingId: null, type: 'S', nameKey: uniform === undefined ? 'loads.nsr.hail.caseVariable' : 'loads.nsr.hail.case',
    ...(uniform === undefined ? {} : { nameParams: { s: round(uniform, 3) } }) });
  sink.unsupportedKeys.push(msg('loads.nsr.hail.note.ponding'));
  return true;
}
