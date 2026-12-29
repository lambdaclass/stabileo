import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, maintenanceRoofLive, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { MX_ADAPTER, SEISMIC_DEFAULTS, codeInput, groupOf, type Material, type NtcSeismicInput } from './inputs';
import { ntcRoofLive, ratiosOf, roofRow } from './ntc-loads';
import { NTC_SISMO } from './refs';
import { invalidField } from '../families/code-input-guard';

/** §6.2: the static method up to 30 m regular and 20 m irregular, 40 m and 30 m in Zone A. */
export function heightLimit(zone: 'A' | 'B' | 'C', irregular: boolean): number {
  return zone === 'A' ? (irregular ? 30 : 40) : (irregular ? 20 : 30);
}

/** Ec. 3.2.1 between Ta and Tb, the value §6.3 takes: Q' = 1 + (Q − 1)/√k. */
export const qPrime = (q: number, k: number): number => 1 + (q - 1) / Math.sqrt(k);

/** Ec. 3.3.1a with k2 = 0, T being on the plateau: R = k1 R0, R0 = 2.0 for masonry and for Q ≥ 3, 1.75 otherwise. */
export function overstrength(material: Material, q: number, k1: number): { r0: number; r: number } {
  const r0 = material === 'masonry' ? 2 : material === 'wood' ? 1.75 : q >= 3 ? 2 : 1.75;
  return { r0, r: material === 'concreteSteel' ? k1 * r0 : r0 };
}

/** Ec. 2.3.2: ea,i = [0.05 + 0.05 (i − 1)/(n − 1)] bi, storey i counted from the bottom. */
export const accidentalShare = (i: number, n: number): number => 0.05 + (n > 1 ? (0.05 * (i - 1)) / (n - 1) : 0);

/** Ec. 6.3.1: Fi = c/(Q'R') Wi hi ΣW/ΣWh. */
export function storeyForces(levels: ReadonlyArray<{ h: number; w: number }>, coefficient: number): number[] {
  const W = levels.reduce((s, l) => s + l.w, 0), Wh = levels.reduce((s, l) => s + l.w * l.h, 0);
  return levels.map((l) => (Wh > 0 ? (coefficient * l.w * l.h * W) / Wh : 0));
}

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

