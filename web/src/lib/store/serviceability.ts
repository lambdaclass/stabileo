/**
 * The deflection check, in one place, for every member a limit covers: concrete and steel.
 *
 * It ran for concrete beams only, inside the verification tab, while the report computed its
 * own; steel beams had no deflection check anywhere. Now the verification tab, the report and
 * the Deflections table all read this: the service deflection relative to the chord
 * (`store/service-deflection.ts`) against the span limit, with the long-term multiplier of the
 * member's material — none for steel, which does not creep; for a reinforced concrete beam the
 * cracked section's Ie and ξ/(1 + 50ρ′) with the bars the reinforcement sheets adopted
 * (`store/cracked-deflection.ts`), λΔ = 2 on the gross section for one with no bars.
 */
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { sumCases, engineSum, type CaseSum, type CaseSumRefusal } from './case-sum';
import type { AnalysisResults3D } from '../engine/types-3d';
import { gravityTerms, loadCarryingCaseIds, type GravityTerms } from './gravity-sum';
import { serviceSets, serviceDeflections, type MemberDeflection, type DeflectionBasis } from './service-deflection';
import { checkDeflection, type DeflectionResult } from '../engine/codes/argentina/serviceability';
import { compositeSpanDeflection } from './composite-stage';
import { crackedBasis, type CrackedBasis } from './cracked-deflection';
import { sheetBeamBars, type SheetBeamBarsReader } from './rc-sheet-readers';
import { materialFamilyOf } from '../engine/steel/material-family';
import { memberKindOf } from '../engine/design/member-grouping';
import { usesNbrStability } from './steel-demand-basis';
import { ruleFor, readDeflection, DEFAULT_BEAM_RULE, NBR_8800_BEAM_LIMIT, type DeflectionRule, type RuleContext } from '../engine/deflection-limits';

/** The span limit a beam is checked against when the project states none. */
export const DEFLECTION_LIMIT = `L/${DEFAULT_BEAM_RULE.n}` as const;
/** Long-term multiplier per material family. */
export const LONG_TERM_FACTOR = { concrete: 2.0, steel: 0, other: 0 } as const;

/**
 * Which deflection a concrete member's limit reads, CIRSOC 201-2025 Tabla 24.2.2
 * (docs/codes/CIRSOC/markdown/cirsoc-201-2025/capitulo-24-…md:120-140), by the row the project's
 * L/n names:
 *   ℓ/180  flat roofs not attached to damageable elements: the immediate deflection due to Lr, S, R;
 *   ℓ/360  floors not attached to damageable elements: the immediate deflection due to L;
 *   ℓ/480, ℓ/240  roofs or floors attached to non-structural elements likely, or not likely, to be
 *          damaged: «la suma de la flecha a largo plazo debida a todas las cargas de larga duración,
 *          y la flecha inmediata debida a cualquier sobrecarga adicional» (λΔ by §24.2.4.1.1);
 *   any other n is not a row of the table: the total long-term deflection, (1 + λΔ)·δ, is read
 *          against it, on the safe side, and the row says so.
 */
export type DeflectionReading = 'immediateLive' | 'immediateRoof' | 'afterAttachment' | 'projectTotal';
export function tableReadingOf(n: number): DeflectionReading {
  return n === 360 ? 'immediateLive' : n === 180 ? 'immediateRoof' : n === 480 || n === 240 ? 'afterAttachment' : 'projectTotal';
}

export interface MemberServiceability {
  elementId: number;
  family: 'concrete' | 'steel' | 'other';
  /** Concrete: the deflection its limit read (Tabla 24.2.2). */
  reading?: DeflectionReading;
  deflection: MemberDeflection;
  /** The rule it is checked against, and the deflection that rule reads. */
  rule: DeflectionRule;
  measured: number;
  check: DeflectionResult;
  /** The cracked section it was checked on, when the beam has bars. */
  cracked?: CrackedBasis;
}

/** `unverified`: members a rule covers whose deflection could not be computed, and why; never in `rows`. */
export interface ServiceabilityRun { basis: DeflectionBasis; names: string[]; rows: Map<number, MemberServiceability>; unverified: Map<number, CaseSumRefusal>; refusal?: CaseSumRefusal }

export type SpanCheck = { kind: 'unverified'; refusal: CaseSumRefusal } | { kind: 'check'; row: MemberServiceability } | { kind: 'none' };

