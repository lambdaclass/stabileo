import { derived, type ProvenancedValue } from '../regulation';
import { msg, round } from '../message';
import { combinationLabel, type CombinationTerm, type LoadCombinationSpec } from '../cirsoc101/combinations';
import type { LevelMass, LoadPlanInput, PlanSink, SeismicPlanDetail } from '../../engine/loads/load-plan';
import { seismicLevelLoads } from '../../engine/loads/family-seismic-mass';
import { invalidField } from '../families/code-input-guard';
import { CATEGORIES, CL_ADAPTER, INDUSTRIAL_DEFAULTS, SITES, ZONES, categoryOf, codeInput, type ClBasisInput, type ClIndustrialInput } from './inputs';
import { clStorage } from './nch1537-loads';
import { N2369 } from './refs';
import { comuna } from './nch433-comunas';
import { storeyForces } from './nch433-spectrum';
import { dropCirsocSeismic, weighLevels } from './seismic-levels';
import { IMPORTANCE, JOINTS, SITE, STATIC_HEIGHT_M, STATIC_LEVELS, SYSTEMS, ZONE_AR, dampingOf, findIndustrialSystem, industrialCoefficient, staticAllowed, verticalCoefficient, type Governs } from './nch2369-tables';
import { governingAxis } from '../families/governing-axis';

/** 4.5.2. */
export const COMPONENT_SHARE = 0.3;
/** 5.1.2, and the factor a of Table C-2 in 4.5.1. */
export const NORMAL_SHARE = 0.25;
export const STORAGE_SHARE = 0.5;
const HORIZONTAL_LEADS = 'EH';
const VERTICAL_LEADS = '0.3EH';

export interface IndustrialDetail {
  zone: number; ar: number; importance: number; site: string; s: number; height: number; cv: number; share: number;
  byAxis: Partial<Record<'x' | 'y', { t: number | null; c: number; r: number; damping: number; governs: Governs; v: number; forces: number[] }>>;
}
export type ClIndustrialPlanDetail = SeismicPlanDetail & { clIndustrial: IndustrialDetail };

type Out = { seismicWeight: ProvenancedValue<number> | undefined; baseShear: ProvenancedValue<number> | undefined; seismicDetail: SeismicPlanDetail | undefined };

export const clIndustrialLiveInMass = (occupancy: string, input?: Pick<LoadPlanInput, 'codeInputs'>): number => {
  const storage = input ? codeInput<ClIndustrialInput>(input, CL_ADAPTER.industrial).storage : undefined;
  return storage ?? clStorage().has(occupancy) ? STORAGE_SHARE : NORMAL_SHARE;
};