export function planNtcSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<NtcSeismicInput>(input, MX_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(given, {
    zone: ['A', 'B', 'C'], material: ['concreteSteel', 'masonry', 'wood'], k1: [0.8, 1, 1.25],
    q: (v) => typeof v === 'number' && v >= 1 && v <= 6,
  });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  if (groupOf(input) === 'A') return block('loads.ntc.seismic.blocked.groupA');
  const { zone, c, k } = given;
  if (!zone) return block('loads.ntc.seismic.blocked.zone');
  if (!(c !== undefined && c > 0) || !(k !== undefined && k > 0)) return block('loads.ntc.seismic.blocked.spectrum');
  const base = Math.min(...levels.map((l) => l.elevation));
  const hn = Math.max(...levels.map((l) => l.elevation)) - base;
  const limit = heightLimit(zone, !!given.irregular);
  if (hn > limit + 1e-9) return block('loads.ntc.seismic.blocked.height', { h: round(hn, 2), limit });
  const q = given.q ?? SEISMIC_DEFAULTS.q, material = given.material ?? SEISMIC_DEFAULTS.material, k1 = given.k1 ?? SEISMIC_DEFAULTS.k1;
  if (given.q === undefined) sink.assumptions.push(msg('loads.ntc.seismic.assumption.q', { q }));

  const floor = ratiosOf(input.occupancyKey)?.wa ?? 1;
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : roofRow(Math.tan(((input.roof?.slopeDeg ?? 0) * Math.PI) / 180) * 100);
  const roof = ratiosOf(roofKey)?.wa ?? floor;
  const weigh = familySeismicMass(input, levels, sink, -1);
  const atRoof = roof * maintenanceRoofLive(input.roof, ntcRoofLive);
  levels.forEach((l, i) => { if (l.elevation > base + 1e-6) weigh(i, floor, roof, 0, 0, atRoof); });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const W = elevated.reduce((s, x) => s + x.w, 0);
  if (W <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }

  const qp = qPrime(q, k), { r0, r } = overstrength(material, q, k1);
  const coefficient = c / (qp * r);
  sink.refs.push(NTC_SISMO('3.1.2', 'espectros con los parámetros básicos'), NTC_SISMO('3.2', 'factor Q′'), NTC_SISMO('3.3', 'factor de sobre-resistencia'), NTC_SISMO('6.2', 'requisitos del método estático'), NTC_SISMO('6.3', 'fuerzas laterales de diseño'), NTC_SISMO('2.3', 'efectos de torsión'));
  sink.derivation.push(msg('loads.ntc.seismic.derivation.mass', { waL: round(floor, 3), waLr: round(roof, 3), w: round(W, 1) }));
  for (const x of elevated) sink.derivation.push(msg('loads.ntc.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));
  sink.derivation.push(msg('loads.ntc.seismic.derivation.coefficient', {
    c, k, q, qp: round(qp, 3), r0, k1: material === 'concreteSteel' ? k1 : 1, r: round(r, 3), coefficient: round(coefficient, 4), h: round(hn, 2), limit,
  }));
  const levelsHW = elevated.map((e) => ({ h: e.l.elevation - base, w: e.w }));
  const forces = storeyForces(levelsHW, coefficient);
  const v = forces.reduce((s, f) => s + f, 0);
  elevated.forEach((e, j) => sink.derivation.push(msg('loads.ntc.seismic.derivation.storey', { level: round(e.l.elevation, 2), f: round(forces[j]!, 2) })));
  sink.derivation.push(msg('loads.ntc.seismic.derivation.torsion'));

  const extent = (ids: number[], cc: 'x' | 'y') => {
    const vals = ids.map((id) => input.model.nodes.get(id)?.[cc]).filter((n): n is number => n !== undefined);
    return vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  };
  const n = elevated.length;
  for (const axis of ['x', 'y'] as const) {
    if (!dirs[axis]) continue;
    const other = axis === 'x' ? 'y' : 'x';
    const shear = forces.map((_, j) => forces.slice(j).reduce((s, f) => s + f, 0));
    const ma = elevated.map((e, j) => shear[j]! * accidentalShare(j + 1, n) * extent(e.l.nodeIds, other));
    for (const sign of [1, -1]) {
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'E', nameKey: 'loads.ntc.seismic.case', nameParams: { dir: axis.toUpperCase(), sign: sign > 0 ? '+' : '−' } });
      elevated.forEach((e, j) => {
        const mt = sign * (ma[j]! - (ma[j + 1] ?? 0));
        for (const nd of seismicLevelLoads(input.model.nodes, e.l, axis === 'x' ? forces[j]! : 0, axis === 'y' ? forces[j]! : 0, mt)) {
          sink.nodal.push({ nodeId: nd.nodeId, caseType: 'E', caseIndex: index, fx: nd.fx, fy: nd.fy, fz: 0, ...(nd.mz ? { mz: nd.mz } : {}) });
        }
      });
    }
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.ntc.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.ntc.seismic.note.notCovered'));
  out.seismicWeight = derived(W, [NTC_SISMO('6.3')], 'kN');
  out.baseShear = derived(v, [NTC_SISMO('6.3')], 'kN');
  out.seismicDetail = { source: 'manual', stories: [], c: v / W, t: 0, ta: 0, r: qp * r } as SeismicPlanDetail;
  return out;
}

/** The seismic weight takes the instantaneous live load Wa (§6.1.2.1 b). */
export const ntcLiveInMass = (occupancy: string): number => ratiosOf(occupancy)?.wa ?? 1;
