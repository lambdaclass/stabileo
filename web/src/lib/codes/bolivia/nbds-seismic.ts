import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, maintenanceRoofLive, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { invalidField } from '../families/code-input-guard';
import { verticalDistribution } from '../asce7/seismic';
import { BO_ADAPTER, CATEGORIES, PERIOD_STRUCTURES, SEISMIC_DEFAULTS, SOILS, categoryOf, codeInput, type BoBasisInput, type BoSeismicInput } from './inputs';
import { boCrowded, boPartition, boRoofLive, boStorage, findBoOccupancy } from './nb-loads';
import { IMPORTANCE, PERIOD, SYSTEMS, boSpectrum, designCategory, distributionK, findSystem, seismicCoefficient, staticAllowed, type Coefficient, type SystemRow } from './nbds-spectrum';
import { townOf } from './nbds-towns';
import { NBDS } from './refs';
import { governingAxis } from '../families/governing-axis';

export const ACCIDENTAL = 0.05;
export const LIVE_SHARE = 0.25;
export const CROWDED_SHARE = 0.5;
export const STORAGE_SHARE = 0.8;
export const MAX_TOPOGRAPHY = 1.4;
export const MAX_S0 = 1;

export interface BoDetail {
  s0: number; fa: number; fv: number; ie: number; tau: number; sdc: string; hn: number;
  byAxis: Partial<Record<'x' | 'y', { t: number; cs: number; r: number; governs: Coefficient['governs']; k: number; v: number; forces: number[] }>>;
}
export type BoPlanDetail = SeismicPlanDetail & { bo: BoDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** Article 13 § I: 25 % of the live load, 50 % where people or furniture usually crowd, 80 % in stores. */
export const boLiveInMass = (occupancy: string, input?: Pick<LoadPlanInput, 'codeInputs'>): number => {
  if (boStorage().has(occupancy)) return STORAGE_SHARE;
  const crowded = input ? codeInput<BoSeismicInput>(input, BO_ADAPTER.seismic).crowded : undefined;
  return (crowded ?? boCrowded().has(occupancy)) ? CROWDED_SHARE : LIVE_SHARE;
};

export function planBoSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<BoSeismicInput>(input, BO_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const keys = SYSTEMS.map((s) => s.key);
  const within = (lo: number, hi: number) => (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi;
  const invalid = invalidField(given, { soil: [...SOILS], structure: [...PERIOD_STRUCTURES], system: keys, systemY: keys })
    ?? invalidField(codeInput<BoBasisInput>(input, BO_ADAPTER.basis), { category: [...CATEGORIES] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const place = townOf(given.nbdsTown);
  if (given.nbdsTown !== undefined && !place) return block('loads.bo.seismic.blocked.town', { town: String(given.nbdsTown) });
  const s0 = place?.s0 ?? given.s0;
  if (s0 === undefined) return block('loads.bo.seismic.blocked.s0');
  if (!within(0, MAX_S0)(s0) || s0 === 0) return block('loads.bo.seismic.blocked.s0Range', { max: MAX_S0 });
  const tau = given.topography ?? SEISMIC_DEFAULTS.topography;
  if (!within(1, MAX_TOPOGRAPHY)(tau)) return block('loads.bo.seismic.blocked.topography', { max: MAX_TOPOGRAPHY });
  const soil = given.soil ?? SEISMIC_DEFAULTS.soil;
  const sp = boSpectrum(soil, s0);
  if (sp === 'soilStudy') return block('loads.bo.seismic.blocked.soilStudy');
  const system: Record<'x' | 'y', SystemRow> = {
    x: findSystem(given.system ?? SEISMIC_DEFAULTS.system)!, y: findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system)!,
  };
  const category = categoryOf(input), ie = IMPORTANCE[category], sdc = designCategory(sp, category);
  const regular = given.regular ?? SEISMIC_DEFAULTS.regular;
  if (given.soil === undefined) sink.assumptions.push(msg('loads.pe.seismic.assumption.soil', { soil }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.bo.seismic.assumption.system'));
  if (given.structure === undefined) sink.assumptions.push(msg('loads.bo.seismic.assumption.structure'));
  if (given.regular === undefined) sink.assumptions.push(msg('loads.bo.seismic.assumption.regular'));
  if (category === 'I') sink.assumptions.push(msg('loads.bo.seismic.assumption.typeI'));
  sink.refs.push(
    NBDS('Anexo I, Tabla 6', 'aceleraciones máximas en poblaciones'), NBDS('Tabla 3', 'coeficiente de sitio Fa'), NBDS('Tabla 4', 'coeficiente de sitio Fv'),
    NBDS('Tabla 5', 'factor de importancia'), NBDS('Tabla 6 y Tabla 7', 'categoría de diseño sísmico'), NBDS('Tabla 8', 'coeficientes R y Cd, y deriva'),
  );
  if (place) sink.derivation.push(msg('loads.bo.seismic.derivation.town', { town: place.town, department: place.department, s0: round(s0, 4) }));
  sink.derivation.push(msg('loads.bo.seismic.derivation.site', { s0: round(s0, 4), soil, fa: round(sp.fa, 3), fv: round(sp.fv, 3), t0: round(sp.t0, 3), ts: round(sp.ts, 3), tl: round(sp.tl, 2) }));
  sink.derivation.push(msg('loads.bo.seismic.derivation.category', { category, ie, sdc, tau }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const top = Math.max(...levels.map((l) => l.elevation));
  const floorShare = boLiveInMass(input.occupancyKey, input);
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey ? boLiveInMass(roofKey, input) : LIVE_SHARE;
  const weigh = familySeismicMass(input, levels, sink, -1);
  // The floor's live load already holds the partitions, at its share.
  const partitions = (1 - floorShare) * boPartition(findBoOccupancy(input.occupancyKey)?.uniformKNm2 ?? 0, input.partitionLive ?? 0).qKNm2;
  const atRoof = roofShare * maintenanceRoofLive(input.roof, boRoofLive);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, floorShare, roofShare, input.roof && l.elevation > top - 1e-6 ? 0 : partitions, 0, atRoof); });
  const elevated = levels.filter((l) => l.elevation > base + 1e-6 && l.weightKN > 0);
  const W = elevated.reduce((s, l) => s + l.weightKN, 0);
  if (!(W > 0)) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(NBDS('Artículo 13', 'masas para el análisis sísmico'));
  sink.derivation.push(msg('loads.bo.seismic.derivation.mass', { share: floorShare * 100, roof: roofShare * 100, w: round(W, 1) }));
  for (const l of elevated) sink.derivation.push(msg('loads.cl.seismic.derivation.level', { level: round(l.elevation, 2), w: round(l.weightKN, 1) }));

  const hn = Math.max(...elevated.map((l) => l.elevation)) - base;
  for (const s of new Set([system.x, system.y])) {
    const name = msg(s.label);
    if (s.maxHeightM !== undefined && hn > s.maxHeightM + 1e-9) return block('loads.bo.seismic.blocked.height', { system: name, max: s.maxHeightM, height: round(hn, 1) });
    if (s.maxStoreys !== undefined && elevated.length > s.maxStoreys) return block('loads.bo.seismic.blocked.storeys', { system: name, max: s.maxStoreys, storeys: elevated.length });
  }
  const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
  const { ct, x } = PERIOD[structure];
  const t = ct * hn ** x, k = distributionK(t);
  sink.refs.push(NBDS('Artículo 22 § V', 'período fundamental aproximado'), NBDS('Artículo 22 § III', 'corte basal'), NBDS('Artículo 22 § VI', 'distribución vertical'));
  sink.derivation.push(msg('loads.bo.seismic.derivation.period', { ct, x, hn: round(hn, 2), t: round(t, 3), k: round(k, 3) }));
  const heights = elevated.map((l) => ({ h: l.elevation - base, w: l.weightKN }));
  const byAxis: BoDetail['byAxis'] = {};
  for (const axis of ['x', 'y'] as const) {
    const sys = system[axis];
    const c = seismicCoefficient({ spectrum: sp, t, r: sys.r, ie, tau });
    const v = c.cs * W, forces = verticalDistribution(heights, v, k);
    byAxis[axis] = { t, cs: c.cs, r: sys.r, governs: c.governs, k, v, forces };
    if (!dirs[axis]) continue;
    const dir = axis.toUpperCase();
    sink.derivation.push(msg('loads.bo.seismic.derivation.shear', { dir, system: msg(sys.label), r: sys.r, cs: round(c.cs, 4), w: round(W, 1), v: round(v, 1) }));
    sink.derivation.push(msg(`loads.bo.seismic.governs.${c.governs}`, { dir }));
    elevated.forEach((l, j) => sink.derivation.push(msg('loads.bo.seismic.derivation.storey', { dir, level: round(l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(NBDS('Artículo 22 § IX', 'torsión accidental'));
  sink.derivation.push(msg('loads.bo.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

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
        const f = forces[j]!, mt = sign * ACCIDENTAL * f * extent(l.nodeIds, other);
        for (const n of seismicLevelLoads(input.model.nodes, l, axis === 'x' ? f : 0, axis === 'y' ? f : 0, mt)) {
          sink.nodal.push({ nodeId: n.nodeId, caseType: 'E', caseIndex, fx: n.fx, fy: n.fy, fz: 0, ...(n.mz ? { mz: n.mz } : {}) });
        }
      });
    }
  }
  if (!staticAllowed(s0, hn, regular)) {
    sink.refs.push(NBDS('Artículo 22 § I', 'alcance del análisis estático'));
    sink.unsupportedKeys.push(msg('loads.bo.seismic.note.dynamicRequired', { s0: round(s0, 3), height: round(hn, 1) }));
  }
  if (!regular) sink.unsupportedKeys.push(msg('loads.bo.seismic.note.irregular'));
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.bo.seismic.note.modalIgnored'));
  sink.refs.push(NBDS('Artículo 14', 'efectos direccionales y acciones verticales'));
  sink.unsupportedKeys.push(
    msg('loads.bo.seismic.note.vertical'), msg('loads.bo.seismic.note.orthogonal'),
    msg('loads.bo.seismic.note.drift', { x: system.x.drift, y: system.y.drift, cdx: system.x.cd, cdy: system.y.cd }),
  );

  const main = governingAxis(byAxis, (a) => a.v);
  const bo: BoDetail = { s0, fa: sp.fa, fv: sp.fv, ie, tau, sdc, hn, byAxis };
  const detail: BoPlanDetail = { source: 'manual', stories: [], c: main.cs, t, ta: t, r: main.r, bo };
  out.seismicWeight = derived(W, [NBDS('Artículo 13')], 'kN');
  out.baseShear = derived(main.v, [NBDS('Artículo 22 § III')], 'kN');
  out.seismicDetail = detail;
  return out;
}