export function planClIndustrial(input: LoadPlanInput, levels: LevelMass[], sink: PlanSink): Out {
  const out: Out = { seismicWeight: undefined, baseShear: undefined, seismicDetail: undefined };
  if (!input.seismic?.enabled) return out;
  dropCirsocSeismic(sink);
  const given = codeInput<ClIndustrialInput>(input, CL_ADAPTER.industrial);
  const block = (key: string, params?: Parameters<typeof msg>[1]) => { sink.blockedKeys.push(msg(key, params)); return out; };
  const keys = SYSTEMS.map((s) => s.key), positive = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  const invalid = invalidField(given, { nchZone: [...ZONES], site: [...SITES], system: keys, systemY: keys, joints: [...JOINTS], tx: positive, ty: positive })
    ?? invalidField(codeInput<ClBasisInput>(input, CL_ADAPTER.basis), { category: [...CATEGORIES] });
  if (invalid) { sink.blockedKeys.push(invalid); return out; }
  const dirs = given.directions ?? { x: true, y: true };
  if (!dirs.x && !dirs.y) return block('loads.tr.noDirection');
  const place = comuna(given.comuna);
  if (given.comuna !== undefined && !place) return block('loads.cl.seismic.ind.blocked.comuna', { comuna: String(given.comuna) });
  const zone = place?.zone ?? given.nchZone;
  if (zone === undefined) return block('loads.cl.seismic.ind.blocked.zone');
  const site = given.site ?? INDUSTRIAL_DEFAULTS.site;
  if (site === 'F') return block('loads.cl.seismic.ind.blocked.siteStudy');
  const st = SITE[site], ar = ZONE_AR[zone], category = categoryOf(input), I = IMPORTANCE[category];
  const joints = given.joints ?? INDUSTRIAL_DEFAULTS.joints;
  const system = { x: findIndustrialSystem(given.system ?? INDUSTRIAL_DEFAULTS.system)!, y: findIndustrialSystem(given.systemY ?? given.system ?? INDUSTRIAL_DEFAULTS.system)! };
  if (given.site === undefined) sink.assumptions.push(msg('loads.cl.seismic.assumption.site', { site }));
  if (given.system === undefined) sink.assumptions.push(msg('loads.cl.seismic.ind.assumption.system'));
  sink.refs.push(
    N2369('Tabla 2', 'zonificación sísmica por comuna'), N2369('Tabla 3', 'aceleración máxima de referencia Ar'), N2369('4.3.2', 'coeficiente de importancia'),
    N2369('Tabla 6', 'parámetros del suelo'), N2369('Tabla 7', 'factor R y razón de amortiguamiento'),
  );
  if (place) sink.derivation.push(msg('loads.cl.seismic.ind.derivation.comuna', { comuna: place.comuna, region: place.region, zone }));
  sink.derivation.push(msg('loads.cl.seismic.ind.derivation.zone', { zone, ar, category, i: I }));
  sink.derivation.push(msg('loads.cl.seismic.ind.derivation.site', { site, s: st.s, r: st.r, t0: st.t0, p: st.p, q: st.q, t1: st.t1 }));

  const floor = clIndustrialLiveInMass(input.occupancyKey, input);
  const roofKey = input.roof?.use === 'occupancy' ? input.roof.occupancyKey : undefined;
  const roof = roofKey ? clIndustrialLiveInMass(roofKey, input) : 0;
  const mass = weighLevels(input, levels, sink, { floor, roof, maintenance: 0 });
  if (!mass) return out;
  const { elevated, base, height: H, p: P } = mass;
  sink.refs.push(N2369('5.1.2', 'masa sísmica'));
  sink.derivation.push(msg('loads.cl.seismic.ind.derivation.mass', { share: floor * 100, roof: roof * 100, p: round(P, 1) }));
  for (const l of elevated) sink.derivation.push(msg('loads.cl.seismic.derivation.level', { level: round(l.elevation, 2), w: round(l.weightKN, 1) }));

  for (const s of new Set([system.x, system.y])) {
    if (s.oneStorey && elevated.length > 1) return block('loads.cl.seismic.ind.blocked.oneStorey', { system: msg(`loads.cl.seismic.ind.system.${s.key}`), levels: elevated.length });
  }
  sink.refs.push(N2369('5.4.1', 'espectro de diseño'), N2369('5.5.1', 'fuerza sísmica de corte basal'), N2369('5.5.2', 'distribución en altura'), N2369('5.12', 'corte basal mínimo'), N2369('5.13', 'corte basal máximo'));
  const heights = elevated.map((l) => ({ h: l.elevation - base, w: l.weightKN }));
  const byAxis: IndustrialDetail['byAxis'] = {};
  for (const axis of ['x', 'y'] as const) {
    const sys = system[axis], t = axis === 'x' ? given.tx : given.ty, damping = dampingOf(sys, joints);
    const q = industrialCoefficient({ r: sys.r, damping, site: st, ar, importance: I, t, uncapped: given.uncapped });
    const v = q.c * P, forces = storeyForces(heights, v);
    byAxis[axis] = { t: t ?? null, c: q.c, r: sys.r, damping, governs: q.governs, v, forces };
    if (!dirs[axis]) continue;
    const dir = axis.toUpperCase(), name = msg(`loads.cl.seismic.ind.system.${sys.key}`);
    sink.derivation.push(q.rStar === null
      ? msg('loads.cl.seismic.ind.derivation.peak', { dir, system: name, r: sys.r, xi: damping, c: round(q.raw, 4) })
      : msg('loads.cl.seismic.ind.derivation.spectrum', { dir, system: name, r: sys.r, xi: damping, t: round(t!, 3), rStar: round(q.rStar, 3), c: round(q.raw, 4) }));
    sink.derivation.push(q.max === null
      ? msg('loads.cl.seismic.ind.derivation.minimum', { dir, min: round(q.min, 4), c: round(q.c, 4) })
      : msg('loads.cl.seismic.ind.derivation.limits', { dir, min: round(q.min, 4), max: round(q.max, 4), c: round(q.c, 4) }));
    sink.derivation.push(msg('loads.cl.seismic.ind.derivation.shear', { dir, c: round(q.c, 4), p: round(P, 1), v: round(v, 1) }));
    elevated.forEach((l, j) => sink.derivation.push(msg('loads.cl.seismic.ind.derivation.storey', { dir, level: round(l.elevation, 2), f: round(forces[j]!, 2) })));
  }
  if ((dirs.x && given.tx === undefined) || (dirs.y && given.ty === undefined)) sink.assumptions.push(msg('loads.cl.seismic.ind.assumption.period'));

  const cv = verticalCoefficient({ site: st, ar, importance: I });
  sink.refs.push(N2369('5.7.1', 'acción sísmica vertical'), N2369('4.5.2', 'simultaneidad de las direcciones'));
  sink.derivation.push(msg('loads.cl.seismic.ind.derivation.vertical', { k: st.vertical, cv: round(cv, 4) }));

  const push = (nameKey: string, nameParams: Record<string, string>, group: string, fx: number, fy: number) => {
    const caseIndex = sink.cases.length;
    sink.cases.push({ existingId: null, type: 'E', nameKey, nameParams, group });
    elevated.forEach((l, j) => {
      for (const n of seismicLevelLoads(input.model.nodes, l, fx * byAxis.x!.forces[j]!, fy * byAxis.y!.forces[j]!, 0)) {
        sink.nodal.push({ nodeId: n.nodeId, caseType: 'E', caseIndex, fx: n.fx, fy: n.fy, fz: 0, ...(n.mz ? { mz: n.mz } : {}) });
      }
    });
  };
  const k = COMPONENT_SHARE;
  if (dirs.x && dirs.y) {
    for (const t of [1, -1]) push('loads.cl.seismic.ind.case.pair', { dir: 'X', other: 'Y', sign: t > 0 ? '+' : '−' }, HORIZONTAL_LEADS, 1, t * k);
    for (const t of [1, -1]) push('loads.cl.seismic.ind.case.pair', { dir: 'Y', other: 'X', sign: t > 0 ? '+' : '−' }, HORIZONTAL_LEADS, t * k, 1);
    for (const t of [1, -1]) push('loads.cl.seismic.ind.case.vertical', { sign: t > 0 ? '+' : '−' }, VERTICAL_LEADS, k, t * k);
  } else {
    const dir = dirs.x ? 'X' : 'Y', x = dirs.x ? 1 : 0, y = dirs.y ? 1 : 0;
    push('loads.cl.seismic.ind.case.single', { dir }, HORIZONTAL_LEADS, x, y);
    push('loads.cl.seismic.ind.case.singleVertical', { dir }, VERTICAL_LEADS, k * x, k * y);
  }

  if (!staticAllowed({ category, levels: elevated.length, heightM: H })) {
    sink.refs.push(N2369('5.2.2', 'alcance del análisis estático'));
    sink.unsupportedKeys.push(msg('loads.cl.seismic.ind.note.static', { category, levels: elevated.length, height: round(H, 1), maxLevels: STATIC_LEVELS, maxHeight: STATIC_HEIGHT_M }));
  }
  if (input.seismic.modal !== undefined) sink.unsupportedKeys.push(msg('loads.cl.seismic.ind.note.modalIgnored'));
  sink.unsupportedKeys.push(msg('loads.cl.seismic.ind.note.drift'), msg('loads.cl.seismic.ind.note.operation'), msg('loads.cl.seismic.ind.note.notCovered'));

  const main = governingAxis(byAxis, (a) => a.v);
  const clIndustrial: IndustrialDetail = { zone, ar, importance: I, site, s: st.s, height: H, cv, share: Math.max(floor, roof), byAxis };
  const detail: ClIndustrialPlanDetail = { source: 'manual', stories: [], c: main.c, t: main.t ?? 0, ta: main.t ?? 0, r: main.r, clIndustrial };
  out.seismicWeight = derived(P, [N2369('5.1.2')], 'kN');
  out.baseShear = derived(main.v, [N2369('5.5.1')], 'kN');
  out.seismicDetail = detail;
  return out;
}

