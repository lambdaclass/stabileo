/**
 * The service deflection of each member: relative to its chord, under service loads.
 *
 * Two things were wrong with the number the deflection check read, and both are settled here:
 *
 *   · WHAT is measured. It is the member's bending — the distance from the displaced curve to
 *     the chord of its displaced ends (`engine/member-deflection.ts`) — not a node's absolute
 *     displacement, and not an estimate from the moment.
 *   · UNDER WHICH LOADS. The project's service envelopes when it states any
 *     (`engine/result-scopes.ts`): the largest over their combinations. Without one, every load
 *     case at factor 1 — the unfactored solve — which is what "service" meant before, stated.
 *     Without that either, the active combinations, which are factored: the deflection is then
 *     conservative and the basis says so.
 *
 * Member offsets: the curve is the flexible part's, between the ends the offsets give it.
 */
import { caseNameShown, caseNames, combinationNameShown, combinationNames } from '../axes/case-names';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { activeCombinationIds, activePerCombo3D } from './active-results';
import { sumCases, type CaseSumRefusal } from './case-sum';
import { gravityTerms, loadCarryingCaseIds, uncoveredLoadedCases } from './gravity-sum';
import { casesToSolve } from '../engine/combination-methods';
import { memberLocalCurve, chordDeflection, tangentDeflection, eiOf, type ChordDeflection, type LocalCurve } from '../engine/member-deflection';
import { solveStiffnessFactors } from '../engine/member-behaviour';
import { hasMemberOffset, movedMemberEnds } from '../engine/member-offsets';
import { deflectionSpans, type Span, type SpanModel } from '../engine/deflection-spans';
import { constraintNodes } from '../engine/steel/unbraced-length';
import { shouldEmbedFlat2DModelIn3D } from '../engine/solver-service';
import { envelopeMembers } from '../engine/result-scopes';
import { projectNodeToScene } from '../geometry/coordinate-system';
import type { AnalysisResults3D, Displacement3D, ElementForces3D } from '../engine/types-3d';

export type DeflectionBasis = 'service' | 'gravity' | 'unfactored' | 'factored' | 'shown' | 'refused';

export interface ServiceSets { basis: DeflectionBasis; names: string[]; sets: Array<{ id: number; name: string; results: AnalysisResults3D }>; refusal?: CaseSumRefusal }

const refused = (refusal: CaseSumRefusal): ServiceSets => ({ basis: 'refused', names: refusal.cases, sets: [], refusal });

/** The id of the gravity sum among the sets; cases take their negated ids, combinations theirs. */
export const GRAVITY_SUM_ID = -1e9;

