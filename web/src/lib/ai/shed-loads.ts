/**
 * The loads of a generated shed, where the generator knows what carries them: the roof sheeting
 * spans between purlins, the long walls between the frames' columns, and the gable walls on posts
 * from the ground to the end trusses. The general generator (`load-plan.ts`) reads a bare frame
 * and loads every roof member with one width, purlins and top chords alike.
 *
 * Built as a `LoadPlan`, so it is applied, marked and combined as the load generator's own.
 * Pure: no store.
 */
import { fromProject } from '../codes/regulation';
import { msg, round, type EngineMessage } from '../codes/message';
import type { CombinationInputs, LoadCombinationSpec } from '../codes/cirsoc101/combinations';
import { loadCodeFor, withOrigin } from '../codes/families';
import type { CodeFamilyId } from '../codes/families/origin';
import type { CombinationCode, ImposedLoadCode } from '../codes/families/load-codes';
import type { LoadPlan, LoadPlanInput, PlanSink, PlannedCase, PlannedDistributed, PlannedNodal } from '../engine/loads/load-plan';
import type { Site } from './site';
import { craneImpact, horizontalForces, impactAssumed, leastWheelLoadKn, DEFAULT_WHEEL_BASE_M, type CraneInput, type Runway } from './crane-loads';
import { planCranes, type CraneLayout } from './shed/cranes';
import { Z, selfWeightAtNodes, shares, shedGeometry, symmetric, type CaseLoads, type RoleOf, type ShedLoadModel } from './shed/geometry';
import { seismicCodeOf } from './shed/seismic';
import { addSeismic, addSnow, addWind, type PlanBook, type SeismicOutcome, type ShedSnow } from './shed/site-actions';
import type { ProjectLoadCodes } from './shed/skeleton';
import { roofKind } from './shed/wind';

export { shedGeometry, symmetric, totalAlong, type ShedLoadModel } from './shed/geometry';

export interface ShedLoadInput {
  model: ShedLoadModel;
  /** The generator's role of each member. */
  roleOf: RoleOf;
  /** Ground to the column heads, m: what stands below it carries the walls. */
  clearHeight: number;
  /** Superimposed roof dead load, kN/m² of roof; roof live load Lr, kN/m² of plan. */
  dead: number;
  live: number;
  site?: Site;
  /** The project's codes with what each reads (`site/project-codes.ts`). */
  codes: ProjectLoadCodes;
  /** The overhead crane, when the shed has one and its wheel load is known. */
  crane?: CraneInput;
  /** The spans (1-based) with a crane each; all spans when absent. */
  craneSpans?: readonly number[];
  /** The spans' width and the rail's height, m: which span each runway line serves, and where the crane's horizontal forces act. */
  craneLayout?: { spanM: number; railHeightM: number };
}

export interface ShedLoadPlan extends LoadPlan {
  /** What each code read: the site's values, the roof's shape and the seismic system taken. */
  codeInputs: Readonly<Record<string, unknown>>;
}

/**
 * The plan: roof dead load (by slope) and roof live load Lr (by plan) on the purlins; with a site,
 * the wind, the snow and the earthquake of the project's own codes; and the basis code's strength
 * combinations of all of them. An action a code cannot give is left out and says why.
 */
