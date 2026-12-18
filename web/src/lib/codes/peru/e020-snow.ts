import { msg, round } from '../message';
import type { LoadPlanInput, PlanSink } from '../../engine/loads/load-plan';
import type { GravityLayout } from '../../engine/loads/plan-gravity';
import { roofMembers } from '../../engine/loads/wind-cases';
import { onSnowRoof } from '../../engine/loads/snow-roof-surfaces';
import { snowSlopes } from '../../engine/loads/snow-loads';
import { PE_ADAPTER, codeInput, type PeSnowInput } from './inputs';
import { E020 } from './refs';

export const QS_MIN_KNM2 = 0.4;

/** 11.3: Qt = Qs up to 15°, 0.80 Qs to 30°, Cs 0.80 Qs beyond with Cs = 1 − 0.025 (θ − 30°). */
export function roofSnow(qs: number, slopeDeg: number): number {
  if (slopeDeg <= 15 + 1e-9) return qs;
  if (slopeDeg <= 30 + 1e-9) return 0.8 * qs;
  return Math.max(0, 1 - 0.025 * (slopeDeg - 30)) * 0.8 * qs;
}

export function planPeSnow(input: LoadPlanInput, sink: PlanSink, layout?: GravityLayout): boolean {
  if (!input.snow?.enabled) return false;
  const si = codeInput<PeSnowInput>(input, PE_ADAPTER.snow);
  const refs = [E020('11.2', 'carga básica de nieve sobre el suelo'), E020('11.3', 'carga de nieve sobre los techos')];
  if (si.qs === undefined) { sink.blockedKeys.push(msg('loads.pe.snow.blocked.qs', { min: QS_MIN_KNM2 })); return false; }
  if (!(si.qs > 0)) { sink.blockedKeys.push(msg('loads.pe.snow.blocked.positive')); return false; }
  const qs = Math.max(si.qs, QS_MIN_KNM2);
  const chosen = input.snow.roof ? new Set(input.snow.roof) : undefined;
  const roof = roofMembers(input.model, chosen);
  if (!roof.length) { sink.unsupportedKeys.push(msg(chosen ? 'snow.note.emptyRegion' : 'snow.note.noRoof')); return false; }
  const ids = new Set(roof.map((r) => r.id));
  sink.refs.push(...refs);
  sink.derivation.push(msg(si.qs < QS_MIN_KNM2 ? 'loads.pe.snow.derivation.raised' : 'loads.pe.snow.derivation.qs', { qs: round(si.qs, 3), min: QS_MIN_KNM2 }));
  const slopes = snowSlopes(input.model, layout);
  const seen = new Map<number, number>();
  const pressure = (id: number, panel?: number) => {
    const deg = slopes.of(id, panel);
    const s = roofSnow(qs, deg);
    if (s > 0) seen.set(round(deg, 1), s);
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
    if (layout.roofQuads.size > 0) sink.unsupportedKeys.push(msg('loads.pe.snow.note.shells'));
  } else {
    for (const id of ids) {
      const p = pressure(id);
      if (p > 0) sink.distributed.push({ elementId: id, caseType: 'S', caseIndex: index, q: -p * input.tributaryWidth, frame: 'projected' });
    }
  }
  for (const [deg, s] of [...seen].sort((a, b) => a[0] - b[0])) sink.derivation.push(msg('loads.pe.snow.derivation.slope', { deg, s: round(s, 3) }));
  if (sink.distributed.length + sink.nodal.length === before) { sink.derivation.push(msg('loads.pe.snow.derivation.none')); return false; }
  const values = new Set(seen.values());
  const uniform = values.size === 1 ? values.values().next().value : undefined;
  sink.cases.push({ existingId: null, type: 'S', nameKey: uniform === undefined ? 'loads.pe.snow.caseVariable' : 'loads.pe.snow.case',
    ...(uniform === undefined ? {} : { nameParams: { s: round(uniform, 3) } }) });
  if ([...seen.keys()].some((deg) => deg > 15)) sink.unsupportedKeys.push(msg('loads.pe.snow.note.unbalanced'));
  return true;
}
