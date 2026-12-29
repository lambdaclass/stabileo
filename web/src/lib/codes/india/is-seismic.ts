import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { invalidField } from '../families/code-input-guard';
import { IMPORTANCE_CLASSES, IN_ADAPTER, SEISMIC_DEFAULTS, SOIL_TYPES, ZONES, codeInput, type IsSeismicInput, type PeriodStructure, type SeismicZone } from './inputs';
import { findIsOccupancy } from './is-loads';
import { IS_1893 } from './refs';
import {
  IMPORTANCE, MIN_SHARE, STATIC_HEIGHT, ZONE_FACTOR, ah, approximatePeriod, cornerPeriod, findSystem, imposedShare, saOverG, storeyForces, townZone, type SystemRow,
} from './is-spectrum';
import { governingAxis } from '../families/governing-axis';

export const ACCIDENTAL = 0.05;
const STRUCTURES: readonly PeriodStructure[] = ['rcMrf', 'compositeMrf', 'steelMrf', 'other'];

export interface IsDetail {
  z: number; i: number; zone: SeismicZone; hn: number;
  byAxis: Partial<Record<'x' | 'y', { ta: number; r: number; sa: number; ah: number; vb: number; raised: boolean; forces: number[] }>>;
}
export type IsPlanDetail = SeismicPlanDetail & { is: IsDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** Table 10 by the floor's imposed load; 7.3.2 leaves the roof's out. */
export const isLiveInMass = (occupancy: string): number => imposedShare(findIsOccupancy(occupancy)?.uniformKNm2 ?? 0);

export function planIsSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<IsSeismicInput>(input, IN_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(given, { seismicZone: [...ZONES], soil: [...SOIL_TYPES], importance: [...IMPORTANCE_CLASSES], structure: [...STRUCTURES] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  if (given.town !== undefined && townZone(given.town) === undefined) return block('loads.is.seismic.blocked.town', { town: given.town });
  const zone = townZone(given.town) ?? given.seismicZone;
  if (zone === undefined) return block('loads.is.seismic.blocked.zone');
  const importance = given.importance ?? SEISMIC_DEFAULTS.importance;
  const iTable = IMPORTANCE[importance];
  if (given.iGiven !== undefined && !(given.iGiven >= iTable && given.iGiven <= 3)) return block('loads.is.seismic.blocked.importance', { min: iTable });
  const i = given.iGiven ?? iTable;
  const sysX = findSystem(given.system ?? SEISMIC_DEFAULTS.system), sysY = findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system);
  if (!sysX || !sysY) return block('loads.is.seismic.blocked.system', { system: (!sysX ? given.system : given.systemY) ?? '' });
  for (const s of new Set([sysX, sysY])) {
    if (s.ductileOnly && zone !== 'II') return block('loads.is.seismic.blocked.ductile', { system: msg(`loads.is.seismic.system.${s.key}`), zone });
  }
  const soil = given.soil ?? SEISMIC_DEFAULTS.soil;
  const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
  const z = ZONE_FACTOR[zone];
  if (given.soil === undefined) sink.assumptions.push(msg('loads.is.seismic.assumption.soil', { soil }));
  if (given.importance === undefined && given.iGiven === undefined) sink.assumptions.push(msg('loads.is.seismic.assumption.importance'));
  if (given.system === undefined) sink.assumptions.push(msg('loads.is.seismic.assumption.system'));
  if (given.structure === undefined) sink.assumptions.push(msg('loads.is.seismic.assumption.structure'));
  sink.refs.push(
    IS_1893('Table 3', 'seismic zone factor Z'), IS_1893('6.4.2', 'design horizontal seismic coefficient Ah'), IS_1893('Table 4', 'soil types'),
    IS_1893('Table 8', 'importance factor I'), IS_1893('Table 9', 'response reduction factor R'),
  );
  sink.derivation.push(msg(given.town !== undefined ? 'loads.is.seismic.derivation.town' : 'loads.is.seismic.derivation.zone', { town: given.town ?? '', zone, z }));
  sink.derivation.push(msg('loads.is.seismic.derivation.site', { soil, tc: cornerPeriod(soil), importance: msg(`loads.is.seismic.importance.${importance}`), i }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const floorShare = isLiveInMass(input.occupancyKey);
  const weigh = familySeismicMass(input, levels, sink, -1);
  levels.forEach((l, k) => { if (l.elevation > base + 1e-6) weigh(k, floorShare, 0, 0, 0); });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const W = elevated.reduce((s, x) => s + x.w, 0);
  if (W <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(IS_1893('7.3', 'imposed loads in the seismic weight'), IS_1893('Table 10', 'percentage of imposed load'), IS_1893('7.4', 'seismic weight'));
  sink.derivation.push(msg('loads.is.seismic.derivation.mass', { share: floorShare * 100, w: round(W, 1) }));
  for (const x of elevated) sink.derivation.push(msg('loads.is.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));

  const hn = Math.max(...elevated.map((x) => x.l.elevation)) - base;
  const nodes = [...input.model.nodes.values()];
  const span = (c: 'x' | 'y') => { const v = nodes.map((n) => n[c]); return Math.max(...v) - Math.min(...v); };
  const levelsHW = elevated.map((x) => ({ h: x.l.elevation - base, w: x.w }));
  const byAxis: IsDetail['byAxis'] = {};
  sink.refs.push(IS_1893('7.6.2', 'approximate natural period Ta'), IS_1893('7.6.1', 'design base shear'), IS_1893('7.2.2', 'minimum design lateral force'), IS_1893('7.6.3', 'vertical distribution'));
  for (const axis of ['x', 'y'] as const) {
    const s: SystemRow = axis === 'x' ? sysX : sysY;
    const d = span(axis);
    const ta = approximatePeriod(structure, hn, d);
    if (!(ta > 0)) { if (dirs[axis]) return block('loads.is.seismic.blocked.base', { dir: axis.toUpperCase() }); continue; }
    const sa = saOverG(soil, ta), a = ah(z, sa, s.r, i);
    const computed = a * W, least = MIN_SHARE[zone] * W;
    const vb = Math.max(computed, least);
    const forces = storeyForces(levelsHW, vb);
    byAxis[axis] = { ta, r: s.r, sa, ah: a, vb, raised: least > computed + 1e-9, forces };
    if (!dirs[axis]) continue;
    sink.derivation.push(msg(structure === 'other' ? 'loads.is.seismic.derivation.periodOther' : 'loads.is.seismic.derivation.periodFrame', {
      dir: axis.toUpperCase(), structure: msg(`loads.is.seismic.structure.${structure}`), hn: round(hn, 2), d: round(d, 2), ta: round(ta, 3),
    }));
    sink.derivation.push(msg('loads.is.seismic.derivation.shear', {
      dir: axis.toUpperCase(), system: msg(`loads.is.seismic.system.${s.key}`), row: s.row, r: s.r, sa: round(sa, 4), z, i, ah: round(a, 5), w: round(W, 1), vb: round(computed, 1),
    }));
    if (least > computed + 1e-9) sink.derivation.push(msg('loads.is.seismic.derivation.minimum', { dir: axis.toUpperCase(), rho: round(MIN_SHARE[zone] * 100, 1), zone, vb: round(vb, 1) }));
    elevated.forEach((x, j) => sink.derivation.push(msg('loads.is.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(x.l.elevation, 2), q: round(forces[j]!, 2) })));
  }
  sink.refs.push(IS_1893('7.8.2', 'design eccentricity'));
  sink.derivation.push(msg('loads.is.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

  const extent = (ids: number[], c: 'x' | 'y') => {
    const v = ids.map((id) => input.model.nodes.get(id)?.[c]).filter((n): n is number => n !== undefined);
    return v.length ? Math.max(...v) - Math.min(...v) : 0;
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
  if (zone !== 'II' || hn >= STATIC_HEIGHT - 1e-9) {
    sink.refs.push(IS_1893('7.7.1', 'dynamic analysis'), IS_1893('7.7.3', 'scaling to the static base shear'));
    sink.unsupportedKeys.push(msg('loads.is.seismic.note.dynamicRequired', { zone, hn: round(hn, 1), limit: STATIC_HEIGHT }));
  }
  sink.unsupportedKeys.push(msg('loads.is.seismic.note.eccentricity'));
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.is.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.is.seismic.note.notCovered'));

  const main = governingAxis(byAxis, (a) => a.vb);
  const is: IsDetail = { z, i, zone, hn, byAxis };
  const detail: IsPlanDetail = { source: 'manual', stories: [], c: main.vb / W, t: main.ta, ta: main.ta, r: main.r, is };
  out.seismicWeight = derived(W, [IS_1893('7.4')], 'kN');
  out.baseShear = derived(main.vb, [IS_1893('7.6.1'), IS_1893('7.2.2')], 'kN');
  out.seismicDetail = detail;
  return out;
}