export function shedLoadPlan(input: ShedLoadInput): ShedLoadPlan {
  const { model: m, site, codes } = input;
  const basis = loadCodeFor(codes.regulations.basis.adapterId) as CombinationCode;
  const g = shedGeometry(m, input.roleOf, input.clearHeight);
  const cases: PlannedCase[] = [], distributed: PlannedDistributed[] = [], nodal: PlannedNodal[] = [];
  const book: PlanBook = {
    addCase(c, loads) {
      const caseIndex = cases.length;
      cases.push({ ...c, existingId: null, own: true, category: basis.categoryOf(c.type) });
      for (const d of loads.distributed) distributed.push({ ...d, caseType: c.type, caseIndex });
      for (const n of loads.nodal) nodal.push({ ...n, caseType: c.type, caseIndex });
    },
    derivation: [], assumptions: [], unsupported: [], refs: [], factors: {},
  };
  const { derivation, assumptions } = book;

  const { around } = shares(g.stations);
  const stationIndex = new Map(g.stations.map((st, k) => [st.x.toFixed(3), k]));
  const slopeWidth = (k: number) => around(k).reduce((w, s) => w + s.length / 2, 0);
  const planWidth = (k: number) => around(k).reduce((w, s) => w + Math.abs(s.b.x - s.a.x) / 2, 0);
  const gravity = (per: (k: number) => number): CaseLoads => ({
    distributed: g.purlins.flatMap((e) => {
      const k = stationIndex.get(m.nodes.get(e.nodeI)!.x.toFixed(3));
      const q = k === undefined ? 0 : per(k);
      return q > 0 ? [{ elementId: e.id, q: -q, qJ: -q, frame: 'global' as const }] : [];
    }),
    nodal: [],
  });
  book.addCase({ type: 'D', nameKey: 'autoLoad.deadCase' }, gravity((k) => input.dead * slopeWidth(k)));
  if (input.live > 0) book.addCase({ type: 'Lr', nameKey: 'autoLoad.roofLiveCase' }, gravity((k) => input.live * planWidth(k)));
  assumptions.push(msg('ai.site.roofWorker', { code: (loadCodeFor(codes.regulations.loads.adapterId) ?? basis).title }));

  const layout: CraneLayout | null = input.crane ? { crane: input.crane, roleOf: input.roleOf, ...(input.craneSpans ? { craneSpans: input.craneSpans } : {}), ...(input.craneLayout ? { craneLayout: input.craneLayout } : {}) } : null;
  const crane = layout ? planCranes(m, layout) : null;

  let seismic: SeismicOutcome | null = null, snow: ShedSnow | null = null;
  if (site) {
    const at = { model: m, g, site, codes };
    snow = addSnow(at, roofKind(g.stations) === 'mono', book);
    // With cranes, a mirrored wind stands for the other only where the crane patterns are their own mirror image too.
    addWind(at, { x: symmetric(m, 'x') && (!crane || crane.closed.x), y: symmetric(m, 'y') && (!crane || crane.closed.y) }, book);
    // The weight above the base: the members' own, half at each end, and the roof's dead load at the purlins' ends.
    const weight = selfWeightAtNodes(m);
    // A crane's own weight is permanent: bridge and trolley, half on each rail at the middle station; the hanging load is not.
    for (const c of crane?.mass ?? []) weight.set(c.nodeId, (weight.get(c.nodeId) ?? 0) + c.kn);
    for (const d of distributed.filter((x) => x.caseType === 'D')) {
      const e = m.elements.get(d.elementId)!;
      const a = m.nodes.get(e.nodeI)!, b = m.nodes.get(e.nodeJ)!;
      const w = -d.q * Math.hypot(b.x - a.x, b.y - a.y, Z(b) - Z(a));
      weight.set(a.id, (weight.get(a.id) ?? 0) + w / 2);
      weight.set(b.id, (weight.get(b.id) ?? 0) + w / 2);
    }
    seismic = addSeismic(at, weight, input.live, snow, book);
    if (seismic && crane?.mass.length) assumptions.push(msg(crane.selfWeight.estimated ? 'ai.crane.seismicMassEstimated' : 'ai.crane.seismicMass', { weight: round(crane.selfWeight.kn, 1), station: round(crane.middle, 2) }));
  } else {
    assumptions.push(msg('ai.site.none'));
  }

  if (input.crane && crane) addCranes(m, input.crane, crane, basis, book);

  const has = (type: string) => cases.some((c) => c.type === type);
  const ci: CombinationInputs = {
    present: { L: has('L'), Lr: has('Lr'), S: has('S'), R: false, W: has('W'), E: has('E'), F: false, H: false },
    // L here is the crane's alone (§4.9), which is no occupancy of Tabla 4.1: Exception 1 has no Lo to read, and L keeps 1,0.
    earthPressurePermanent: true,
    ...(seismic && Object.keys(seismic.companions).length ? { seismicCompanions: seismic.companions } : {}),
  };
  const strength = basis.strength(ci, combinedAs(basis, codes, g.slopeDeg, has('L'), has('S')));
  // With the crane as the only L, the engine's «Lo unknown» reads as if an Lo could lower it: the crane's own reason instead.
  const craneOnly = cases.some((c) => c.alternatives === 'crane');
  const reason = (n: EngineMessage) => (craneOnly && n.key === 'loads.cirsoc101.exception1.unknownLo' ? msg('ai.crane.companionFull') : n);
  const sink: PlanSink = { cases, nodal, distributed, derivation, refs: book.refs, assumptions, unsupportedKeys: book.unsupported, blockedKeys: [] };
  const combinations = vertical(codes, strength.combinations, seismic, sink)
    .map((c) => withOrigin({ ...c, notes: c.notes.map(reason) }, basis));
  derivation.push(...strength.notes.map(reason), msg('loadPlan.derivation.combinationCount', { count: combinations.length }));

  return {
    outcome: 'READY',
    cases, distributed, nodal, surface: [], thermal: [], combinations,
    factors: {
      occupancy: fromProject(input.live, 'kN/m²'),
      liveReduced: fromProject(input.live, 'kN/m²'),
      deadTotal: fromProject(input.dead, 'kN/m²'),
      ...book.factors,
    },
    levels: [],
    ...(seismic ? { seismic: seismic.detail, seismicGeneration: 'static' as const } : {}),
    codeInputs: { ...codes.codeInputs, ...(snow ? { [snow.adapterId]: snow.codeInput } : {}), ...(seismic?.codeInput ? { [seismic.adapterId]: seismic.codeInput } : {}) },
    generatedBy: basis.adapterId,
    assumptions, unsupportedKeys: book.unsupported, refs: [...strength.refs, ...book.refs], derivation, blockedKeys: [],
  };
}

