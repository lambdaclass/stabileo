import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, maintenanceRoofLive, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { invalidField } from '../families/code-input-guard';
import { CATEGORIES, CL_ADAPTER, SEISMIC_DEFAULTS, SITES, ZONES, categoryOf, codeInput, type ClBasisInput, type ClSeismicInput } from './inputs';
import { clCrowded, clPartition, clRoofLive, findClOccupancy } from './nch1537-loads';
import { N433 } from './refs';
import { comuna } from './nch433-comunas';
import { IMPORTANCE, SITE, SYSTEMS, ZONE_A0, findSystem, seismicCoefficient, staticScope, storeyForces, systemRefusal, type Governs } from './nch433-spectrum';

/** 6.2.8, times Zk/H at each level. */
export const ACCIDENTAL = 0.1;
export const ONE_STOREY_SHARE = 0.8;
export const LIVE_SHARE = 0.25;
export const CROWDED_SHARE = 0.5;

export interface ClDetail {
  zone: number; a0: number; importance: number; site: string; s: number; height: number;
  byAxis: Partial<Record<'x' | 'y', { t: number | null; c: number; r: number; governs: Governs; v: number; forces: number[] }>>;
}
export type ClPlanDetail = SeismicPlanDetail & { cl: ClDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** 5.5.1: 25 % of the live load, 50 % where people or goods usually crowd. */
export const clLiveInMass = (occupancy: string, input?: Pick<LoadPlanInput, 'codeInputs'>): number => {
  const crowded = input ? codeInput<ClSeismicInput>(input, CL_ADAPTER.seismic).crowded : undefined;
  return crowded ?? clCrowded().has(occupancy) ? CROWDED_SHARE : LIVE_SHARE;
};

export function planClSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<ClSeismicInput>(input, CL_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const keys = SYSTEMS.map((s) => s.key), positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const invalid = invalidField(given, { nchZone: [...ZONES], site: [...SITES], system: keys, systemY: keys, tx: positive, ty: positive })
    ?? invalidField(codeInput<ClBasisInput>(input, CL_ADAPTER.basis), { category: [...CATEGORIES] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const place = comuna(given.comuna);
  if (given.comuna !== undefined && !place) return block('loads.cl.seismic.blocked.comuna', { comuna: String(given.comuna) });
  const zone = place?.zone ?? given.nchZone;
  if (zone === undefined) return block('loads.cl.seismic.blocked.zone');
  const site = given.site ?? SEISMIC_DEFAULTS.site;
  if (site === 'F') return block('loads.cl.seismic.blocked.siteStudy');
  const st = SITE[site], a0 = ZONE_A0[zone], category = categoryOf(input), I = IMPORTANCE[category];
  const system = { x: findSystem(given.system ?? SEISMIC_DEFAULTS.system)!, y: findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system)! };
  if (given.site === undefined) sink.assumptions.push(msg('loads.cl.seismic.assumption.site', { site }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.cl.seismic.assumption.system'));
  sink.refs.push(
    N433('Tabla 1', 'zonificación sísmica por comuna'), N433('Tabla 7', 'aceleración efectiva A0'), N433('Tabla 6', 'coeficiente I'),
    N433('Tabla 8', 'parámetros del suelo'), N433('Tabla 5', 'factores R y R0 y límites de desplazamiento'),
  );
  if (place) sink.derivation.push(msg('loads.cl.seismic.derivation.comuna', { comuna: place.comuna, region: place.region, zone }));
  sink.derivation.push(msg('loads.cl.seismic.derivation.zone', { zone, a0, category, i: I }));
  sink.derivation.push(msg('loads.cl.seismic.derivation.site', { site, s: st.s, tPrime: st.tPrime, n: st.n }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const top = Math.max(...levels.map((l) => l.elevation));
  const floorShare = clLiveInMass(input.occupancyKey, input);
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey ? clLiveInMass(roofKey, input) : LIVE_SHARE;
  const weigh = familySeismicMass(input, levels, sink, -1);
  // The floor's live load already holds the partitions, at its share.
  const partitions = (1 - floorShare) * clPartition(findClOccupancy(input.occupancyKey)?.uniformKNm2 ?? 0, input.partitionLive ?? 0).qKNm2;
  const atRoof = roofShare * maintenanceRoofLive(input.roof, clRoofLive);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, floorShare, roofShare, input.roof && l.elevation > top - 1e-6 ? 0 : partitions, 0, atRoof); });
  const elevated = levels.filter((l) => l.elevation > base + 1e-6 && l.weightKN > 0);
  const P = elevated.reduce((s, l) => s + l.weightKN, 0);
  if (!(P > 0)) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(N433('5.5.1', 'masas para el análisis sísmico'));
  sink.derivation.push(msg('loads.cl.seismic.derivation.mass', { share: floorShare * 100, roof: roofShare * 100, p: round(P, 1) }));
  for (const l of elevated) sink.derivation.push(msg('loads.cl.seismic.derivation.level', { level: round(l.elevation, 2), w: round(l.weightKN, 1) }));

  const H = Math.max(...elevated.map((l) => l.elevation)) - base;
  for (const s of new Set([system.x, system.y])) {
    if (systemRefusal(s, elevated.length, H)) return block('loads.cl.seismic.blocked.system', { system: msg(`loads.cl.seismic.system.${s.key}`), levels: elevated.length, height: round(H, 1), maxLevels: s.maxLevels!, maxHeight: s.maxHeightM! });
  }
  const periods = { x: given.tx, y: given.ty };
  const scope = staticScope({ zone, category, levels: elevated.length, heightM: H, periods: (['x', 'y'] as const).filter((a) => dirs[a]).map((a) => periods[a]) });
  const oneStorey = given.diaphragm === true && elevated.length === 1;
  sink.refs.push(N433('6.2.3', 'esfuerzo de corte basal'), N433('Tabla 9', 'valores máximos de C'), N433('6.2.5', 'fuerzas sísmicas horizontales'));
  const heights = elevated.map((l) => ({ h: l.elevation - base, w: l.weightKN }));
  const byAxis: ClDetail['byAxis'] = {};
  for (const axis of ['x', 'y'] as const) {
    const sys = system[axis], t = periods[axis];
    const q = seismicCoefficient({ r: sys.r, site: st, a0, t });
    const c = q.c * (oneStorey ? ONE_STOREY_SHARE : 1), v = c * I * P;
    const forces = storeyForces(heights, v);
    byAxis[axis] = { t: t ?? null, c, r: sys.r, governs: q.governs, v, forces };
    if (!dirs[axis]) continue;
    const dir = axis.toUpperCase();
    sink.derivation.push(t === undefined
      ? msg('loads.cl.seismic.derivation.coefficientMax', { dir, system: msg(`loads.cl.seismic.system.${sys.key}`), r: sys.r, max: round(q.max, 4) })
      : msg('loads.cl.seismic.derivation.coefficient', { dir, system: msg(`loads.cl.seismic.system.${sys.key}`), r: sys.r, t: round(t, 3), raw: round(q.raw!, 4), min: round(q.min, 4), max: round(q.max, 4), c: round(q.c, 4) }));
    if (oneStorey) sink.derivation.push(msg('loads.cl.seismic.derivation.oneStorey', { dir, c: round(c, 4) }));
    sink.derivation.push(msg('loads.cl.seismic.derivation.shear', { dir, c: round(c, 4), i: I, p: round(P, 1), v: round(v, 1), ratio: round(v / P, 5) }));
    elevated.forEach((l, j) => sink.derivation.push(msg('loads.cl.seismic.derivation.storey', { dir, level: round(l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  if ((dirs.x && periods.x === undefined) || (dirs.y && periods.y === undefined)) sink.assumptions.push(msg('loads.cl.seismic.assumption.period'));
  sink.refs.push(N433('6.2.8', 'torsión accidental'));
  sink.derivation.push(msg('loads.cl.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

  const extent = (ids: number[], c: 'x' | 'y') => {
    const vals = ids.map((id) => input.model.nodes.get(id)?.[c]).filter((n): n is number => n !== undefined);
    return vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  };
  for (const axis of ['x', 'y'] as const) {
    if (!dirs[axis]) continue;
    const other = axis === 'x' ? 'y' : 'x', forces = byAxis[axis]!.forces;
    for (const sign of [1, -1]) {
      const caseIndex = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'E', nameKey: 'autoLoad.seismicCaseEcc', nameParams: { dir: axis.toUpperCase(), sign: sign > 0 ? '+' : '−', e: ACCIDENTAL * 100 } });
      elevated.forEach((l, j) => {
        const f = forces[j]!, mt = sign * ACCIDENTAL * (heights[j]!.h / H) * f * extent(l.nodeIds, other);
        for (const n of seismicLevelLoads(input.model.nodes, l, axis === 'x' ? f : 0, axis === 'y' ? f : 0, mt)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'E', caseIndex, fx: n.fx, fy: n.fy, fz: 0, ...(n.mz ? { mz: n.mz } : {}) });
        }
      });
    }
  }
  if (scope !== 'allowed') {
    sink.refs.push(N433('6.2.1', 'alcance del análisis estático'));
    sink.unsupportedKeys.push(msg(`loads.cl.seismic.note.${scope}`, { levels: elevated.length, height: round(H, 1) }));
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.cl.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.cl.seismic.note.drift', { x: system.x.drift, y: system.y.drift }), msg('loads.cl.seismic.note.notCovered'), msg('loads.cl.seismic.note.inForce'));

  const main = (dirs.x ? byAxis.x : byAxis.y)!;
  const cl: ClDetail = { zone, a0, importance: I, site, s: st.s, height: H, byAxis };
  const detail: ClPlanDetail = { source: 'manual', stories: [], c: main.v / P, t: main.t ?? 0, ta: main.t ?? 0, r: main.r, cl };
  out.seismicWeight = derived(P, [N433('5.5.1')], 'kN');
  out.baseShear = derived(main.v, [N433('6.2.3')], 'kN');
  out.seismicDetail = detail;
  return out;
}