/** The result sets the deflection check reads, and on what basis. */
export function serviceSets(): ServiceSets {
  const envs = (modelStore.resultScopes?.envelopes ?? []).filter((e) => e.purpose === 'service');
  const comboName = combinationNames();
  const caseName = caseNames();
  const carrying = loadCarryingCaseIds();
  const unsolvedCombos = (ids: readonly number[], have: ReadonlyMap<number, unknown>) => modelStore.combinations
    .filter((c) => ids.includes(c.id) && !have.has(c.id) && c.factors.some((f) => f.factor !== 0 && carrying.has(f.caseId))).map(combinationNameShown);
  if (envs.length > 0) {
    const comboIds = [...new Set(envs.flatMap((e) => e.comboIds))], caseIds = [...new Set(envs.flatMap((e) => e.caseIds ?? []))];
    const unsolved = [
      ...unsolvedCombos(comboIds, resultsStore.perCombo3D),
      ...caseIds.filter((id) => carrying.has(id) && !resultsStore.perCase3D.has(id)).map((id) => caseName.get(id) ?? String(id)),
    ];
    if (unsolved.length) return refused({ kind: 'unsolved', cases: unsolved });
    const members = envelopeMembers({ comboIds, caseIds }, resultsStore.perCombo3D, resultsStore.perCase3D);
    // A load case in a service envelope is read unfactored. Its id is negated to keep it apart
    // from the combinations', since the two id spaces overlap.
    const sets = members.map((m) => m.kind === 'combo'
      ? { id: m.id, name: comboName.get(m.id) ?? String(m.id), results: m.results }
      : { id: -m.id, name: caseName.get(m.id) ?? String(m.id), results: m.results });
    if (sets.length > 0) return { basis: 'service', names: envs.map((e) => e.name), sets };
  }
  /*
   * Solved by load case with no service envelope: the gravity cases added up unfactored, and each
   * case on its own. This read `singleResults3D`, which after a solve by cases is the FIRST case,
   * so a beam was checked under its dead load alone (9,6 mm against 38,5 mm under D + L).
   */
  const perCase = resultsStore.perCase3D;
  if (perCase.size > 0) {
    const unsolved = casesToSolve(modelStore.loadCases, modelStore.combinations).filter((c) => carrying.has(c.id) && !perCase.has(c.id)).map(caseNameShown);
    if (unsolved.length) return refused({ kind: 'unsolved', cases: unsolved });
    const gravity = gravityTerms(['D', 'L', 'LR', 'S', 'R']);
    if (gravity.refusal) return refused(gravity.refusal);
    const sets: ServiceSets['sets'] = [];
    if (gravity.terms.length > 1 || gravity.terms.some((c) => !perCase.has(c.caseId))) {
      const sum = sumCases(gravity.terms, perCase);
      if (sum.refusal) return refused(sum.refusal);
      sets.push({ id: GRAVITY_SUM_ID, name: gravity.names.join(' + '), results: sum.result });
    }
    for (const [id, results] of perCase) sets.push({ id: -id, name: caseName.get(id) ?? String(id), results });
    return { basis: 'gravity', names: [], sets };
  }
  const covering = (basis: DeflectionBasis, sets: ServiceSets['sets'], read: Iterable<number> | 'all'): ServiceSets => {
    const missing = uncoveredLoadedCases(read);
    return missing.length ? refused({ kind: 'unsolved', cases: missing }) : { basis, names: [], sets };
  };
  if (resultsStore.singleResults3D) return covering('unfactored', [{ id: 0, name: '', results: resultsStore.singleResults3D }], 'all');
  const active = activePerCombo3D();
  if (active.size > 0) {
    const unsolved = unsolvedCombos(activeCombinationIds(), active);
    if (unsolved.length) return refused({ kind: 'unsolved', cases: unsolved });
    return covering('factored', [...active].map(([id, results]) => ({ id, name: comboName.get(id) ?? String(id), results })), combinationCases(active.keys()));
  }
  const shown = resultsStore.results3D;
  return shown ? covering('shown', [{ id: 0, name: '', results: shown }], shownCases()) : { basis: 'shown', names: [], sets: [] };
}

function combinationCases(ids: Iterable<number>): number[] {
  const wanted = new Set(ids);
  return modelStore.combinations.filter((c) => wanted.has(c.id)).flatMap((c) => c.factors.filter((f) => f.factor !== 0).map((f) => f.caseId));
}

function shownCases(): number[] | 'all' {
  if (resultsStore.activeView === 'combo' && resultsStore.activeComboId !== null) return combinationCases([resultsStore.activeComboId]);
  if (resultsStore.activeView === 'single' && resultsStore.activeCaseId !== null) return [resultsStore.activeCaseId];
  return 'all';
}

export type MemberDeflection = ChordDeflection & {
  /** The set of the largest resultant (`max`, `x`). */
  setName: string;
  /** The sets of the largest local y and local z deflections, which `maxV` and `maxW` are. */
  setNameV?: string;
  setNameW?: string;
  /** Measured as a cantilever, from the tangent at its root. */
  cantilever?: boolean;
  /** The span measured: its elements in order, one for a member drawn as one element. */
  span: number[];
};

/** Samples per span; each element gets its share by length, and never fewer than 8. */
const SPAN_SAMPLES = 40;

/**
 * Each member's largest deflection relative to the chord of its span, over the result sets, and
 * the set that produced it.
 *
 * The span is the physical member (`engine/deflection-spans.ts`): the elements of a beam that was
 * cut — by the mesher under a slab, by a split, by a point load — are measured as one curve from
 * the chord of the span's ends, and every element of the span maps to that one result.
 */
