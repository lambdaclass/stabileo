import { derived, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { combinationLabel, type LoadCombinationSpec } from '../cirsoc101/combinations';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import type { ClauseRef } from '../regulation';
import { invalidField } from '../families/code-input-guard';
import { IMPORTANCE_SEISMIC, PERIOD_PARAMETERS, SYSTEMS, designCategory, distributionExponent, responseCoefficient, upperLimitCu, verticalDistribution } from '../asce7/seismic';
import { systemPermitted } from '../asce7/seismic-systems';
import { PSF } from '../asce7/refs';
import { PK_ADAPTER, PK_SITE_CLASSES, RISK_CATEGORIES, SEISMIC_DEFAULTS, codeInput, riskOf, type PkBasisInput, type PkSeismicInput } from './inputs';
import { pkStorage } from './bcp-loads';
import { pkSpectrum, siteSpecificException } from './bcp-spectrum';
import { A716, BCP } from './refs';

export const STORAGE_SHARE = 0.25;
export const PARTITION_MIN_KNM2 = 10 * PSF;
export const ACCIDENTAL = 0.05;
export const RHO_HIGH = 1.3;
const RHO_CATEGORIES = ['D', 'E', 'F'];
/** ASCE 7-16 Section 12.4.2.2: Ev may be zero where SDS is 0.125 or less. */
export const EV_SDS_LIMIT = 0.125;

export interface PkDetail { sds: number; sd1: number; ie: number; sdc: string; rho: number; byAxis: Partial<Record<'x' | 'y', { cs: number; v: number; r: number; forces: number[] }>> }
export type PkPlanDetail = SeismicPlanDetail & { pk: PkDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** ASCE 7-16 Section 12.7.2: 25 % of the floor live load in areas used for storage. */
export const pkLiveInMass = (occupancy: string): number => (pkStorage().has(occupancy) ? STORAGE_SHARE : 0);

export function planPkSeismic(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const ci = codeInput<PkSeismicInput>(input, PK_ADAPTER.seismic);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(ci, { siteClass: [...PK_SITE_CLASSES] }) ?? invalidField(codeInput<PkBasisInput>(input, PK_ADAPTER.basis), { riskCategory: [...RISK_CATEGORIES] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = ci.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  if (!(ci.ss !== undefined && ci.ss >= 0 && ci.s1 !== undefined && ci.s1 >= 0)) return block('loads.pk.seismic.blocked.noSpectrum');
  const site = ci.siteClass ?? SEISMIC_DEFAULTS.siteClass;
  const sp = pkSpectrum(site, ci.ss, ci.s1, ci.siteClass === undefined);
  if (sp === 'siteResponse') return block('loads.pk.seismic.blocked.siteResponse', { site });
  const tl = ci.tl ?? SEISMIC_DEFAULTS.tl;
  if (!(tl > 0)) return block('loads.pk.seismic.blocked.tl');
  const keyX = ci.systemKey ?? SEISMIC_DEFAULTS.systemKey, keyY = ci.systemKeyY ?? keyX;
  for (const k of [keyX, keyY]) if (!Object.hasOwn(SYSTEMS, k)) return block('loads.pk.seismic.blocked.system', { system: k });
  const badPeriod = invalidField(ci, { periodKey: (v) => typeof v === 'string' && Object.hasOwn(PERIOD_PARAMETERS, v) });
  if (badPeriod) { sink.blockedKeys.push(badPeriod); return out; }
  const period = PERIOD_PARAMETERS[ci.periodKey ?? SEISMIC_DEFAULTS.periodKey]!;
  const rc = riskOf(input);
  const ie = IMPORTANCE_SEISMIC[rc];
  const sdc = designCategory(sp.sds, sp.sd1, ci.s1, rc);
  const rho = RHO_CATEGORIES.includes(sdc) ? RHO_HIGH : 1;
  if (ci.siteClass === undefined) sink.assumptions.push(msg('loads.pk.seismic.assumption.site'));
  if (ci.systemKey === undefined) sink.assumptions.push(msg('loads.pk.seismic.assumption.system'));
  if (ci.tl === undefined) sink.assumptions.push(msg('loads.pk.seismic.assumption.tl', { tl }));
  if (rho > 1) sink.assumptions.push(msg('loads.pk.seismic.assumption.rho', { rho, sdc }));
  sink.refs.push(
    BCP('1613.2.1', 'mapped acceleration parameters'), BCP('Table 1613.2.3(1)', 'site coefficient Fa'), BCP('Table 1613.2.3(2)', 'site coefficient Fv'),
    BCP('1613.2.4', 'design spectral acceleration parameters'), BCP('1613.2.5', 'seismic design category'),
    A716('Table 1.5-2', 'importance factors'), A716('Table 12.2-1', 'seismic force-resisting systems'), A716('12.3.4', 'redundancy'),
  );
  sink.derivation.push(msg(sp.faFromC ? 'loads.pk.seismic.derivation.siteFaC' : 'loads.pk.seismic.derivation.site', {
    ss: round(ci.ss, 3), s1: round(ci.s1, 3), site, fa: round(sp.fa, 3), fv: round(sp.fv, 3), sms: round(sp.sms, 3), sm1: round(sp.sm1, 3), sds: round(sp.sds, 3), sd1: round(sp.sd1, 3),
  }));
  sink.derivation.push(msg('loads.pk.seismic.derivation.category', { rc, ie, sdc, rho }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const top = Math.max(...elevated.map((l) => l.elevation), base);
  const hn = top - base;
  for (const k of new Set([keyX, keyY])) {
    if (!systemPermitted(k, sdc, base, top)) return block('loads.pk.seismic.blocked.systemEligibility', { system: msg(`loads.asce7.system.${k}`), sdc, height: round(hn, 1) });
  }
  const share = pkLiveInMass(input.occupancyKey);
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey ? pkLiveInMass(roofKey) : share;
  const partition = (input.partitionLive ?? 0) > 0 ? Math.max(input.partitionLive!, PARTITION_MIN_KNM2) : 0;
  const weigh = familySeismicMass(input, levels, sink, -1);
  for (const lv of elevated) weigh(levels.indexOf(lv), share, roofShare, input.roof && Math.abs(lv.elevation - top) < 1e-6 ? 0 : partition, 0);
  const W = elevated.reduce((s, l) => s + l.weightKN, 0);
  if (!(W > 0)) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(A716('12.7.2', 'effective seismic weight'));
  sink.derivation.push(msg('loads.pk.seismic.derivation.weight', { share: share * 100, partition: round(partition, 3), w: round(W, 1) }));

  const ta = period.ct * Math.pow(hn, period.x);
  const cu = upperLimitCu(sp.sd1);
  const k = distributionExponent(ta);
  sink.refs.push(A716('12.8-7', 'approximate fundamental period'), A716('Table 12.8-2', 'period parameters Ct and x'), A716('12.8.1.1', 'seismic response coefficient'), A716('12.8.3', 'vertical distribution'));
  sink.derivation.push(msg('loads.pk.seismic.derivation.period', { ct: period.ct, x: period.x, hn: round(hn, 2), ta: round(ta, 3), cu: round(cu, 3), k: round(k, 3) }));
  const exception = siteSpecificException(site, ci.s1);
  if (exception === 'eRule' && ta > sp.ts + 1e-9) return block('loads.pk.seismic.blocked.siteE', { t: round(ta, 3), ts: round(sp.ts, 3) });
  if (exception) {
    sink.refs.push(A716('11.4.8', 'site-specific ground motion procedures'));
    sink.derivation.push(msg(`loads.pk.seismic.derivation.${exception}`, { ts: round(sp.ts, 3), t: round(ta, 3) }));
  }
  const byAxis: PkDetail['byAxis'] = {};
  const levelsHW = elevated.map((l) => ({ h: l.elevation - base, w: l.weightKN }));
  for (const axis of ['x', 'y'] as const) {
    const key = axis === 'x' ? keyX : keyY;
    const sys = SYSTEMS[key]!;
    const dRule = exception === 'dRule';
    const longer = ta > 1.5 * sp.ts;
    const raw = responseCoefficient({ sds: sp.sds, sd1: dRule && longer ? 1.5 * sp.sd1 : sp.sd1, s1: ci.s1, r: sys.r, ie, t: ta, tl });
    const cs = dRule && !longer ? Math.max(sp.sds / (sys.r / ie), Math.max(0.044 * sp.sds * ie, 0.01), ci.s1 >= 0.6 ? (0.5 * ci.s1) / (sys.r / ie) : 0) : raw.cs;
    const v = cs * W;
    const forces = verticalDistribution(levelsHW, v, k).map((f) => f * rho);
    byAxis[axis] = { cs, v, r: sys.r, forces };
    if (!dirs[axis]) continue;
    sink.derivation.push(msg('loads.pk.seismic.derivation.shear', {
      dir: axis.toUpperCase(), system: msg(`loads.asce7.system.${key}`), r: sys.r, ie, cs: round(cs, 4), w: round(W, 1), v: round(v, 1), rho,
    }));
    elevated.forEach((l, j) => sink.derivation.push(msg('loads.pk.seismic.derivation.storey', { dir: axis.toUpperCase(), level: round(l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(A716('12.8.4.2', 'accidental torsion'));
  sink.derivation.push(msg('loads.pk.seismic.derivation.torsion', { e: ACCIDENTAL * 100 }));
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
      elevated.forEach((l, j) => {
        const f = forces[j] ?? 0;
        const mt = sign * ACCIDENTAL * f * extent(l.nodeIds, other);
        for (const nd of seismicLevelLoads(input.model.nodes, l, axis === 'x' ? f : 0, axis === 'y' ? f : 0, mt)) {
          sink.nodal.push({ nodeId: nd.nodeId, caseType: 'E', caseIndex: index, fx: nd.fx, fy: nd.fy, fz: 0, ...(nd.mz ? { mz: nd.mz } : {}) });
        }
      });
    }
  }
  if (!['A', 'B'].includes(sdc)) {
    sink.refs.push(A716('12.5', 'direction of loading'));
    sink.unsupportedKeys.push(msg('loads.pk.seismic.note.orthogonal', { sdc }));
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.pk.seismic.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.pk.seismic.note.notCovered'));
  sink.unsupportedKeys.push(msg('loads.pk.seismic.note.provisions2007'));

  const main = (dirs.x ? byAxis.x : byAxis.y)!;
  const pk: PkDetail = { sds: sp.sds, sd1: sp.sd1, ie, sdc, rho, byAxis };
  const detail: PkPlanDetail = { source: 'manual', stories: [], c: main.cs, t: ta, ta, r: main.r, pk };
  out.seismicWeight = derived(W, [A716('12.7.2')], 'kN');
  out.baseShear = derived(main.v, [A716('12.8.1')], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** ASCE 7-16 Section 12.4.2.2: Ev = 0.2 SDS D, added in combination 6 and taken off in 7; none where SDS is 0.125 or less. */
export function pkVertical(combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink): LoadCombinationSpec[] {
  const pk = (detail as PkPlanDetail | undefined)?.pk;
  if (!pk) return combinations;
  if (pk.sds <= EV_SDS_LIMIT) { sink.derivation.push(msg('loads.pk.seismic.derivation.evZero', { sds: round(pk.sds, 3) })); return combinations; }
  const kv = 0.2 * pk.sds;
  sink.refs.push(A716('12.4.2.2', 'vertical seismic load effect'));
  sink.derivation.push(msg('loads.pk.seismic.derivation.ev', { sds: round(pk.sds, 3), kv: round(kv, 4) }));
  return combinations.map((c) => {
    const d = c.terms.find((x) => x.symbol === 'D');
    if (!d || c.purpose === 'service' || !c.terms.some((x) => x.symbol === 'E' && x.factor !== 0)) return c;
    const sign = c.basic === 7 ? -1 : 1;
    const terms = c.terms.map((x) => (x.symbol === 'D' ? { ...x, factor: +(x.factor + sign * kv).toFixed(4) } : x));
    return { ...c, terms, label: combinationLabel(terms) };
  });
}
