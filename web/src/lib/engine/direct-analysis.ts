/**
 * The direct analysis method (AISC 360-16 Chapter C): a second-order analysis of every
 * combination on reduced stiffness, with notional loads, whose forces a member check then reads
 * with an effective length factor of one (C1, C3).
 *
 * ── What is done, clause by clause ─────────────────────────────────
 *
 *   C2.1   second-order: the engine's P-Delta, per combination, on that combination's own factored
 *          loads. Each element's geometric stiffness carries P-δ into the forces at its ends; the moment
 *          it adds between them is the member check's (`steel/member-second-order.ts`). Members are not subdivided,
 *          which the result states.
 *   C2.2b  notional loads Ni = 0.002·α·Yi, α = 1 (LRFD), applied at the nodes where the gravity load
 *          acts and in proportion to it, so each level receives 0.002 of its own gravity load.
 *          In a combination with lateral load they go in the direction of that load, and only when
 *          the ratio of second- to first-order drift exceeds 1.7 (C2.2b(4)); in a gravity-only
 *          combination they always apply, along +X, −X, +Y and −Y in turn, and the direction
 *          giving the largest sway is kept.
 *          A combination that takes notional cases (`case-effects.ts`), directly or through a
 *          composite case at any depth, has its notional loads in them: the analysis adds none of
 *          its own, and their horizontal load is not the combination's lateral load. They act
 *          where the cases put them, at any drift ratio.
 *   C2.3a  0.80 on every stiffness: applied to E of every material, so axial, flexural, torsional
 *          and shell stiffness alike.
 *   C2.3b  τb on the flexural stiffness of steel members: 1 while αPr/Pns ≤ 0.5, else
 *          4(αPr/Pns)(1 − αPr/Pns), with Pns = Fy·Ag. Found by iterating, since Pr comes from the
 *          analysis itself.
 *   C2.3c  or τb = 1 throughout, with an added notional load of 0.001·α·Yi in every combination.
 *
 * NBR 8800:2024 (4.10): a first pass on the unreduced stiffness gives the class of the structure; the
 * medium and large ones are solved again at 80 %. The notional load is 0.3 % of the gravity load, alone
 * in the gravity combinations and, in a large class, also with the lateral loads.
 *
 * The displacements of this analysis are those of a structure at 80 % of its stiffness, and are
 * not for serviceability; the linear results, which the deflection checks read, are not touched.
 *
 * Pure of stores: the model and its combinations come in, results go out.
 */
import { pointGlobal } from './member-point-loads';
import { modelInputRefusal } from './model-input-numbers';
import { plateAnalysisRefusal } from './plate-analysis-refusal';
import type { ModelData } from './solver-service';
import { requireCableAnalysis } from './analysis-validity';
import { materialFamilyOf } from './steel/material-family';
import { catalogueGradeFamily } from './steel/grade-family';
import { prepareSolverInput3D, caseSolverLoads3D, comboSolverLoads3D, imposedRefusal, loadRefusal, resolveCombinationFactors, orphanLoadRefusal } from './solver-service';
import { casesWithDisplacements, imposedOf } from './case-displacements';
import { collapseVariableResults, variableExpansionFor } from './variable-members';
import type { LoadCase, LoadCombination } from '../store/model.svelte';
import type { SolverInput3D, SolverLoad3D, AnalysisResults3D, SolverNode3D } from './types-3d';
import { computeLocalAxes3D } from './local-axes-3d';
import { input3DToWireObject, solvePDelta3D, sumCombinationFactors, torsionGapRefusal } from './wasm-solver';
import { amplification } from './pdelta-amplification';
import { caseOrder, includedCases, withCaseEffects } from './case-effects';
import { combinationCaseIds } from './combination-methods';
import { isCompositeCase } from './loads/combination-cases';
export { amplification } from './pdelta-amplification';

export type TauBMode = 'iterate' | 'unity';

/** `nbr8800`: NBR 8800:2024, 4.10.7; its ratios are the code's, and `notional` and `tauB` are not read. */
export type StabilityMethod = 'aisc' | 'nbr8800';
export type SwayClass = 'small' | 'medium' | 'large';
const NBR_NOTIONAL = 0.003;
/** The share of the stiffness a medium or large sway class is solved with. */
const NBR_STIFFNESS = 0.8;
/** AISC 360 C2.3(a). */
const AISC_STIFFNESS = 0.8;
export const stiffnessOf = (r: Pick<DirectAnalysisResult, 'sway'> | null): number => (r?.sway && r.sway.class !== 'small' ? NBR_STIFFNESS : 1);