export function serviceDeflections(elementIds: Iterable<number>, sets: ServiceSets['sets']): Map<number, MemberDeflection> {
  const out = new Map<number, MemberDeflection>();
  // The solver's own frame: a flat model is solved embedded in XZ, and its displacements are too.
  const embed = shouldEmbedFlat2DModelIn3D(modelStore.model);
  // The solver works in its own right-handed frame whatever triad is displayed; the curve is read
  // in that frame too.
  const leftHand = false;
  const spans = deflectionSpans(spanModel(embed));
  const indexed = sets.map((s) => ({
    name: s.name,
    disp: new Map(s.results.displacements.map((d) => [d.nodeId, d])),
    forces: new Map(s.results.elementForces.map((f) => [f.elementId, f])),
  }));
  const done = new Set<Span>();
  for (const elementId of elementIds) {
    const span = spans.get(elementId);
    if (!span || done.has(span)) continue;
    done.add(span);
    const parts = span.elements.map((id) => memberGeometry(id, embed)).filter((g): g is NonNullable<typeof g> => !!g);
    if (parts.length !== span.elements.length) continue;
    let best: MemberDeflection | null = null;
    /*
     * Each direction keeps its own governing set. A rule along local z reads maxW, and the set
     * with the largest resultant need not be the one with the largest w: a wind set sways a beam
     * sideways more than gravity bends it, and its small w passed a check the gravity set fails.
     */
    let bestV: { v: number; set: string } | null = null;
    let bestW: { w: number; set: string } | null = null;
    for (const s of indexed) {
      const curve = spanCurve(span, parts, s, leftHand);
      if (!curve) continue;
      let d = chordDeflection(curve);
      if (span.free) {
        const root = s.disp.get(span.free === 'start' ? span.end : span.start);
        if (root) {
          // The root's rotation in the curve's axes: dv/dx = θ·ez, dw/dx = −θ·ey, with x along
          // the curve's ex. The curve is sampled from the span's start, so when its first element
          // runs against the span its ex does too and the slopes change sign.
          const th = [root.rx, root.ry, root.rz];
          const dot = (a: readonly number[]) => a[0]! * th[0]! + a[1]! * th[1]! + a[2]! * th[2]!;
          const sg = span.reversed[0] ? -1 : 1;
          d = tangentDeflection(curve, span.free === 'start' ? 'end' : 'start', sg * dot(curve.ez), -sg * dot(curve.ey));
        }
      }
      if (!best || d.max > best.max) best = { ...d, setName: s.name, span: span.elements, ...(span.free ? { cantilever: true } : {}) };
      if (!bestV || d.maxV > bestV.v) bestV = { v: d.maxV, set: s.name };
      if (!bestW || d.maxW > bestW.w) bestW = { w: d.maxW, set: s.name };
    }
    if (best) {
      const merged: MemberDeflection = { ...best, maxV: bestV!.v, maxW: bestW!.w, setNameV: bestV!.set, setNameW: bestW!.set };
      for (const id of span.elements) out.set(id, merged);
    }
  }
  return out;
}

export function memberSpans(ids: Iterable<number>): number[][] {
  const spans = deflectionSpans(spanModel(shouldEmbedFlat2DModelIn3D(modelStore.model)));
  const out: number[][] = [], seen = new Set<number>();
  for (const id of ids) {
    if (seen.has(id)) continue;
    const span = spans.get(id)?.elements ?? [id];
    for (const e of span) seen.add(e);
    out.push([...span]);
  }
  return out;
}

function spanModel(embed: boolean): SpanModel {
  const nodes = new Map<number, { x: number; y: number; z: number }>();
  for (const [id, n] of modelStore.nodes) nodes.set(id, projectNodeToScene(n, embed));
  return {
    nodes,
    elements: modelStore.elements,
    supports: modelStore.supports,
    connectors: modelStore.model.connectors,
    constraintNodes: constraintNodes(modelStore.model.constraints),
  };
}

function memberGeometry(id: number, embed: boolean) {
  const elem = modelStore.elements.get(id);
  if (!elem) return null;
  const nI = modelStore.nodes.get(elem.nodeI), nJ = modelStore.nodes.get(elem.nodeJ);
  if (!nI || !nJ) return null;
  const localY = elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined
    ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
  return {
    elem, embed, rotation: modelStore.sections.get(elem.sectionId)?.rotation,
    pI: projectNodeToScene(nI, embed), pJ: projectNodeToScene(nJ, embed),
    ei: eiOf(modelStore.materials.get(elem.materialId), modelStore.sections.get(elem.sectionId), modelStore.analysis, solveStiffnessFactors(modelStore.model, elem.id)),
    localY,
    roll: (elem.rollAngle ?? 0) + (modelStore.sections.get(elem.sectionId)?.rotation ?? 0),
  };
}

/** The member's curve between its own ends, its rigid offsets taken off. */
function curveOf(g: NonNullable<ReturnType<typeof memberGeometry>>, dI: Displacement3D, dJ: Displacement3D, ef: ElementForces3D, leftHand: boolean, segments: number | readonly number[]): LocalCurve | null {
  const e = g.embed ? { pI: g.pI, pJ: g.pJ, dI, dJ } : movedMemberEnds(g.elem, g.pI, g.pJ, dI, dJ, g.rotation);
  return memberLocalCurve(e.pI, e.pJ, e.dI, e.dJ, ef, g.ei, g.localY, g.roll, leftHand, segments);
}

