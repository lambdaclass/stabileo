import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, maintenanceRoofLive, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { invalidField } from '../families/code-input-guard';
import { CATEGORIES, PE_ADAPTER, SEISMIC_DEFAULTS, SEISMIC_EDITIONS, SOILS, ZONES, categoryOf, codeInput, type Category, type PeBasisInput, type PeSeismicInput, type PeriodStructure } from './inputs';
import { peRoofLive, peStorage } from './e020-loads';
import { E030, E030_2018 } from './refs';
import { E030_CLAUSES, editionOf } from './e030-2018';
import { district } from './e030-districts';
import {
  CT, MIN_C_OVER_R, USE_FACTOR, ZONE_Z, distributionK, findSystem, site, staticAllowed, staticC, storeyForces, systemRefusal, type SystemRow,
} from './e030-spectrum';
import { governingAxis } from '../families/governing-axis';

export const ACCIDENTAL = 0.05;
export const STORAGE_SHARE = 0.8;
export const ROOF_SHARE = 0.25;
const STRUCTURES: readonly PeriodStructure[] = ['frames', 'framesWithCores', 'walls'];

export interface PeDetail {
  zone: number; z: number; u: number; s: number; tp: number; tl: number; hn: number;
  byAxis: Partial<Record<'x' | 'y', { t: number; c: number; r: number; k: number; v: number; raised: boolean; forces: number[] }>>;
}
export type PePlanDetail = SeismicPlanDetail & { pe: PeDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** Article 31: 50 % of the live load in categories A and B, 25 % in C, 80 % in storage. */
export const liveShare = (category: Category, occupancy: string): number =>
  peStorage().has(occupancy) ? STORAGE_SHARE : category === 'C' ? 0.25 : 0.5;

export function planPeSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<PeSeismicInput>(input, PE_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(given, { edition: [...SEISMIC_EDITIONS], zone: [...ZONES], soil: [...SOILS], structure: [...STRUCTURES] }) ?? invalidField(codeInput<PeBasisInput>(input, PE_ADAPTER.basis), { category: [...CATEGORIES] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const edition = editionOf(given.edition);
  const c30 = E030_CLAUSES[edition];
  const cite = edition === '2018' ? E030_2018 : E030;
  const article = (c: string) => (edition === '2018' ? c : `Artículo ${c}`);
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const place = edition === '2018' ? undefined : district(given.district);
  if (edition !== '2018' && given.district !== undefined && !place) return block('loads.pe.seismic.blocked.district', { district: String(given.district) });
  const zone = place?.zone ?? given.zone;
  if (zone === undefined) return block('loads.pe.seismic.blocked.zone');
  const soil = given.soil ?? SEISMIC_DEFAULTS.soil;
  if (edition !== '2018' && given.vs30 !== undefined && !(given.vs30 > 0)) return block('loads.pe.seismic.blocked.vs30Positive');
  const st = site(zone, soil, given.vs30, edition);
  if (st === 'siteStudy') return block(edition === '2018' ? 'loads.pe.seismic.blocked.siteStudy2018' : 'loads.pe.seismic.blocked.siteStudy');
  if (st === 'vs30Range') return block('loads.pe.seismic.blocked.vs30Range', { soil, vs30: round(given.vs30!, 0) });
  const ia = given.ia ?? SEISMIC_DEFAULTS.ia, ip = given.ip ?? SEISMIC_DEFAULTS.ip;
  if (![ia, ip].every((x) => x > 0 && x <= 1)) return block('loads.pe.seismic.blocked.irregularity');
  const sysX = findSystem(given.system ?? SEISMIC_DEFAULTS.system, edition), sysY = findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system, edition);
  if (!sysX || !sysY) return block('loads.pe.seismic.blocked.system', { system: (!sysX ? given.system : given.systemY) ?? '' });
  const category = categoryOf(input);
  const z = ZONE_Z[zone], u = USE_FACTOR[category];
  if (given.soil === undefined) sink.assumptions.push(msg('loads.pe.seismic.assumption.soil', { soil }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.pe.seismic.assumption.system'));
  if (given.ia === undefined || given.ip === undefined) sink.assumptions.push(msg('loads.pe.seismic.assumption.regular'));
  sink.refs.push(
    cite(`Tabla Nº ${c30.tZone}`, 'factores de zona'), cite(`Tabla Nº ${c30.tSoil}`, 'factor de suelo'), cite(`Tabla Nº ${c30.tPeriod}`, 'períodos TP y TL'),
    cite(`Tabla Nº ${c30.tUse}`, 'categoría y factor de uso'), cite(`Tabla Nº ${c30.tSystem}`, 'coeficiente básico de reducción R0'), cite(article(c30.cReduction!), 'R = R0 Ia Ip'),
  );
  if (place) sink.derivation.push(msg('loads.pe.seismic.derivation.district', { district: place.district, province: place.province, department: place.department, zone }));
  sink.refs.push(cite('Anexo II', 'zonificación sísmica'));
  sink.derivation.push(msg('loads.pe.seismic.derivation.zone', { zone, z, category, u }));
  sink.derivation.push(msg(st.interpolated ? 'loads.pe.seismic.derivation.siteVs30' : 'loads.pe.seismic.derivation.site', {
    soil, vs30: round(given.vs30 ?? 0, 0), s: round(st.s, 3), tp: round(st.tp, 3), tl: round(st.tl, 3), ...c30,
  }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const floorShare = liveShare(category, input.occupancyKey);
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey && peStorage().has(roofKey) ? STORAGE_SHARE : ROOF_SHARE;
  const weigh = familySeismicMass(input, levels, sink, -1);
  const atRoof = roofShare * maintenanceRoofLive(input.roof, peRoofLive);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, floorShare, roofShare, 0, 0, atRoof); });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const P = elevated.reduce((s, x) => s + x.w, 0);
  if (P <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(cite(article(c30.cMass!), 'estimación del peso'));
  sink.derivation.push(msg('loads.pe.seismic.derivation.mass', { share: floorShare * 100, roof: roofShare * 100, p: round(P, 1), ...c30 }));
  for (const x of elevated) sink.derivation.push(msg('loads.pe.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));

  const hn = Math.max(...elevated.map((x) => x.l.elevation)) - base;
  for (const s of new Set([sysX, sysY])) {
    const why = systemRefusal(s, category, zone, elevated.length, edition);
    if (why) return block(`loads.pe.seismic.blocked.${why}${edition === '2018' && why === 'storeys' ? '2018' : ''}`, { system: msg(`loads.pe.seismic.system.${s.key}`), category, zone, storeys: elevated.length, max: s.maxStoreys ?? '', ...c30 });
  }
  const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
  if (given.structure === undefined) sink.assumptions.push(msg('loads.pe.seismic.assumption.structure'));
  const t = hn / CT[structure];
  const k = distributionK(t);
  sink.refs.push(cite(article(edition === '2018' ? c30.cPeriod! : '36'), 'período fundamental'), cite(article(c30.cShear!), 'fuerza cortante en la base'), cite(article(c30.cHeight!), 'distribución en altura'));
  sink.derivation.push(msg('loads.pe.seismic.derivation.period', { hn: round(hn, 2), ct: CT[structure], structure: msg(`loads.pe.seismic.structure.${structure}`), t: round(t, 3), k: round(k, 3) }));
  const levelsHW = elevated.map((x) => ({ h: x.l.elevation - base, w: x.w }));
  const byAxis: PeDetail['byAxis'] = {};
  for (const axis of ['x', 'y'] as const) {
    const sys: SystemRow = axis === 'x' ? sysX : sysY;
    const r = sys.r0 * ia * ip;
    const cRaw = staticC(t, st.tp, st.tl);
    const raised = cRaw / r < MIN_C_OVER_R - 1e-12;
    const c = raised ? MIN_C_OVER_R * r : cRaw;
    const v = (z * u * c * st.s * P) / r;
    const forces = storeyForces(levelsHW, v, k);
    byAxis[axis] = { t, c, r, k, v, raised, forces };
    if (!dirs[axis]) continue;
    sink.derivation.push(msg('loads.pe.seismic.derivation.shear', {
      dir: axis.toUpperCase(), system: msg(`loads.pe.seismic.system.${sys.key}`), r0: sys.r0, ia, ip, r: round(r, 3), c: round(cRaw, 4),
      z, u, s: round(st.s, 3), p: round(P, 1), v: round(v, 1), ratio: round(v / P, 5),
    }));
    if (raised) sink.derivation.push(msg('loads.pe.seismic.derivation.minimum', { dir: axis.toUpperCase(), min: MIN_C_OVER_R, c: round(c, 4), ...c30 }));
    elevated.forEach((x, j) => sink.derivation.push(msg('loads.pe.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(x.l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(cite(article(c30.cTorsion!), 'excentricidad accidental'));
  sink.derivation.push(msg('loads.pe.seismic.derivation.torsion', { e: ACCIDENTAL * 100, ...c30 }));

  const extent = (ids: number[], c: 'x' | 'y') => {
    const vals = ids.map((id) => input.model.nodes.get(id)?.[c]).filter((n): n is number => n !== undefined);
    return vals.length ? Math.max(...vals) - Math.min(...vals) : 0;
  };
  for (const axis of ['x', 'y'] as const) {
    if (!dirs[axis]) continue;
    const other = axis === 'x' ? 'y' : 'x';
    const forces = byAxis[axis]!.forces;
    for (const sign of [1, -1]) {
      const index = sink.cases.length;
      sink.cases.push({ existingId: null, type: 'E', nameKey: 'autoLoad.seismicCaseEcc', nameParams: { dir: axis.toUpperCase(), sign: sign > 0 ? '+' : '−', e: ACCIDENTAL * 100 } });
      elevated.forEach((x, j) => {
        const f = forces[j] ?? 0;
        const mt = sign * ACCIDENTAL * f * extent(x.l.nodeIds, other);
        for (const nd of seismicLevelLoads(input.model.nodes, x.l, axis === 'x' ? f : 0, axis === 'y' ? f : 0, mt)) {
          sink.nodal.push({ nodeId: nd.nodeId, caseType: 'E', caseIndex: index, fx: nd.fx, fy: nd.fy, fz: 0, ...(nd.mz ? { mz: nd.mz } : {}) });
        }
      });
    }
  }
  const regular = ia === 1 && ip === 1;
  if (!staticAllowed(zone, hn, [...new Set([sysX, sysY])], regular)) {
    sink.refs.push(cite(article(c30.cScope!), 'alcance del análisis estático'), cite(article(c30.cMinimumDynamic!), 'fuerza cortante mínima'));
    sink.unsupportedKeys.push(msg('loads.pe.seismic.note.dynamicRequired', { zone, hn: round(hn, 1), ...c30 }));
  }
  if (edition === '2018') {
    if (!regular) sink.unsupportedKeys.push(msg('loads.pe.seismic.note.orthogonal2018'));
  } else {
    sink.refs.push(E030('Artículo 28', '100 % y 30 % en la dirección perpendicular'));
    sink.unsupportedKeys.push(msg('loads.pe.seismic.note.orthogonal'));
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.pe.seismic.note.modalIgnored', { ...c30 }));
  sink.unsupportedKeys.push(msg('loads.pe.seismic.note.notCovered', { ...c30 }));

  const main = governingAxis(byAxis, (a) => a.v);
  const pe: PeDetail = { zone, z, u, s: st.s, tp: st.tp, tl: st.tl, hn, byAxis };
  const detail: PePlanDetail = { source: 'manual', stories: [], c: main.v / P, t: main.t, ta: main.t, r: main.r, pe };
  out.seismicWeight = derived(P, [cite(article(c30.cMass!))], 'kN');
  out.baseShear = derived(main.v, [cite(article(c30.cShear!))], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** Article 31: the live load's share of the seismic weight, by the category of the basis input and the occupancy. */
export const peLiveInMass = (occupancy: string, input?: Pick<LoadPlanInput, 'codeInputs'>): number => liveShare(categoryOf(input), occupancy);