export function spanCheck(run: ServiceabilityRun, span: readonly number[]): SpanCheck {
  for (const id of span) {
    const refusal = run.unverified.get(id);
    if (refusal) return { kind: 'unverified', refusal };
  }
  let row: MemberServiceability | undefined;
  for (const id of span) {
    const r = run.rows.get(id);
    if (r && (!row || r.check.ratio > row.check.ratio)) row = r;
  }
  return row ? { kind: 'check', row } : { kind: 'none' };
}

/** How the project's rules see a member: its kind and its groups. */
export function ruleContext(): RuleContext {
  const groupsOf = new Map<number, number[]>();
  for (const g of modelStore.model.groups.values()) {
    for (const id of g.members.elements ?? []) groupsOf.set(id, [...(groupsOf.get(id) ?? []), g.id]);
  }
  const nbr = usesNbrStability();
  const isSteel = (id: number) => materialFamilyOf(modelStore.materials.get(modelStore.elements.get(id)?.materialId ?? -1) as never).family === 'steel';
  return {
    kindOf: (id) => memberKindOf(modelStore.model as never, id),
    groupsOf: (id) => groupsOf.get(id) ?? [],
    beamLimitOf: (id) => (nbr && isSteel(id) ? NBR_8800_BEAM_LIMIT : DEFAULT_BEAM_RULE.n),
  };
}

/**
 * The deflection check of `ids`, or of every member a rule covers (every beam, when the project
 * states no rule), against the rule that applies to each: L/n on the direction it reads, over
 * 2L for a cantilever, with the long-term multiplier of the member's material.
 */
export function deflectionChecks(ids?: Iterable<number>): ServiceabilityRun {
  const svc = serviceSets();
  const ctx = ruleContext();
  const limits = modelStore.deflectionLimits;
  // A member that carries axial force only has no deflection of its own to limit: what its ends
  // move is the deflection of what holds them, which a stiffer section of its own does not change.
  const frame = (id: number) => modelStore.elements.get(id)?.type === 'frame';
  const candidates = (ids ? [...ids] : [...modelStore.elements.keys()]).filter(frame);
  const ruled = new Map<number, DeflectionRule>();
  for (const id of candidates) { const r = ruleFor(id, limits, ctx); if (r) ruled.set(id, r); }
  const rows = new Map<number, MemberServiceability>();
  const unverified = new Map<number, CaseSumRefusal>();
  if (svc.refusal) {
    for (const id of ruled.keys()) unverified.set(id, svc.refusal);
    return { basis: svc.basis, names: svc.names, rows, unverified, refusal: svc.refusal };
  }
  const loads = loadSets();
  const bars = __PUBLIC_FEATURES__.proRcSheets ? sheetBeamBars() : undefined;
  for (const [id, d] of serviceDeflections(ruled.keys(), svc.sets)) {
    const rule = ruled.get(id);
    if (!rule || d.L <= 0) continue;
    const e = modelStore.elements.get(id)!;
    const fam = materialFamilyOf(modelStore.materials.get(e.materialId) as never).family;
    const family = fam === 'concrete' ? 'concrete' : fam === 'steel' ? 'steel' : 'other';
    const measured = readDeflection(d, rule.direction);
    // The length the limit is taken over: the span, or twice it for a cantilever.
    const over = (d.cantilever ? 2 : 1) * d.L;
    if (family === 'concrete') {
      const row = concreteRow(id, d, rule, over, svc, loads, bars);
      if ('refusal' in row) { unverified.set(id, row.refusal); continue; }
      rows.set(id, { elementId: id, family, deflection: d, rule, measured, ...row });
      continue;
    }
    const composite = family === 'steel' && rule.direction !== 'localY' ? compositeSpanDeflection(d.span, svc, (r) => withoutShells(spanSlice(d.span)(r))) : null;
    const read = composite ? (rule.direction === 'localZ' ? composite.delta : Math.hypot(composite.delta, d.maxV)) : measured;
    const check = checkDeflection(d.L, read, rule.n, LONG_TERM_FACTOR[family], over);
    if (composite) check.steps.unshift(...composite.steps);
    rows.set(id, { elementId: id, family, deflection: d, rule, measured, check });
  }
  if (svc.sets.length) {
    const read: CaseSumRefusal = { kind: 'unread', cases: svc.sets.map((s) => s.name).filter(Boolean) };
    for (const id of ruled.keys()) if (!rows.has(id) && !unverified.has(id)) unverified.set(id, read);
  }
  return { basis: svc.basis, names: svc.names, rows, unverified };
}