const has = (c: LoadCombinationSpec, symbol: string) => c.terms.some((t) => t.symbol === symbol && t.factor !== 0);

/** 4.5.1 and 4.5.2: 1,2 D + a L + E and 0,9 D + E take the place of the earthquake of NCh 3171, with E in the three directions at once. */
export function clIndustrialCombinations(combinations: LoadCombinationSpec[], detail: SeismicPlanDetail | undefined, sink: PlanSink): LoadCombinationSpec[] {
  const d = (detail as ClIndustrialPlanDetail | undefined)?.clIndustrial;
  if (!d) return combinations;
  const replaced = (c: LoadCombinationSpec) => c.purpose !== 'service' && has(c, 'E') && c.refs.some((r) => String(r.regulation) === 'nch-3171');
  if (!combinations.some(replaced)) {
    if (combinations.some((c) => has(c, 'E'))) sink.unsupportedKeys.push(msg('loads.cl.seismic.ind.note.ownCombinations'));
    return combinations;
  }
  const ref = N2369('4.5.1', 'combinaciones de cargas con sismo');
  const live = combinations.some((c) => replaced(c) && has(c, 'L'));
  const rules: Array<{ id: string; basic: 5 | 7; dead: number; live: number }> = [
    ...(live ? [{ id: 'NCh2369-1', basic: 5 as const, dead: 1.2, live: d.share }] : []),
    { id: live ? 'NCh2369-1D' : 'NCh2369-1', basic: 5, dead: 1.2, live: 0 },
    { id: 'NCh2369-2', basic: 7, dead: 0.9, live: 0 },
  ];
  const at = (v: number) => +v.toFixed(4);
  const seismic = rules.flatMap((r) => [HORIZONTAL_LEADS, VERTICAL_LEADS].flatMap((group) => [1, -1].map((sign): LoadCombinationSpec => {
    const ez = sign * d.cv * (group === HORIZONTAL_LEADS ? COMPONENT_SHARE : 1);
    const terms: CombinationTerm[] = [{ symbol: 'D', factor: at(r.dead + ez) }, ...(r.live ? [{ symbol: 'L' as const, factor: at(r.live * (1 + ez)) }] : []), { symbol: 'E', factor: 1, group }];
    const rule = `${r.id}${sign > 0 ? '+' : '-'}${group === HORIZONTAL_LEADS ? '0.3' : ''}Ez`;
    return {
      id: rule, basic: r.basic, terms, label: combinationLabel(terms), refs: [ref], notes: [],
      origin: { code: CL_ADAPTER.industrial, family: 'chile', edition: '2025', rule, purpose: 'strength' },
    };
  })));
  sink.refs.push(ref);
  sink.derivation.push(msg('loads.cl.seismic.ind.derivation.combinations', { a: d.share, cv: round(d.cv, 4), cv3: round(COMPONENT_SHARE * d.cv, 4) }));
  if (combinations.some((c) => has(c, 'S'))) sink.unsupportedKeys.push(msg('loads.cl.seismic.ind.note.snow'));
  return [...combinations.filter((c) => !replaced(c)), ...seismic];
}