/** 4.10.4: sensitivity to lateral displacement by the largest second- over first-order drift, on unreduced stiffness. */
export const swayClassOf = (ratio: number): SwayClass => (ratio <= 1.1 ? 'small' : ratio <= 1.4 ? 'medium' : 'large');

/** The share of an element's flexural stiffness behind a combination's forces: what the moment its own deflection adds is read on. */
export const stiffnessShare = (r: DirectAnalysisResult) => (elementId: number, comboId: number): number =>
  (r.settings.method === 'nbr8800' ? stiffnessOf(r) : AISC_STIFFNESS * (r.info.get(comboId)?.tauB.get(elementId) ?? 1));

export interface DirectAnalysisSettings {
  /** Notional load ratio, C2.2b(1). */
  notional: number;
  tauB: TauBMode;
  method?: StabilityMethod;
  maxIter?: number;
  tol?: number;
}

export const DEFAULT_DIRECT_SETTINGS: DirectAnalysisSettings = { notional: 0.002, tauB: 'iterate' };

/** `cases`: the combination's own notional cases are its notional loads. */
export type NotionalDirection = 'none' | 'lateral' | 'cases' | '+X' | '-X' | '+Y' | '-Y';

export interface DirectComboInfo {
  comboId: number;
  /** Where the notional loads went. `lateral` follows the combination's own lateral load. */
  notional: NotionalDirection;
  /** Second- over first-order drift, the governing node's. */
  b2: number;
  converged: boolean;
  /** False when no second-order equilibrium exists at this load: the results are not for design. */
  stable: boolean;
  iterations: number;
  /** τb per steel member below one; members absent carry τb = 1. */
  tauB: Map<number, number>;
}

export interface DirectAnalysisResult {
  perCombo: Map<number, AnalysisResults3D>;
  info: Map<number, DirectComboInfo>;
  settings: DirectAnalysisSettings;
  /** NBR 8800 only: the class of 4.10.4 and the drift ratio it comes from. */
  sway?: { class: SwayClass; ratio: number };
}

/** One P-Delta solve: on a worker when the caller has one, on this thread otherwise. */
export type PDeltaRunner = (input: SolverInput3D, maxIter: number, tol: number) => Promise<{
  results: AnalysisResults3D; linearResults?: AnalysisResults3D; converged: boolean; iterations: number;
  isStable?: boolean;
  b2Factor?: number; amplification?: Array<{ nodeId: number; ratio: number }>;
}>;

export const mainThreadPDelta: PDeltaRunner = async (input, maxIter, tol) => solvePDelta3D(input, maxIter, tol);

/** A runner over the worker pool, falling back to this thread when there is none. */
export function workerPDelta(pdelta3DInWorker: (wire: unknown, maxIter: number, tol: number) => Promise<any>): PDeltaRunner {
  return async (input, maxIter, tol) => {
    // A section missing its torsion data (no J, or no shear centre for a monosymmetric shape) is
    // refused by name on the main thread. The wire object drops the web-only `torsionGap`, so the
    // worker cannot see it and would publish forces without the flexural-torsional coupling:
    // such a model goes to the main thread, which says why it refuses.
    if (torsionGapRefusal(input, 'pdelta')) return mainThreadPDelta(input, maxIter, tol);
    try {
      // The worker finishes the solve (`solve-finish.ts`); its member forces already carry the
      // geometric stiffness, as the engine reports them.
      return await pdelta3DInWorker(input3DToWireObject(input), maxIter, tol);
    } catch {
      return mainThreadPDelta(input, maxIter, tol);
    }
  };
}

// ─── Gravity at the nodes ────────────────────────────────────────

/**
 * Each node's share of the downward load (global −Z), kN, and the load's horizontal resultant.
 *
 * Member loads are given to their end nodes by statics, as a simply supported span would, which
 * is what "the gravity load at that level" means for a load applied between floors.
 */