function vertical(codes: ProjectLoadCodes, combinations: LoadCombinationSpec[], seismic: SeismicOutcome | null, sink: PlanSink): LoadCombinationSpec[] {
  const code = seismic ? seismicCodeOf(codes) : undefined;
  return code?.vertical && code.verticalByCode ? code.vertical(combinations, seismic!.detail, sink) : combinations;
}

/** Codes that combine L by the use of the floor: a crane's stays whole or nearly beside the others, as a store's does. */
const STORES: Partial<Record<CodeFamilyId, (loads: ImposedLoadCode) => string | undefined>> = {
  eurocode: (loads) => loads.occupancies?.().find((o) => o.category === 'storage' || o.key.startsWith('E'))?.key,
  brazil: (loads) => loads.occupancies?.().find((o) => o.category === 'storage')?.key,
};

/** What a basis code reads of a plan to combine it: its own settings, the roof's slope and the use the live load is of. */
function combinedAs(basis: CombinationCode, codes: ProjectLoadCodes, slopeDeg: number, crane: boolean, snow: boolean): LoadPlanInput {
  const loads = loadCodeFor(codes.regulations.loads.adapterId);
  const occupancyKey = crane && loads?.role === 'loads' ? STORES[basis.family]?.(loads) : undefined;
  return {
    regulations: codes.regulations, codeInputs: codes.codeInputs, model: { loadCases: [] }, roof: { use: 'maintenance', dead: 0, slopeDeg },
    ...(occupancyKey ? { occupancyKey } : {}), ...(snow ? { snow: { enabled: true } } : {}),
  } as unknown as LoadPlanInput;
}

