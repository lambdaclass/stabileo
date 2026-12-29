import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { combinationLabel, type LoadCombinationSpec } from '../cirsoc101/combinations';
import { type LevelMass, type LoadPlanInput, type PlanSink, type SeismicPlanDetail } from '../../engine/loads/load-plan';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { invalidField } from '../families/code-input-guard';
import { BD_ADAPTER, CATEGORIES, PERIOD_STRUCTURES, SEISMIC_DEFAULTS, SITE_CLASSES, ZONES, categoryOf, codeInput, type BdBasisInput, type BdSeismicInput } from './inputs';
import { findBdOccupancy, PARTITION_MIN_KNM2 } from './bnbc-loads';
import { place } from './places';
import { BNBC } from './refs';
import {
  IMPORTANCE, PERIOD, SITE, SPECTRUM_END_S, ZONE_Z, designAcceleration, distributionK, eta, findSystem, isSpectrumSite, liveShare, normalizedSpectrum,
  period, seismicDesignCategory, staticAllowed, storeyForces, systemRefusal, verticalFactor, zoneOf, type Sdc, type SystemRow,
} from './bnbc-spectrum';
import { governingAxis } from '../families/governing-axis';

export const ACCIDENTAL = 0.05;

export interface BdDetail {
  zone: number; z: number; i: number; s: number; tb: number; tc: number; td: number; eta: number; sdc: Sdc; hn: number; kv: number;
  byAxis: Partial<Record<'x' | 'y', { t: number; cs: number; r: number; sa: number; k: number; v: number; raised: boolean; forces: number[] }>>;
}
export type BdPlanDetail = SeismicPlanDetail & { bd: BdDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** Sec 2.5.7.3 by the occupancy's own Lo. */
export const bdLiveInMass = (occupancy: string): number | undefined => {
  const o = findBdOccupancy(occupancy);
  return o?.uniformKNm2 == null ? undefined : liveShare(o.uniformKNm2);
};

/** What keeps the seismic inputs from a plan, in the order the planner reads them: a value outside its options, a town Table 6.2.15 lacks, no zone, a site that needs a study, a damping not above 0. */
export function seismicInputRefusal(given: BdSeismicInput, basis: BdBasisInput): EngineMessage | undefined {
  const invalid = invalidField(given, { bnbcZone: [...ZONES], site: [...SITE_CLASSES], structure: [...PERIOD_STRUCTURES] }) ?? invalidField(basis, { category: [...CATEGORIES] });
  if (invalid) return invalid;
  const town = place(given.location);
  if (given.location !== undefined && town?.z === undefined) return msg('loads.bd.seismic.blocked.location', { location: String(given.location) });
  if (town?.z === undefined && given.bnbcZone === undefined) return msg('loads.bd.seismic.blocked.zone');
  const site = given.site ?? SEISMIC_DEFAULTS.site;
  if (!isSpectrumSite(site)) return msg('loads.bd.seismic.blocked.siteStudy', { site });
  if (!((given.damping ?? SEISMIC_DEFAULTS.damping) > 0)) return msg('loads.bd.seismic.blocked.damping');
  return undefined;
}

export function planBdSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<BdSeismicInput>(input, BD_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const refusal = seismicInputRefusal(given, codeInput<BdBasisInput>(input, BD_ADAPTER.basis));
  if (refusal) { sink.blockedKeys.push(refusal); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const town = place(given.location);
  const zone = (town?.z !== undefined ? zoneOf(town.z) : given.bnbcZone)!;
  const site = given.site ?? SEISMIC_DEFAULTS.site;
  if (!isSpectrumSite(site)) return out;
  const damping = given.damping ?? SEISMIC_DEFAULTS.damping;
  const sysX = findSystem(given.system ?? SEISMIC_DEFAULTS.system), sysY = findSystem(given.systemY ?? given.system ?? SEISMIC_DEFAULTS.system);
  if (!sysX || !sysY) return block('loads.bd.seismic.blocked.system', { system: (!sysX ? given.system : given.systemY) ?? '' });
  const category = categoryOf(input);
  const z = ZONE_Z[zone], i = IMPORTANCE[category], st = SITE[site], n = eta(damping);
  const sdc = seismicDesignCategory(zone, site, category);
  if (given.site === undefined) sink.assumptions.push(msg('loads.bd.seismic.assumption.site', { site }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.bd.seismic.assumption.system'));
  sink.refs.push(
    BNBC('2.5.4.2', 'seismic zoning'), BNBC('Table 6.2.16', 'site dependent soil factor'), BNBC('2.5.4.3', 'design response spectrum'),
    BNBC('Table 6.2.17', 'importance factors'), BNBC('Table 6.2.18', 'seismic design category'), BNBC('Table 6.2.19', 'response reduction factor'),
  );
  if (town) {
    sink.refs.push(BNBC('Table 6.2.15', 'seismic zone coefficient for towns'));
    sink.derivation.push(msg('loads.bd.seismic.derivation.town', { town: town.name, z, zone }));
  }
  sink.derivation.push(msg('loads.bd.seismic.derivation.zone', { zone, z, category, i, sdc }));
  sink.derivation.push(msg('loads.bd.seismic.derivation.site', { site, s: st.s, tb: st.tb, tc: st.tc, td: st.td, damping: round(damping, 1), eta: round(n, 3) }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const floorShare = bdLiveInMass(input.occupancyKey) ?? liveShare(Infinity);
  const roofShare = roofKey ? bdLiveInMass(roofKey) ?? liveShare(Infinity) : 0;
  const partition = (input.partitionLive ?? 0) > 0 ? Math.max(input.partitionLive!, PARTITION_MIN_KNM2) : 0;
  const top = Math.max(...levels.map((l) => l.elevation));
  const weigh = familySeismicMass(input, levels, sink, -1);
  levels.forEach((l, k) => {
    if (l.elevation <= base + 1e-6) return;
    weigh(k, floorShare, roofShare, input.roof && Math.abs(l.elevation - top) < 1e-6 ? 0 : partition, 0);
  });
  const elevated = levels.map((l) => ({ l, w: l.weightKN })).filter((x) => x.l.elevation > base + 1e-6 && x.w > 0);
  const W = elevated.reduce((s, x) => s + x.w, 0);
  if (W <= 0) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(BNBC('2.5.7.3', 'seismic weight'));
  sink.derivation.push(msg('loads.bd.seismic.derivation.mass', { share: floorShare * 100, roof: roofShare * 100, partition: round(partition, 2), w: round(W, 1) }));
  for (const x of elevated) sink.derivation.push(msg('loads.bd.seismic.derivation.level', { level: round(x.l.elevation, 2), w: round(x.w, 1) }));

  const hn = top - base;
  for (const s of new Set([...(dirs.x ? [sysX] : []), ...(dirs.y ? [sysY] : [])])) {
    const why = systemRefusal(s, sdc, hn);
    if (why) return block(`loads.bd.seismic.blocked.${why}`, { system: msg(`loads.bd.seismic.system.${s.key}`), sdc, hn: round(hn, 1), limit: s.limits[sdc] ?? 0 });
  }
  const structure = given.structure ?? SEISMIC_DEFAULTS.structure;
  if (given.structure === undefined) sink.assumptions.push(msg('loads.bd.seismic.assumption.structure'));
  const t = period(hn, structure);
  const k = distributionK(t);
  sink.refs.push(BNBC('2.5.7.2', 'building period, Eq. 6.2.38'), BNBC('Table 6.2.20', 'coefficients to estimate approximate period'), BNBC('2.5.7.1', 'design base shear'), BNBC('2.5.7.4', 'vertical distribution of lateral forces'));
  sink.derivation.push(msg('loads.bd.seismic.derivation.period', { hn: round(hn, 2), ct: PERIOD[structure].ct, m: PERIOD[structure].m, structure: msg(`loads.bd.seismic.structure.${structure}`), t: round(t, 3), k: round(k, 3) }));
  if (t > SPECTRUM_END_S) return block('loads.bd.seismic.blocked.period', { t: round(t, 2), limit: SPECTRUM_END_S });
  const levelsHW = elevated.map((x) => ({ h: x.l.elevation - base, w: x.w }));
  const cs = normalizedSpectrum(t, site, n);
  const byAxis: BdDetail['byAxis'] = {};
  for (const axis of ['x', 'y'] as const) {
    const sys: SystemRow = axis === 'x' ? sysX : sysY;
    const { sa, raised } = designAcceleration(z, i, sys.r, cs, st.s);
    const v = sa * W;
    const forces = storeyForces(levelsHW, v, k);
    byAxis[axis] = { t, cs, r: sys.r, sa, k, v, raised, forces };
    if (!dirs[axis]) continue;
    sink.derivation.push(msg('loads.bd.seismic.derivation.shear', {
      dir: axis.toUpperCase(), system: msg(`loads.bd.seismic.system.${sys.key}`), r: sys.r, cs: round(cs, 4), z, i, sa: round(sa, 5), w: round(W, 1), v: round(v, 1),
    }));
    if (raised) sink.derivation.push(msg('loads.bd.seismic.derivation.minimum', { dir: axis.toUpperCase(), sa: round(sa, 5) }));
    elevated.forEach((x, j) => sink.derivation.push(msg('loads.bd.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(x.l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(BNBC('2.5.7.6.2', 'accidental torsional effects'));
  sink.derivation.push(msg('loads.bd.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));

  const extent = (ids: number[], c: 'x' | 'y') => {
    const vals = ids.map((id) => input.model.nodes.get(id)?.[c]).filter((v): v is number => v !== undefined);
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
  if (!staticAllowed(t, site)) {
    sink.refs.push(BNBC('2.5.6', 'static analysis procedure'), BNBC('2.5.8.1', 'requirement for dynamic analysis'));
    sink.unsupportedKeys.push(msg('loads.bd.seismic.note.dynamicRequired', { t: round(t, 2), tc4: round(4 * st.tc, 2) }));
  }
  sink.unsupportedKeys.push(msg('loads.bd.seismic.note.regularity'));
  if (sdc !== 'B') {
    sink.refs.push(BNBC('2.5.13.1', 'horizontal earthquake loading'));
    sink.unsupportedKeys.push(msg('loads.bd.seismic.note.orthogonal', { sdc }));
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.bd.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.bd.seismic.note.notCovered'));

  const main = governingAxis(byAxis, (a) => a.v);
  const kv = verticalFactor(z, st.s);
  const bd: BdDetail = { zone, z, i, s: st.s, tb: st.tb, tc: st.tc, td: st.td, eta: n, sdc, hn, kv, byAxis };
  const detail: BdPlanDetail = { source: 'manual', stories: [], c: main.sa, t: main.t, ta: main.t, r: main.r, bd };
  out.seismicWeight = derived(W, [BNBC('2.5.7.3')], 'kN');
  out.baseShear = derived(main.v, [BNBC('2.5.7.1')], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** Sec 2.5.13: E = Eh + Ev in combination 5 and Eh − Ev in combination 7, Ev = 0.50 (2/3) Z S D on the dead load. */
export function bdVertical(combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink): LoadCombinationSpec[] {
  const bd = (detail as BdPlanDetail | undefined)?.bd;
  if (!bd) return combinations;
  sink.refs.push(BNBC('2.5.13.2', 'vertical earthquake loading, Eq. 6.2.56'));
  sink.derivation.push(msg('loads.bd.seismic.derivation.ev', { z: bd.z, s: bd.s, kv: round(bd.kv, 4) }));
  return combinations.map((c) => {
    const d = c.terms.find((x) => x.symbol === 'D');
    if (!d || c.purpose === 'service' || !c.terms.some((x) => x.symbol === 'E' && x.factor !== 0)) return c;
    const sign = c.basic === 7 ? -1 : 1;
    const terms = c.terms.map((x) => (x.symbol === 'D' ? { ...x, factor: +(x.factor + sign * bd.kv).toFixed(4) } : x));
    return { ...c, terms, label: combinationLabel(terms) };
  });
}
