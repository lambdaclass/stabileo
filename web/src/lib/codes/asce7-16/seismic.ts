import { derived, type ClauseRef, type ProvenancedValue } from '../regulation';
import { msg, round, type EngineMessage } from '../message';
import { combinationLabel, type LoadCombinationSpec } from '../cirsoc101/combinations';
import { familySeismicMass, seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import { invalidField } from '../families/code-input-guard';
import { IMPORTANCE_SEISMIC, PERIOD_PARAMETERS, SYSTEMS, designCategory, distributionExponent, responseCoefficient, upperLimitCu, verticalDistribution } from '../asce7/seismic';
import { systemPermitted } from '../asce7/seismic-systems';
import { PSF } from '../asce7/refs';
import { SITE_CLASSES_716, type SiteClass716, type Spectrum716 } from './spectrum';
import { governingAxis } from '../families/governing-axis';

export const STORAGE_SHARE = 0.25;
export const PARTITION_MIN_KNM2 = 10 * PSF;
export const ACCIDENTAL = 0.05;
export const RHO_HIGH = 1.3;
const RHO_CATEGORIES = ['D', 'E', 'F'];

export interface SeismicFields716 {
  /** Mapped SS and S1, g. */
  ss?: number;
  s1?: number;
  siteClass?: SiteClass716;
  systemKey?: string;
  systemKeyY?: string;
  periodKey?: string;
  /** TL, s. */
  tl?: number;
  directions?: { x: boolean; y: boolean };
}

export interface Detail716 { sds: number; sd1: number; ie: number; sdc: string; rho: number; byAxis: Partial<Record<'x' | 'y', { cs: number; v: number; r: number; forces: number[] }>> }
export type PlanDetail716 = SeismicPlanDetail & { elf: Detail716 };

export interface SeismicCode716<I extends SeismicFields716> {
  /** The prefix of the code's messages, such as `loads.pk`. */
  prefix: string;
  adapterId: string;
  defaults: { siteClass: SiteClass716; systemKey: string; periodKey: string; tl: number };
  riskOf(input: LoadPlanInput): 'I' | 'II' | 'III' | 'IV';
  invalidBasis(input: LoadPlanInput): EngineMessage | null;
  /** The spectrum with the message that states it, or 'siteResponse' where the code asks for one. */
  spectrum(ci: I & { ss: number; s1: number }, site: SiteClass716): (Spectrum716 & { derivation: string; assumptions: EngineMessage[] }) | 'siteResponse';
  /** ASCE 7-16 Section 11.4.8's rules for the equivalent lateral force on soft ground, where the code keeps them. */
  exception(site: SiteClass716, s1: number): 'dRule' | 'eRule' | null;
  /** The height limits of the systems' table as the code prints them, m, from ASCE's in ft. */
  heightLimitM?: (ft: number) => number;
  evIsZero(d: Detail716): boolean;
  liveInMass(occupancy: string): number;
  /** Keys under `seismic.note` added after the shared ones. */
  notes: readonly string[];
  refs: Record<'w' | 'ta' | 'ct' | 'cs' | 'fx' | 'siteSpecific' | 'torsion' | 'direction' | 'ev' | 'v', ClauseRef> & { site: ClauseRef[] };
}

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

function dropCirsocSeismic(sink: PlanSink): void {
  const keep = <T>(list: T[], ok: (x: T) => boolean) => { for (let i = list.length - 1; i >= 0; i--) if (!ok(list[i]!)) list.splice(i, 1); };
  // The generator adds INPRES-CIRSOC 103's snow factor and live participation before this module runs.
  keep(sink.refs, (r: ClauseRef) => !String(r.regulation).startsWith('inpres-cirsoc-103'));
  keep(sink.assumptions, (m: EngineMessage) => m.key !== 'loadPlan.assumption.liveParticipation');
  keep(sink.derivation, (m: EngineMessage) => m.key !== 'loadPlan.derivation.seismicSnow');
}

/** The equivalent lateral force of ASCE 7-16 Section 12.8, for each code that adopts it. */
export function planSeismic716<I extends SeismicFields716>(code: SeismicCode716<I>, input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const { refs: REF, defaults } = code;
  const p = `${code.prefix}.seismic`;
  const ci = ((input.codeInputs?.[code.adapterId] as I | undefined) ?? {}) as I;
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const invalid = invalidField(ci, { siteClass: [...SITE_CLASSES_716] }) ?? code.invalidBasis(input);
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = ci.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const { ss, s1 } = ci;
  if (!(ss !== undefined && ss >= 0 && s1 !== undefined && s1 >= 0)) return block(`${p}.blocked.noSpectrum`);
  const site = ci.siteClass ?? defaults.siteClass;
  const sp = code.spectrum({ ...ci, ss, s1 }, site);
  if (sp === 'siteResponse') return block(`${p}.blocked.siteResponse`, { site });
  const tl = ci.tl ?? defaults.tl;
  if (!(tl > 0)) return block(`${p}.blocked.tl`);
  const keyX = ci.systemKey ?? defaults.systemKey, keyY = ci.systemKeyY ?? keyX;
  for (const k of [keyX, keyY]) if (!Object.hasOwn(SYSTEMS, k)) return block(`${p}.blocked.system`, { system: k });
  const badPeriod = invalidField(ci, { periodKey: (v) => typeof v === 'string' && Object.hasOwn(PERIOD_PARAMETERS, v) });
  if (badPeriod) { sink.blockedKeys.push(badPeriod); return out; }
  const period = PERIOD_PARAMETERS[ci.periodKey ?? defaults.periodKey]!;
  const rc = code.riskOf(input);
  const ie = IMPORTANCE_SEISMIC[rc];
  const sdc = designCategory(sp.sds, sp.sd1, s1, rc);
  const rho = RHO_CATEGORIES.includes(sdc) ? RHO_HIGH : 1;
  sink.assumptions.push(...sp.assumptions);
  if (ci.systemKey === undefined) sink.assumptions.push(msg(`${p}.assumption.system`));
  if (ci.tl === undefined) sink.assumptions.push(msg(`${p}.assumption.tl`, { tl }));
  if (rho > 1) sink.assumptions.push(msg(`${p}.assumption.rho`, { rho, sdc }));
  sink.refs.push(...REF.site);
  sink.derivation.push(msg(sp.derivation, {
    ss: round(ss, 3), s1: round(s1, 3), site, fa: round(sp.fa, 3), fv: round(sp.fv, 3), sms: round(sp.sms, 3), sm1: round(sp.sm1, 3), sds: round(sp.sds, 3), sd1: round(sp.sd1, 3),
  }));
  sink.derivation.push(msg(`${p}.derivation.category`, { rc, ie, sdc, rho }));

  const base = Math.min(...levels.map((l) => l.elevation));
  const elevated = levels.filter((l) => l.elevation > base + 1e-6);
  const top = Math.max(...elevated.map((l) => l.elevation), base);
  const hn = top - base;
  for (const k of new Set([keyX, keyY])) {
    if (!systemPermitted(k, sdc, base, top, code.heightLimitM)) return block(`${p}.blocked.systemEligibility`, { system: msg(`loads.asce7.system.${k}`), sdc, height: round(hn, 1) });
  }
  const share = code.liveInMass(input.occupancyKey);
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roofShare = roofKey ? code.liveInMass(roofKey) : 0;
  const partition = (input.partitionLive ?? 0) > 0 ? Math.max(input.partitionLive!, PARTITION_MIN_KNM2) : 0;
  const weigh = familySeismicMass(input, levels, sink, -1);
  for (const lv of elevated) weigh(levels.indexOf(lv), share, roofShare, input.roof && Math.abs(lv.elevation - top) < 1e-6 ? 0 : partition, 0);
  const W = elevated.reduce((s, l) => s + l.weightKN, 0);
  if (!(W > 0)) { sink.unsupportedKeys.push(msg('loadPlan.unsupported.noSeismicMass')); return out; }
  sink.refs.push(REF.w);
  sink.derivation.push(msg(`${p}.derivation.weight`, { share: share * 100, partition: round(partition, 3), w: round(W, 1) }));

  const ta = period.ct * Math.pow(hn, period.x);
  const cu = upperLimitCu(sp.sd1);
  const k = distributionExponent(ta);
  sink.refs.push(REF.ta, REF.ct, REF.cs, REF.fx);
  sink.derivation.push(msg(`${p}.derivation.period`, { ct: period.ct, x: period.x, hn: round(hn, 2), ta: round(ta, 3), cu: round(cu, 3), k: round(k, 3) }));
  const exception = code.exception(site, s1);
  if (exception === 'eRule' && ta > sp.ts + 1e-9) return block(`${p}.blocked.siteE`, { t: round(ta, 3), ts: round(sp.ts, 3) });
  if (exception) {
    sink.refs.push(REF.siteSpecific);
    sink.derivation.push(msg(`${p}.derivation.${exception}`, { ts: round(sp.ts, 3), t: round(ta, 3) }));
  }
  const byAxis: Detail716['byAxis'] = {};
  const levelsHW = elevated.map((l) => ({ h: l.elevation - base, w: l.weightKN }));
  for (const axis of ['x', 'y'] as const) {
    const key = axis === 'x' ? keyX : keyY;
    const sys = SYSTEMS[key]!;
    const dRule = exception === 'dRule';
    const longer = ta > 1.5 * sp.ts;
    const raw = responseCoefficient({ sds: sp.sds, sd1: dRule && longer ? 1.5 * sp.sd1 : sp.sd1, s1, r: sys.r, ie, t: ta, tl });
    const cs = dRule && !longer ? Math.max(sp.sds / (sys.r / ie), Math.max(0.044 * sp.sds * ie, 0.01), s1 >= 0.6 ? (0.5 * s1) / (sys.r / ie) : 0) : raw.cs;
    const v = cs * W;
    const forces = verticalDistribution(levelsHW, v, k).map((f) => f * rho);
    byAxis[axis] = { cs, v, r: sys.r, forces };
    if (!dirs[axis]) continue;
    sink.derivation.push(msg(`${p}.derivation.shear`, {
      dir: axis.toUpperCase(), system: msg(`loads.asce7.system.${key}`), r: sys.r, ie, cs: round(cs, 4), w: round(W, 1), v: round(v, 1), rho,
    }));
    elevated.forEach((l, j) => sink.derivation.push(msg(`${p}.derivation.storey`, { dir: axis.toUpperCase(), level: round(l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  sink.refs.push(REF.torsion);
  sink.derivation.push(msg(`${p}.derivation.torsion`, { e: ACCIDENTAL * 100 }));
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
    sink.refs.push(REF.direction);
    sink.unsupportedKeys.push(msg(`${p}.note.orthogonal`, { sdc }));
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg(`${p}.note.modalIgnored`));
  sink.unsupportedKeys.push(msg(`${p}.note.notCovered`));
  for (const n of code.notes) sink.unsupportedKeys.push(msg(`${p}.note.${n}`));

  const main = governingAxis(byAxis, (a) => a.v);
  const detail: PlanDetail716 = { source: 'manual', stories: [], c: main.cs, t: ta, ta, r: main.r, elf: { sds: sp.sds, sd1: sp.sd1, ie, sdc, rho, byAxis } };
  out.seismicWeight = derived(W, [REF.w], 'kN');
  out.baseShear = derived(main.v, [REF.v], 'kN');
  out.seismicDetail = detail;
  return out;
}

/** Section 12.4.2.2: Ev = 0.2 SDS D, added in combination 6 and taken off in 7, unless the code allows none. */
export function vertical716<I extends SeismicFields716>(code: SeismicCode716<I>, combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink): LoadCombinationSpec[] {
  const d = (detail as PlanDetail716 | undefined)?.elf;
  if (!d) return combinations;
  const p = `${code.prefix}.seismic.derivation`;
  if (code.evIsZero(d)) { sink.derivation.push(msg(`${p}.evZero`, { sds: round(d.sds, 3), sdc: d.sdc })); return combinations; }
  const kv = 0.2 * d.sds;
  sink.refs.push(code.refs.ev);
  sink.derivation.push(msg(`${p}.ev`, { sds: round(d.sds, 3), kv: round(kv, 4) }));
  return combinations.map((c) => {
    const dead = c.terms.find((x) => x.symbol === 'D');
    if (!dead || c.purpose === 'service' || !c.terms.some((x) => x.symbol === 'E' && x.factor !== 0)) return c;
    const sign = c.basic === 7 ? -1 : 1;
    const terms = c.terms.map((x) => (x.symbol === 'D' ? { ...x, factor: +(x.factor + sign * kv).toFixed(4) } : x));
    return { ...c, terms, label: combinationLabel(terms) };
  });
}