export function nodeGravity(input: SolverInput3D, loads: SolverLoad3D[], displayLeftHand = false): { gravity: Map<number, number>; lateral: { x: number; y: number } } {
  const gravity = new Map<number, number>();
  const add = (id: number, g: number) => gravity.set(id, (gravity.get(id) ?? 0) + g);
  let hx = 0, hy = 0;
  const axesOf = (elementId: number, leftHand: boolean | undefined) => {
    const e = input.elements.get(elementId);
    if (!e) return null;
    const a = input.nodes.get(e.nodeI), b = input.nodes.get(e.nodeJ);
    if (!a || !b) return null;
    const localY = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
    return { e, axes: computeLocalAxes3D(a as SolverNode3D, b as SolverNode3D, localY, e.rollAngle, leftHand) };
  };
  for (const l of loads) {
    if (l.type === 'nodal') {
      add(l.data.nodeId, -l.data.fz);
      hx += l.data.fx; hy += l.data.fy;
    } else if (l.type === 'distributed') {
      const m = axesOf(l.data.elementId, displayLeftHand);
      if (!m) continue;
      const { ex, ey, ez, L } = m.axes;
      const a = l.data.a ?? 0, b = l.data.b ?? L, span = b - a;
      if (!(span > 0)) continue;
      // Global vector of the load at each end of its stretch, then the trapezoid's resultant.
      const gI = (i: 0 | 1 | 2) => (l.data.qXI ?? 0) * ex[i]! + l.data.qYI * ey[i]! + l.data.qZI * ez[i]!;
      const gJ = (i: 0 | 1 | 2) => (l.data.qXJ ?? 0) * ex[i]! + l.data.qYJ * ey[i]! + l.data.qZJ * ez[i]!;
      const total = (i: 0 | 1 | 2) => ((gI(i) + gJ(i)) / 2) * span;
      const tz = total(2);
      // Centroid of the trapezoid from end I of the member.
      const wI = -gI(2), wJ = -gJ(2);
      const xc = Math.abs(wI + wJ) > 1e-12 ? a + (span * (wI + 2 * wJ)) / (3 * (wI + wJ)) : (a + b) / 2;
      add(m.e.nodeI, -tz * (1 - xc / L));
      add(m.e.nodeJ, -tz * (xc / L));
      hx += total(0); hy += total(1);
    } else if (l.type === 'pointOnElement') {
      const m = axesOf(l.data.elementId, input.leftHand);
      if (!m) continue;
      const { F: [fx, fy, fz] } = pointGlobal(l.data, m.axes);
      const shareJ = l.data.a / m.axes.L;
      add(m.e.nodeI, -fz * (1 - shareJ));
      add(m.e.nodeJ, -fz * shareJ);
      hx += fx; hy += fy;
    }
  }
  return { gravity, lateral: { x: hx, y: hy } };
}

/** Horizontal loads at the nodes, `ratio` of each node's gravity, along the unit vector (ux, uy). */
export function notionalLoads(gravity: Map<number, number>, ratio: number, ux: number, uy: number): SolverLoad3D[] {
  const out: SolverLoad3D[] = [];
  for (const [nodeId, g] of gravity) {
    if (!(g > 0)) continue;
    out.push({ type: 'nodal', data: { nodeId, fx: ratio * g * ux, fy: ratio * g * uy, fz: 0, mx: 0, my: 0, mz: 0 } });
  }
  return out;
}

// ─── Stiffness ───────────────────────────────────────────────────

/** `factor` on every material's E, and τb on the flexural stiffness of the members given. */
export function reducedStiffness(input: SolverInput3D, tauB: Map<number, number>, factor = AISC_STIFFNESS): SolverInput3D {
  const out: SolverInput3D = {
    ...input,
    materials: new Map([...input.materials].map(([id, m]) => [id, { ...m, e: m.e * factor }])),
    sections: new Map(input.sections),
    elements: new Map(input.elements),
  };
  let next = Math.max(0, ...out.sections.keys()) + 1;
  const made = new Map<string, number>();
  for (const [id, t] of tauB) {
    if (!(t < 1)) continue;
    const el = out.elements.get(id);
    const base = el && out.sections.get(el.sectionId);
    if (!el || !base) continue;
    const key = `${el.sectionId}|${t.toFixed(4)}`;
    let sid = made.get(key);
    if (sid === undefined) {
      sid = next++;
      out.sections.set(sid, { ...base, id: sid, iy: base.iy * t, iz: base.iz * t });
      made.set(key, sid);
    }
    out.elements.set(id, { ...el, sectionId: sid });
  }
  return out;
}