const SHELL_FIELDS = ['plateStresses', 'quadStresses', 'quadNodalStresses'];
const withoutShells = (r: AnalysisResults3D): AnalysisResults3D =>
  Object.fromEntries(Object.entries(r).filter(([k]) => !SHELL_FIELDS.includes(k))) as unknown as AnalysisResults3D;

const outsideRefusals = new WeakMap<AnalysisResults3D, WeakMap<AnalysisResults3D, Map<boolean, string | null>>>();
/** The engine refuses shells it accepts at Σ|factor| ≤ 1 once Σ|factor| > 1, so that is part of the key. */
function outsideSpanRefusal(upper: AnalysisResults3D, lower: AnalysisResults3D, heavy: boolean): string | null {
  let byLower = outsideRefusals.get(upper);
  if (!byLower) outsideRefusals.set(upper, (byLower = new WeakMap()));
  let byWeight = byLower.get(lower);
  if (!byWeight) byLower.set(lower, (byWeight = new Map()));
  if (!byWeight.has(heavy)) {
    const rest = spanSlice([]);
    const f = heavy ? 1 : 0.5;
    const sum = engineSum([{ caseId: 1, factor: f }, { caseId: 2, factor: -f }], new Map([[1, rest(upper)], [2, rest(lower)]]));
    byWeight.set(heavy, sum.result ? null : sum.detail);
  }
  return byWeight.get(heavy)!;
}

/** A result cut to one span's elements and end nodes; every other field kept, so the engine refuses it on the same grounds. */
function spanSlice(span: readonly number[]): (r: AnalysisResults3D) => AnalysisResults3D {
  const elements = new Set(span);
  const nodes = new Set(span.flatMap((id) => { const e = modelStore.elements.get(id); return e ? [e.nodeI, e.nodeJ] : []; }));
  const own = (rows: unknown) => Array.isArray(rows) ? rows.filter((x: { elementId: number }) => elements.has(x.elementId)) : rows;
  return (r) => {
    const summary = (r as { resultSummary?: Record<string, unknown> }).resultSummary;
    const members = summary && Object.fromEntries(Object.entries(summary).map(([k, v]) => [k, k === 'memberChords' || k === 'memberSpans' ? own(v) : v]));
    return { ...r, ...(members ? { resultSummary: members } : {}), displacements: r.displacements.filter((x) => nodes.has(x.nodeId)), elementForces: r.elementForces.filter((f) => elements.has(f.elementId)) };
  };
}

/** Null sums are the zero baseline: no load of their types acts in any solve. */
type NamedSum = CaseSum & { cases: string[] };
interface LoadSets { D: NamedSum | null; DL: NamedSum | null; DR: NamedSum | null; Dall: NamedSum | null; names: { D: string[]; L: string[]; R: string[] } }
const DEAD = ['D'], LIVE = ['L'], ROOF = ['LR', 'S', 'R'];
function loadSets(): LoadSets | null {
  const perCase = resultsStore.perCase3D;
  if (!perCase.size) return null;
  const carrying = loadCarryingCaseIds();
  const terms = (types: readonly string[]): GravityTerms => {
    const g = gravityTerms(types, { unloaded: true });
    if (g.refusal) return g;
    const kept = g.terms.map((t, i) => ({ t, name: g.names[i]! })).filter(({ t }) => perCase.has(t.caseId) || carrying.has(t.caseId));
    return { terms: kept.map((k) => k.t), names: kept.map((k) => k.name) };
  };
  const sum = (types: readonly string[]): NamedSum | null => {
    const g = terms(types);
    if (g.refusal) return { refusal: g.refusal, cases: g.refusal.cases };
    return g.terms.length ? { ...sumCases(g.terms, perCase), cases: g.names } as NamedSum : null;
  };
  const nm = (types: readonly string[]) => { const g = terms(types); return g.refusal ? g.refusal.cases : g.names; };
  const D = sum(DEAD), DL = sum([...DEAD, ...LIVE]), DR = sum([...DEAD, ...ROOF]), Dall = sum([...DEAD, ...LIVE, ...ROOF]);
  if (!D && !DL && !DR && !Dall) return null;
  const L = nm(LIVE), R = nm(ROOF);
  return { D, DL: L.length || DL?.refusal ? DL : null, DR: R.length || DR?.refusal ? DR : null, Dall, names: { D: nm(DEAD), L, R } };
}