/**
 * The span's displaced curve in the local axes of its first element: each element's own curve,
 * turned to global, laid end to end in the span's direction, and read back in those axes.
 */
function spanCurve(
  span: Span,
  parts: NonNullable<ReturnType<typeof memberGeometry>>[],
  set: { disp: Map<number, Displacement3D>; forces: Map<number, ElementForces3D> },
  leftHand: boolean,
): LocalCurve | null {
  let axes: LocalCurve | null = null;
  const xi: number[] = [], u: number[] = [], v: number[] = [], w: number[] = [];
  let s0 = 0;
  for (let k = 0; k < parts.length; k++) {
    const g = parts[k]!;
    const dI = set.disp.get(g.elem.nodeI), dJ = set.disp.get(g.elem.nodeJ), ef = set.forces.get(g.elem.id);
    if (!dI || !dJ || !ef) return null;
    const segments = parts.length === 1 ? SPAN_SAMPLES : Math.max(8, Math.round(SPAN_SAMPLES * (Math.hypot(g.pJ.x - g.pI.x, g.pJ.y - g.pI.y, g.pJ.z - g.pI.z) / span.length)));
    const c = curveOf(g, dI, dJ, ef, leftHand, segments);
    if (!c) return null;
    if (!axes) axes = c;
    const rev = span.reversed[k]!;
    for (let i = 0; i <= segments; i++) {
      const j = rev ? segments - i : i;
      if (k > 0 && i === 0) continue; // the shared node, already sampled by the previous element
      const gx = c.ex[0]! * c.u[j]! + c.ey[0]! * c.v[j]! + c.ez[0]! * c.w[j]!;
      const gy = c.ex[1]! * c.u[j]! + c.ey[1]! * c.v[j]! + c.ez[1]! * c.w[j]!;
      const gz = c.ex[2]! * c.u[j]! + c.ey[2]! * c.v[j]! + c.ez[2]! * c.w[j]!;
      xi.push((s0 + (rev ? 1 - c.xi[j]! : c.xi[j]!) * c.L) / span.length);
      u.push(gx * axes.ex[0]! + gy * axes.ex[1]! + gz * axes.ex[2]!);
      v.push(gx * axes.ey[0]! + gy * axes.ey[1]! + gz * axes.ey[2]!);
      w.push(gx * axes.ez[0]! + gy * axes.ez[1]! + gz * axes.ez[2]!);
    }
    s0 += c.L;
  }
  if (!axes) return null;
  const offset = parts.some((g) => !g.embed && hasMemberOffset(g.elem));
  if (offset) for (let i = 0; i < xi.length; i++) xi[i] = (xi[i]! * span.length) / s0;
  // The first element's axes may run against the span; x is measured from the span's start.
  return { L: offset ? s0 : span.length, ex: axes.ex, ey: axes.ey, ez: axes.ez, xi, u, v, w };
}

/** A member's deflection relative to the chord of its displaced ends, at one station. */
export interface StationDeflection { x: number; v: number; w: number; total: number }

/**
 * Each station's deflection of one element relative to its own chord, in its local axes, from the
 * same curve the deflection check reads (`memberLocalCurve`). The element alone, not its span:
 * this is the table a result sheet lists per element, where the check measures physical members.
 */
export function elementStationDeflections(
  elementId: number, disp: ReadonlyMap<number, Displacement3D>, ef: ElementForces3D, ts: readonly number[],
): StationDeflection[] {
  const embed = shouldEmbedFlat2DModelIn3D(modelStore.model);
  const g = memberGeometry(elementId, embed);
  const dI = g && disp.get(g.elem.nodeI), dJ = g && disp.get(g.elem.nodeJ);
  if (!g || !dI || !dJ) return [];
  const c = curveOf(g, dI, dJ, ef, false, ts);
  if (!c) return [];
  const n = c.xi.length;
  return c.xi.map((xi, k) => {
    const v = c.v[k]! - (c.v[0]! + xi * (c.v[n - 1]! - c.v[0]!));
    const w = c.w[k]! - (c.w[0]! + xi * (c.w[n - 1]! - c.w[0]!));
    return { x: xi * c.L, v, w, total: Math.hypot(v, w) };
  });
}