function addCranes(m: ShedLoadModel, input: CraneInput, crane: ReturnType<typeof planCranes>, basis: CombinationCode, book: PlanBook): void {
  const { assumptions } = book, plan = crane.plan;
  const fromI = (r: Runway) => m.elements.get(r.elementId)!.nodeI === r.nodeAtY0;
  for (const p of plan.patterns) {
    const h = horizontalForces(input);
    const config = p.cranes.map((c) => `${c.span}: ${c.heavy === 'low' ? 'x−' : 'x+'} ${h.lateral ? (c.lateral > 0 ? '+X' : '−X') : '0'} ${h.braking ? (c.along > 0 ? '+Y' : '−Y') : '0'}`).join(' · ');
    const nameParams: Record<string, string | number> = p.key === 'column'
      ? { y: round(p.at, 2), wheels: p.wheelsY.map((y) => round(y, 2)).join(', '), config }
      : { y0: round(p.at, 2), y1: round(p.at + crane.bay(p.at), 2), wheels: p.wheelsY.map((y) => round(y, 2)).join(', '), config };
    book.addCase({ type: 'L', nameKey: p.key === 'column' ? 'autoLoad.craneAtFrame' : 'autoLoad.craneForRunway', nameParams, alternatives: 'crane' }, {
      distributed: p.distributed.map((d) => {
        const r = crane.runways.find((x) => x.elementId === d.elementId)!;
        if (fromI(r) || d.a === undefined || d.b === undefined) return d;
        const L = r.y1 - r.y0;
        return { ...d, a: L - d.b, b: L - d.a };
      }),
      nodal: p.nodal,
    });
  }
  if (plan.refusal) { assumptions.push(msg(plan.refusal.key, plan.refusal.params as never)); return; }
  if (!plan.coverage) return;
  const least = leastWheelLoadKn(input), cov = plan.coverage;
  assumptions.push(
    msg('ai.crane.coverage', { cranes: cov.cranes.join(', '), states: cov.states, stations: cov.stations.map((y) => round(y, 2)).join(', '), column: cov.column, runway: cov.runway, total: cov.column + cov.runway }),
    ...craneRules(input, basis),
    msg(input.leastWheelLoadKn !== undefined ? 'ai.crane.leastWheelGiven' : 'ai.crane.leastWheel', { least: round(least, 1) }),
    msg(basis.family === 'cirsoc' ? 'ai.crane.companionFull' : basis.family === 'aci-aisc' ? 'ai.crane.companionFullAsce' : 'ai.crane.companionByCode', { code: basis.title }),
    msg('ai.crane.selfWeightInL', { weight: round(crane.selfWeight.kn, 1) }),
    msg('ai.crane.scope'),
  );
  if (input.trolleyT === undefined) assumptions.push(msg('ai.crane.trolleyMissing', { capacity: input.capacityT }));
  if (input.wheelBaseM === undefined) assumptions.push(msg('ai.crane.wheelBaseAssumed', { base: DEFAULT_WHEEL_BASE_M }));
  if (plan.runwayReach) assumptions.push(msg('ai.crane.runwayReach', { percent: Math.round((100 * plan.runwayReach.reached) / plan.runwayReach.ideal) }));
}

/** Whose percentages the crane's impact, lateral and braking forces take. */
function craneRules(input: CraneInput, basis: CombinationCode): EngineMessage[] {
  const impact = Math.round(100 * craneImpact(input));
  if (basis.family === 'cirsoc') return [msg('ai.crane.loads'), ...(impactAssumed(input) ? [msg('ai.crane.handAssumed', { impact })] : [])];
  if (basis.family !== 'aci-aisc') return [msg('ai.crane.loadsReference', { impact, code: basis.title })];
  if (impactAssumed(input)) return [msg('ai.crane.classAssumed', { impact })];
  return [input.operation === 'hand' ? msg('ai.crane.loadsAsceHand') : msg('ai.crane.loadsAsce', { impact, class: input.serviceClass ?? '—' })];
}
