import { msg, round } from '../message';
import type { LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { GravityLayout } from '../../engine/loads/plan-gravity';
import { roofMembers } from '../../engine/loads/wind-cases';
import { onSnowRoof } from '../../engine/loads/snow-roof-surfaces';
import { snowSlopes } from '../../engine/loads/snow-loads';
import { groupOf, type Group } from './inputs';
import { NTC_CRITERIOS } from './refs';

/** Tabla 7.3.2.2: accumulated hail height Hs (m) by group. */
export const HAIL_HEIGHT: Readonly<Record<Group, number>> = { A: 0.165, B: 0.125, temporary: 0.09 };
export const HAIL_MIN_KNM2 = 0.25;

/** Tabla 7.3.2.3: Cs = 1 below 5°, 1 − (m − 5°)/65° up to 70°, 0 beyond. */
export function slopeFactor(deg: number): number {
  return deg < 5 ? 1 : deg <= 70 ? 1 - (deg - 5) / 65 : 0;
}

/** Ec. 7.3.2.1: Wg = 9.0 Hs Cs, not below 0.25 kN/m². */
export function hailLoad(group: Group, deg: number): number {
  return Math.max(9 * HAIL_HEIGHT[group] * slopeFactor(deg), HAIL_MIN_KNM2);
}

export function planNtcHail(input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean {
  if (!input.snow?.enabled) return false;
  const group = groupOf(input);
  const chosen = input.snow.roof ? new Set(input.snow.roof) : undefined;
  const roof = roofMembers(input.model, chosen);
  if (!roof.length) { sink.unsupportedKeys.push(msg(chosen ? 'snow.note.emptyRegion' : 'snow.note.noRoof')); return false; }
  const ids = new Set(roof.map((r) => r.id));
  sink.refs.push(NTC_CRITERIOS('7.3.2', 'carga uniforme debido a granizo'), NTC_CRITERIOS('Tabla 7.3.2.2', 'Hs'), NTC_CRITERIOS('Tabla 7.3.2.3', 'Cs'));
  sink.derivation.push(msg('loads.ntc.hail.derivation.hs', { group: msg(`loads.ntc.basis.group.${group}`), hs: HAIL_HEIGHT[group] }));
  const slopes = snowSlopes(input.model, layout);
  const seen = new Map<number, number>();
  const pressure = (id: number, panel?: number) => {
    const deg = slopes.of(id, panel);
    const s = hailLoad(group, deg);
    seen.set(round(deg, 1), s);
    return s;
  };
  const index = sink.cases.length;
  const before = sink.distributed.length + sink.nodal.length;
  if (layout) {
    for (const pc of layout.pieces) {
      if (!onSnowRoof(layout, pc, chosen && ids)) continue;
      const p = pressure(pc.elementId, pc.panel);
      sink.distributed.push({ elementId: pc.elementId, caseType: 'S', caseIndex: index, q: -p * pc.wI, qJ: -p * pc.wJ, ...(pc.a !== undefined ? { a: pc.a, b: pc.b } : {}), frame: 'projected' });
    }
    for (const pt of layout.points) {
      if (!onSnowRoof(layout, pt, chosen && ids)) continue;
      const p = pressure(pt.elementId, pt.panel);
      sink.nodal.push({ nodeId: pt.nodeId, caseType: 'S', caseIndex: index, fx: 0, fy: 0, fz: -p * pt.w, carrier: pt.elementId });
    }
    for (const w of layout.widthMembers) {
      if (!(chosen ? ids.has(w.elementId) : layout.roof.has(w.elementId))) continue;
      if (w.spans?.length === 0) continue;
      const p = pressure(w.elementId);
      if (!w.spans) { sink.distributed.push({ elementId: w.elementId, caseType: 'S', caseIndex: index, q: -p * input.tributaryWidth, frame: 'projected' }); continue; }
      for (const s of w.spans) sink.distributed.push({ elementId: w.elementId, caseType: 'S', caseIndex: index, q: -p * s.width, a: s.t0 * w.length, b: s.t1 * w.length, frame: 'projected' });
    }
    if (layout.roofQuads.size > 0) sink.unsupportedKeys.push(msg('loads.ntc.hail.note.shells'));
  } else {
    for (const id of ids) sink.distributed.push({ elementId: id, caseType: 'S', caseIndex: index, q: -pressure(id) * input.tributaryWidth, frame: 'projected' });
  }
  for (const [deg, s] of [...seen].sort((a, b) => a[0] - b[0])) sink.derivation.push(msg('loads.ntc.hail.derivation.slope', { deg, cs: round(slopeFactor(deg), 3), s: round(s, 3) }));
  if (sink.distributed.length + sink.nodal.length === before) return false;
  const values = new Set(seen.values());
  const uniform = values.size === 1 ? values.values().next().value : undefined;
  sink.cases.push({ existingId: null, type: 'S', nameKey: uniform === undefined ? 'loads.ntc.hail.caseVariable' : 'loads.ntc.hail.case', ...(uniform === undefined ? {} : { nameParams: { s: round(uniform, 3) } }) });
  sink.unsupportedKeys.push(msg('loads.ntc.hail.note.ponding'));
  return true;
}