/**
 * A concrete member's row: the deflection its Tabla 24.2.2 row reads. Each immediate deflection on
 * the effective inertia of its own load level (§24.2.3.5, Ma of that level): the deflection due to
 * a load is δ(D + load) − δ(D), each on its own Ie. The long-term part is λΔ = ξ/(1 + 50ρ′) times
 * the immediate deflection under the sustained loads (§24.2.4.1.1), plus the immediate deflection
 * of the live load applied after attachment; the project states no sustained share of the live
 * load, so all of it is taken as sustained, on the safe side: λΔ·δ(all) + [δ(all) − δ(D)].
 */
function concreteRow(id: number, d: MemberDeflection, rule: DeflectionRule, over: number, svc: ReturnType<typeof serviceSets>, loads: ReturnType<typeof loadSets>, bars: SheetBeamBarsReader | undefined):
  { reading: DeflectionReading; check: DeflectionResult; cracked?: CrackedBasis; deflection?: MemberDeflection; measured?: number } | { refusal: CaseSumRefusal } {
  const reading = tableReadingOf(rule.n);
  const read = loads && reading !== 'projectTotal'
    ? [loads.D, reading === 'immediateLive' ? loads.DL : reading === 'immediateRoof' ? loads.DR : loads.Dall]
    : [];
  const refused = read.find((x) => x?.refusal)?.refusal;
  if (refused) return { refusal: refused };
  const at = (results: AnalysisResults3D) => {
    const dd = serviceDeflections([id], [{ id: 0, name: '', results }]).get(id);
    if (!dd) return null;
    const cr = crackedBasis(dd.span, new Map(results.elementForces.map((f) => [f.elementId, f])), bars);
    return { delta: readDeflection(dd, rule.direction) * (cr?.scale ?? 1), cr };
  };
  const added = (upper: AnalysisResults3D, sUpper: number, lower: AnalysisResults3D | null, sLower: number, cases: string[]): number | { refusal: CaseSumRefusal } => {
    if (!lower) { const u = serviceDeflections([id], [{ id: 0, name: '', results: upper }]).get(id); return u ? readDeflection(u, rule.direction) * sUpper : { refusal: { kind: 'unread', cases } }; }
    const outside = outsideSpanRefusal(upper, lower, Math.abs(sUpper) + Math.abs(sLower) > 1);
    if (outside !== null) return { refusal: { kind: 'engine', cases, detail: outside } };
    const slice = spanSlice(d.span);
    const diff = engineSum([{ caseId: 1, factor: sUpper }, { caseId: 2, factor: -sLower }], new Map([[1, withoutShells(slice(upper))], [2, withoutShells(slice(lower))]]));
    if (!diff.result) return { refusal: { kind: 'engine', cases, detail: diff.detail } };
    const dd = serviceDeflections([id], [{ id: 0, name: '', results: diff.result }]).get(id);
    return dd ? readDeflection(dd, rule.direction) : { refusal: { kind: 'unread', cases } };
  };
  const total = (why: string) => {
    const read = (dd: MemberDeflection, results: AnalysisResults3D) => {
      const cracked = crackedBasis(dd.span, new Map(results.elementForces.map((f) => [f.elementId, f])), bars);
      const m = readDeflection(dd, rule.direction);
      const check = cracked ? checkDeflection(dd.L, m * cracked.scale, rule.n, cracked.lambda, over) : checkDeflection(dd.L, m, rule.n, LONG_TERM_FACTOR.concrete, over);
      return { dd, m, cracked, check };
    };
    const governing = svc.sets.flatMap((set) => {
      const dd = serviceDeflections([id], [set]).get(id);
      return dd ? [read(dd, set.results)] : [];
    }).reduce<ReturnType<typeof read> | null>((w, x) => (!w || x.check.deltaTotal > w.check.deltaTotal ? x : w), null);
    if (!governing) {
      const check = checkDeflection(d.L, readDeflection(d, rule.direction), rule.n, LONG_TERM_FACTOR.concrete, over);
      check.steps.unshift(why);
      return { reading: 'projectTotal' as const, check };
    }
    const { dd, m, cracked, check } = governing;
    check.steps.unshift(why);
    if (cracked) check.steps.unshift(ieLine(cracked));
    return { reading: 'projectTotal' as const, check, deflection: dd, measured: m, ...(cracked ? { cracked } : {}) };
  };
  if (reading === 'projectTotal') return total(`L/${rule.n} no es una fila de la Tabla 24.2.2: se lee la flecha total a largo plazo (1 + λΔ)·δ`);
  if (!loads) return total('los casos de carga no están resueltos por separado: se lee la flecha total a largo plazo (1 + λΔ)·δ, del lado seguro');
  const unread = (cases: string[]): { refusal: CaseSumRefusal } => ({ refusal: { kind: 'unread', cases } });
  const D = loads.D ? at(loads.D.result!) : { delta: 0, cr: null };
  if (!D) return unread(loads.D!.cases);
  const steps: string[] = [];
  let demand = 0;
  let governing: CrackedBasis | null | undefined = D.cr;
  if (reading === 'immediateLive' || reading === 'immediateRoof') {
    const live = reading === 'immediateLive' ? loads.DL : loads.DR;
    const name = reading === 'immediateLive' ? loads.names.L : loads.names.R;
    const DX = live ? at(live.result!) : null;
    if (live && !DX) return unread(live.cases);
    if (DX) {
      const due = added(live!.result!, DX.cr?.scale ?? 1, loads.D?.result ?? null, D.cr?.scale ?? 1, live!.cases);
      if (typeof due !== 'number') return due;
      demand = due;
    }
    if (DX?.cr) governing = DX.cr;
    steps.push(DX
      ? `flecha inmediata debida a ${name.join(' + ')} (Tabla 24.2.2): máx. de δ(D + ${reading === 'immediateLive' ? 'L' : 'Lr, S, R'})(x) − δ(D)(x) = ${(demand * 1000).toFixed(2)} mm (picos ${(DX.delta * 1000).toFixed(2)} y ${(D.delta * 1000).toFixed(2)} mm)`
      : `sin casos de ${reading === 'immediateLive' ? 'sobrecarga L' : 'Lr, S ni R'}: flecha inmediata nula`);
    if (D.cr) steps.push(`Ie(D) = ${D.cr.Ie.toExponential(3)} m⁴ con Ma = ${D.cr.Ma.toFixed(1)} kN·m`);
    if (DX?.cr) steps.push(`Ie(D + ${reading === 'immediateLive' ? 'L' : 'Lr, S, R'}) = ${DX.cr.Ie.toExponential(3)} m⁴ con Ma = ${DX.cr.Ma.toFixed(1)} kN·m (Mcr = ${DX.cr.Mcr.toFixed(1)} kN·m)`);
  } else {
    const A = loads.Dall ? at(loads.Dall.result!) : { delta: 0, cr: null };
    if (!A) return unread(loads.Dall!.cases);
    const lambda = (A.cr ?? D.cr)?.lambda ?? LONG_TERM_FACTOR.concrete;
    const due = loads.Dall ? added(loads.Dall.result!, (1 + lambda) * (A.cr?.scale ?? 1), loads.D?.result ?? null, D.cr?.scale ?? 1, loads.Dall.cases) : 0;
    if (typeof due !== 'number') return due;
    demand = due;
    if (A.cr) governing = A.cr;
    steps.push(`parte de la flecha posterior a la unión de los elementos no estructurales (Tabla 24.2.2): λΔ = ${lambda.toFixed(2)}`);
    steps.push(`sin fracción de larga duración declarada para la sobrecarga, se la toma toda de larga duración: máx. de λΔ·δ(todas)(x) + [δ(todas)(x) − δ(D)(x)] = ${(demand * 1000).toFixed(2)} mm (picos ${(A.delta * 1000).toFixed(2)} y ${(D.delta * 1000).toFixed(2)} mm)`);
  }
  const check = checkDeflection(d.L, demand, rule.n, 0, over);
  check.deltaImm = demand; check.deltaLT = 0; check.deltaTotal = demand;
  check.steps = [...steps, ...check.steps.filter((x) => x.startsWith('δ_admisible') || x.startsWith('Ratio'))];
  return { reading, check, ...(governing ? { cracked: governing } : {}) };
}

const ieLine = (c: CrackedBasis) => `Ie = ${c.Ie.toExponential(3)} m⁴ (Ig = ${c.Ig.toExponential(3)}, Icr = ${c.Icr.toExponential(3)}, Mcr = ${c.Mcr.toFixed(1)} kN·m, Ma = ${c.Ma.toFixed(1)} kN·m); λΔ = ${c.lambda.toFixed(2)} con ρ′ = ${c.rhoPrime.toFixed(4)}`;