/** τb of C2.3(b) for one member. */
export function tauBOf(pr: number, pns: number): number {
  if (!(pns > 0) || !(pr > 0)) return 1;
  const r = pr / pns;
  return r <= 0.5 ? 1 : Math.max(0, 4 * r * (1 - r));
}

/** Largest axial compression of each frame member in a result, kN (positive). */
function compression(results: AnalysisResults3D): Map<number, number> {
  const out = new Map<number, number>();
  for (const f of results.elementForces ?? []) {
    const c = Math.max(-(f.nStart ?? 0), -(f.nEnd ?? 0), 0);
    out.set(f.elementId, c);
  }
  return out;
}

/** The largest horizontal displacement anywhere, for choosing the governing notional direction. */
function largestSway(results: AnalysisResults3D): number {
  let m = 0;
  for (const d of results.displacements ?? []) m = Math.max(m, Math.hypot(d.ux, d.uy));
  return m;
}

// ─── The analysis ────────────────────────────────────────────────

export async function runDirectAnalysis(
  model: ModelData,
  loadCases: LoadCase[],
  combinations: LoadCombination[],
  opts: { includeSelfWeight: boolean; leftHand?: boolean; settings?: DirectAnalysisSettings; run?: PDeltaRunner },
): Promise<DirectAnalysisResult | string> {
  const plateRefusal = plateAnalysisRefusal(model);
  if (plateRefusal) return plateRefusal;
  const resolved = resolveCombinationFactors(combinations);
  if (typeof resolved === 'string') return resolved;
  const settings = { ...(opts.settings ?? DEFAULT_DIRECT_SETTINGS) };
  const run = opts.run ?? mainThreadPDelta;
  const leftHand = opts.leftHand ?? false;
  const maxIter = settings.maxIter ?? 30, tol = settings.tol ?? 1e-5;
  // The notional cases: a combination that takes one has its C2.2b loads already. A composite case
  // is no load type, whatever it is typed: it is read through what it takes in.
  const notionalCases = new Set(loadCases.filter((c) => c.notional || (!isCompositeCase(c) && (c.type ?? '').toUpperCase() === 'N')).map((c) => c.id));
  /*
   * How much of each notional case a combination takes, through the composite cases too: a
   * composite that takes a notional case in, at any depth, carries its loads times the product of
   * the factors on the way (`case-effects.ts`). Read by the factor's own case only, a composite of
   * D and N had its notional load read as the combination's lateral load and, past 1.7, the
   * analysis added its own 0.002 on top. A case in a loop takes nothing in, as `withCaseEffects`
   * solves it.
   */
  const byId = new Map(loadCases.map(c => [c.id, c]));
  const { looped } = caseOrder(loadCases);
  const notionalIn = (id: number, k: number, out: LoadCombination['factors'], seen: ReadonlySet<number>) => {
    if (k === 0 || seen.has(id)) return;
    if (notionalCases.has(id)) { out.push({ caseId: id, factor: k }); return; }
    const c = byId.get(id);
    if (!c || looped.has(id)) return;
    for (const inc of includedCases(c, byId)) notionalIn(inc.caseId, k * inc.factor, out, new Set([...seen, id]));
  };

  const caseIds = combinationCaseIds(resolved);
  /*
   * The structure the linear solve solves: its members cut where a moment or an axial force sits
   * inside a span (`variable-members.ts`), so the base is built from the same expanded model as the
   * loads, and the results read back as one member each. Its refusals are the linear solve's.
   */
  let prepared: ReturnType<typeof prepareSolverInput3D>;
  let base: SolverInput3D | null;
  let caseLoads: Map<number, SolverLoad3D[]>;
  const notionalByCombo = new Map<LoadCombination, LoadCombination['factors']>();
  try {
    for (const combo of resolved) {
      const terms: LoadCombination['factors'] = [];
      for (const f of combo.factors) notionalIn(f.caseId, f.factor, terms, new Set());
      const factors = sumCombinationFactors(terms).filter(({ factor }) => factor !== 0);
      for (const { caseId } of factors) caseIds.add(caseId);
      notionalByCombo.set(combo, factors);
    }
    const orphan = modelInputRefusal(model) ?? orphanLoadRefusal(model);
    if (orphan) return orphan;
    model = withCaseEffects(model, loadCases, { includeSelfWeight: opts.includeSelfWeight, leftHand }, caseIds);
    const imposed = imposedRefusal(model);
    if (imposed) return imposed;
    prepared = prepareSolverInput3D(model, leftHand);
    base = prepared.build([]);
    if (!base) return 'empty';
    caseLoads = caseSolverLoads3D(prepared.model, loadCases.filter(c => caseIds.has(c.id)), opts.includeSelfWeight, leftHand, base);
  } catch (err) {
    const said = loadRefusal(err);
    if (said) return said;
    throw err;
  }
  const solvable = prepared.model;
  const expansion = variableExpansionFor(model);
  requireCableAnalysis(base.elements.values());
  // A case's imposed displacements go on the supports, times the case's factor in each combination
  // (`case-displacements.ts`), as P-Delta per combination puts them.
  const imposedCases = casesWithDisplacements(model.loads);
  const parentOf = new Map<number, number>();
  for (const m of expansion?.members.values() ?? []) for (const p of m.pieces) parentOf.set(p.id, m.parentId);

  // Pns = Fy·Ag for every STEEL member (MPa → kPa). A concrete material carries f'c in `fy`, and
  // τb on it would cut a column's stiffness, to zero past f'c·Ag; the family decides, as the
  // steel codes decide which members they check.
  const pns = new Map<number, number>();
  for (const [id, el] of base.elements) {
    const mat = model.materials.get(el.materialId);
    if (materialFamilyOf(mat as never, catalogueGradeFamily).family !== 'steel') continue;
    const a = base.sections.get(el.sectionId)?.a;
    if (mat?.fy && a) pns.set(id, mat.fy * 1000 * a);
  }

  const perCombo = new Map<number, AnalysisResults3D>();
  const info = new Map<number, DirectComboInfo>();
  interface Pass { stiffness: number; gravity: number; lateral: (b2: number) => number; extra: number; iterateTau: boolean }
  const solveAll = ({ stiffness, gravity: gravityRatio, lateral: lateralRatio, extra, iterateTau }: Pass) => Promise.all(resolved.map(async (combo) => {
    const loads = comboSolverLoads3D(combo, caseLoads);
    const factorOf = (c: number) => combo.factors.find((f) => f.caseId === c)?.factor ?? 0;
    const imposedHere = [...imposedCases].some((c) => factorOf(c) !== 0);
    if (loads.length === 0 && !imposedHere) return;
    const on = imposedHere ? prepared.build(imposedOf(solvable.loads, factorOf)) : base;
    if (!on) return;
    const notionalFactors = notionalByCombo.get(combo)!;
    const takesNotional = notionalFactors.length > 0;
    // The notional part, and the rest: the combination's loads less the notional cases' share,
    // which a composite case carries mixed in with its gravity.
    const part = (keep: boolean) => keep
      ? comboSolverLoads3D({ ...combo, factors: notionalFactors }, caseLoads)
      : [...loads, ...comboSolverLoads3D({ ...combo, factors: notionalFactors.map((f) => ({ ...f, factor: -f.factor })) }, caseLoads)];
    const { gravity, lateral } = nodeGravity(base, takesNotional ? part(false) : loads, leftHand);
    const hMag = Math.hypot(lateral.x, lateral.y);
    const totalGravity = [...gravity.values()].reduce((s, g) => s + Math.max(g, 0), 0);
    const hasLateral = hMag > 1e-6 * Math.max(totalGravity, 1);

    const solveWith = async (tau: Map<number, number>, ratio: number, ux: number, uy: number) => {
      const input = reducedStiffness(on, tau, stiffness);
      const nl = ratio > 0 ? notionalLoads(gravity, ratio, ux, uy) : [];
      const full = { ...input, loads: [...loads, ...nl] };
      return run(full, maxIter, tol);
    };

    /** One direction, with τb iterated to a fixed point when asked. */
    const solveDirection = async (ratio: (b2: number) => number, ux: number, uy: number) => {
      let tau = new Map<number, number>();
      let r = await solveWith(tau, ratio(0), ux, uy);
      // A lateral combination takes notional loads only past a drift ratio of 1.7.
      const firstB2 = amplification(r).b2;
      if (ratio(firstB2) !== ratio(0)) r = await solveWith(tau, ratio(firstB2), ux, uy);
      let tauConverged = !iterateTau;
      if (iterateTau) {
        for (let k = 0; k <= 5; k++) {
          if (!r.converged || !amplification(r).stable) break;
          const next = new Map<number, number>();
          for (const [id, c] of compression(r.results)) {
            const p = pns.get(id);
            if (p) { const t = tauBOf(c, p); if (t < 1) next.set(id, t); }
          }
          const moved = [...new Set([...next.keys(), ...tau.keys()])].some((id) => Math.abs((next.get(id) ?? 1) - (tau.get(id) ?? 1)) > 0.01);
          if (!moved) { tauConverged = true; break; }
          if (k === 5) break;
          tau = next;
          r = await solveWith(tau, ratio(amplification(r).b2), ux, uy);
        }
      }
      return { r, tau, converged: r.converged && tauConverged };
    };

    let chosen: Awaited<ReturnType<typeof solveDirection>> & { dir: NotionalDirection };
    if (takesNotional) {
      // The cases' loads are in `loads`; C2.3(c)'s addition, when asked, goes with the lateral
      // load, or along the cases' own resultant.
      const along = hasLateral ? lateral : nodeGravity(base, part(true), leftHand).lateral;
      const m = Math.hypot(along.x, along.y) || 1;
      chosen = { ...(await solveDirection(() => extra, along.x / m, along.y / m)), dir: 'cases' };
    } else if (hasLateral) {
      const ux = lateral.x / hMag, uy = lateral.y / hMag;
      const answer = await solveDirection((b2) => lateralRatio(b2) + extra, ux, uy);
      const { r } = answer;
      const applied = lateralRatio(amplification(r).b2) + extra > 0;
      chosen = { ...answer, dir: applied ? 'lateral' : 'none' };
    } else {
      const dirs: Array<[NotionalDirection, number, number]> = [['+X', 1, 0], ['-X', -1, 0], ['+Y', 0, 1], ['-Y', 0, -1]];
      const tried = await Promise.all(dirs.map(async ([dir, ux, uy]) => ({ dir, ...(await solveDirection(() => gravityRatio + extra, ux, uy)) })));
      // An unstable direction governs outright: it is the one the structure cannot carry.
      const unstable = tried.find((x) => !amplification(x.r).stable);
      chosen = unstable ?? tried.find((x) => !x.converged)
        ?? tried.reduce((a, b) => (largestSway(b.r.results) > largestSway(a.r.results) ? b : a));
    }
    const amp = amplification(chosen.r);
    // Both the P-Delta solve and the stiffness iteration must have converged.
    if (amp.stable && chosen.converged) perCombo.set(combo.id, collapseVariableResults(chosen.r.results, expansion));
    // τb of a member solved as pieces: its lowest piece's, under the member's id.
    const tauB = new Map<number, number>();
    for (const [id, t] of chosen.tau) {
      const own = parentOf.get(id) ?? id;
      tauB.set(own, Math.min(t, tauB.get(own) ?? 1));
    }
    info.set(combo.id, {
      comboId: combo.id, notional: chosen.dir, b2: amp.b2, stable: amp.stable,
      converged: chosen.converged, iterations: chosen.r.iterations, tauB,
    });
  }));

  if (settings.method !== 'nbr8800') {
    await solveAll({ stiffness: AISC_STIFFNESS, gravity: settings.notional, lateral: (b2) => (b2 > 1.7 ? settings.notional : 0), extra: settings.tauB === 'unity' ? 0.001 : 0, iterateTau: settings.tauB === 'iterate' });
    return { perCombo, info, settings };
  }
  const nbr: Pass = { stiffness: 1, gravity: NBR_NOTIONAL, lateral: () => 0, extra: 0, iterateTau: false };
  await solveAll(nbr);
  const ratio = Math.max(1, ...[...info.values()].map((i) => (i.stable && Number.isFinite(i.b2) ? i.b2 : Infinity)));
  const sway = { class: swayClassOf(ratio), ratio };
  if (sway.class !== 'small') {
    perCombo.clear();
    info.clear();
    await solveAll({ ...nbr, stiffness: NBR_STIFFNESS, lateral: () => (sway.class === 'large' ? NBR_NOTIONAL : 0) });
  }
  return { perCombo, info, settings, sway };
}
