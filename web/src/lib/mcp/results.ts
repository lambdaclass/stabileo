/**
 * What the MCP tools answer with: the model and its results read from the stores as plain JSON,
 * small enough for an assistant's context. Units SI: m, kN, kN·m, mm for displacements.
 */
import { modelStore } from '../store/model.svelte';
import { physicalPlates } from '../store/physical-plates';
import { uiStore } from '../store/ui.svelte';
import { resultsStore } from '../store/results.svelte';
import { certificateStore } from '../store/certificate.svelte';
import { computeDiagram3D, type Diagram3DKind } from '../engine/diagrams-3d';
import { collectDiagnostics } from '../pro/diagnostics-list';
import type { AnalysisResults3D } from '../engine/types-3d';
import { loadedCases, type Scope } from './scope';
import { t } from '../i18n';
import { displacementEvidence, memberForceEvidence, reactionSumEvidence, resultEvidence, type Evidence } from './evidence';
import { validityFields, validityOf } from './validity';

import { projectRulesSummary } from './project-rules';
import { seismicSummary } from './seismic-input';
import { platesSummary, plateWeightKg } from './plates';
import { sig } from './tool';
import { memberCurves, refinedPeak } from '../export/member-curves';

/**
 * The section properties the engine solves with. A catalogue section is solved with the
 * properties of its drawn shape, which differ from the table's rounded values in the fourth
 * figure; these are the model's, and what results are checked against.
 */
export function solvedSections(): Map<number, { a: number; iy: number; iz: number; j?: number }> {
  const out = new Map<number, { a: number; iy: number; iz: number; j?: number }>();
  const input = modelStore.elements.size ? modelStore.buildSolverInput3D(false, uiStore.axisConvention3D === 'leftHand', { expandMemberOffsets: false }) : null;
  for (const s of modelStore.sections.values()) {
    const solved = input?.sections.get(s.id) as { a: number; iy?: number; iz: number; j?: number } | undefined;
    out.set(s.id, solved ? { a: solved.a, iy: solved.iy ?? s.iy ?? 0, iz: solved.iz, ...(solved.j !== undefined ? { j: solved.j } : {}) } : { a: s.a, iy: s.iy ?? 0, iz: s.iz, ...(s.j !== undefined ? { j: s.j } : {}) });
  }
  return out;
}

/** The weight of the members (kg) from the sections' table area and the materials' unit weight, the area the app's self-weight is computed with, and of the plates. */
export function structureWeightKg(): number {
  let kg = plateWeightKg();
  for (const e of modelStore.elements.values()) {
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    const sec = modelStore.sections.get(e.sectionId), mat = modelStore.materials.get(e.materialId);
    if (!a || !b || !sec || !mat) continue;
    kg += Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) * sec.a * ((mat.rho ?? 0) / 9.80665) * 1000;
  }
  return kg;
}

export function modelSummary() {
  const elements = [...modelStore.elements.values()];
  const used = { materials: new Set([...elements.map((e) => e.materialId), ...physicalPlates().map((p) => p.surface.materialId)]), sections: new Set(elements.map((e) => e.sectionId)) };
  const byType = new Map<string, number>();
  for (const l of modelStore.loads) byType.set(l.type, (byType.get(l.type) ?? 0) + 1);
  const xs = [...modelStore.nodes.values()];
  const box = xs.length
    ? (['x', 'y', 'z'] as const).map((k) => { let lo = Infinity, hi = -Infinity; for (const n of xs) { const v = n[k] ?? 0; if (v < lo) lo = v; if (v > hi) hi = v; } return [sig(lo), sig(hi)]; })
    : null;
  const perSection = new Map<number, number>();
  for (const e of elements) perSection.set(e.sectionId, (perSection.get(e.sectionId) ?? 0) + 1);
  return {
    name: modelStore.model.name,
    nodes: modelStore.nodes.size,
    members: modelStore.elements.size,
    supports: modelStore.supports.size,
    extent_m: box ? { x: box[0], y: box[1], z: box[2] } : null,
    materials: [...modelStore.materials.values()].filter((m) => used.materials.has(m.id)).map((m) => ({ id: m.id, name: m.name, E_MPa: m.e, density_kN_m3: m.rho, fy_MPa: m.fy })),
    sections: [...modelStore.sections.values()].filter((s) => used.sections.has(s.id)).map((s) => ({ id: s.id, name: s.name, members: perSection.get(s.id) ?? 0 })),
    load_cases: modelStore.model.loadCases.map((c) => ({
      id: c.id, name: c.name, type: c.type,
      loads: modelStore.loads.filter((l) => ((l.data as { caseId?: number }).caseId ?? 1) === c.id).length,
    })),
    combinations: modelStore.combinations.map((c) => ({ id: c.id, name: c.name, factors: c.factors.map((f) => ({ case: f.caseId, factor: f.factor })) })),
    ...platesSummary(),
    ...projectRulesSummary(),
    ...seismicSummary(),
    loads_by_type: Object.fromEntries(byType),
    weight_kg: Math.round(structureWeightKg()),
  };
}

type AnyScope = Scope | { kind: 'single' };

function maxBy<T>(items: readonly T[], value: (t: T) => number): { item: T; value: number } | null {
  let best: { item: T; value: number } | null = null;
  for (const item of items) {
    const v = value(item);
    if (Number.isFinite(v) && (!best || Math.abs(v) > Math.abs(best.value))) best = { item, value: v };
  }
  return best;
}

export const KINDS: Array<[Diagram3DKind, string]> = [['axial', 'N_kN'], ['shearY', 'Vy_kN'], ['shearZ', 'Vz_kN'], ['torsion', 'T_kNm'], ['momentY', 'My_kNm'], ['momentZ', 'Mz_kNm']];

/** A member's extreme internal forces along its length, not only at its ends. */
export function memberExtremes(ef: AnalysisResults3D['elementForces'][number]) {
  const out: Record<string, { max: number; min: number }> = {};
  for (const [kind, key] of KINDS) {
    const d = computeDiagram3D(ef, kind);
    out[key] = { max: sig(d.maxValue), min: sig(d.minValue) };
  }
  return out;
}

/**
 * The engine's certificate of one result as a whole: its displacement bound. It covers
 * displacements only; every reported reaction, force or sum carries the evidence of its own kind.
 */
export interface Verification {
  status: 'certified' | 'not_certified' | 'pending' | 'not_computed';
  displacement_bound_m?: number;
  covers?: string;
  reason?: string;
}

export function verificationOf(scope: AnyScope): Verification {
  if (scope.kind === 'single') {
    const c = certificateStore.forScope(true, { kind: 'single' });
    if (c.status === 'done' && c.certificate.status === 'certified') return { status: 'certified', displacement_bound_m: c.certificate.absBound, covers: 'the displacements of every node; reactions and forces carry their own evidence' };
    if (c.status === 'done') return { status: 'not_certified', reason: c.certificate.status === 'uncertified' ? c.certificate.reason : '' };
    return { status: c.status === 'pending' ? 'pending' : 'not_computed' };
  }
  const e = resultEvidence(scope);
  return e.status === 'certified'
    ? { status: 'certified', displacement_bound_m: e.displacement_bound_m, covers: 'the displacements of every node; reactions and forces carry their own evidence' }
    : { status: e.status, ...(e.reason ? { reason: e.reason } : {}) };
}

/** Stations per member for the numbers an answer gives: dense enough that the peak, refined below, is within 1e-5 even next to a point load. */
const ANSWER_SEGMENTS = 160;

interface Sampled { member: number; x: number[]; d: Array<[number, number, number]> }

function sampled(r: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, ids?: Set<number>): Sampled[] {
  return memberCurves(r, false, false, ANSWER_SEGMENTS, ids).map((c) => {
    const first = c.p0[0]!;
    return {
      member: c.id,
      x: c.p0.map((p) => Math.hypot(p.x - first.x, p.y - first.y, (p.z ?? 0) - (first.z ?? 0))),
      d: c.p0.map((p, k) => { const q = c.p1[k]!; return [q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)] as [number, number, number]; }),
    };
  });
}

/**
 * The largest movement between nodes, read on each member's deflected curve (the one the app
 * draws, sampled densely and its peak refined): a simply supported beam of one member moves most
 * at mid-span, where it has no node.
 */
export function largestInSpan(r: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, nodalPeak: number, nodalVertical = 0) {
  let best: { member: number; at: number; total: number; d: [number, number, number] } | null = null;
  let bestV: { member: number; at: number; uz: number } | null = null;
  const coarse = memberCurves(r, false, false);
  const peakOf = (c: (typeof coarse)[number], f: (p: { x: number; y: number; z?: number }, q: { x: number; y: number; z?: number }) => number) => Math.max(0, ...c.p0.map((p, k) => f(p, c.p1[k]!)));
  const moved = (p: { x: number; y: number; z?: number }, q: { x: number; y: number; z?: number }) => Math.hypot(q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0));
  const verticalMove = (p: { z?: number }, q: { z?: number }) => Math.abs((q.z ?? 0) - (p.z ?? 0));
  const totals = coarse.map((c) => peakOf(c, moved)), verticals = coarse.map((c) => peakOf(c, verticalMove));
  const topT = Math.max(0, ...totals), topV = Math.max(0, ...verticals);
  const candidates = new Set(coarse.filter((_, k) => totals[k]! >= 0.9 * topT || verticals[k]! >= 0.9 * topV).map((c) => c.id));
  for (const c of sampled(r, candidates)) {
    if (c.x.length < 3) continue;
    const total = refinedPeak(c.x, c.d.map((d) => Math.hypot(...d)));
    if (total.index > 0 && total.index < c.x.length - 1 && (!best || total.value > best.total)) best = { member: c.member, at: total.at, total: total.value, d: c.d[total.index]! };
    for (const sign of [1, -1]) {
      const v = refinedPeak(c.x, c.d.map((d) => sign * d[2]));
      if (v.index > 0 && v.index < c.x.length - 1 && (!bestV || v.value > Math.abs(bestV.uz))) bestV = { member: c.member, at: v.at, uz: sign * v.value };
    }
  }
  const b = best as { member: number; at: number; total: number; d: [number, number, number] } | null;
  const v = bestV as { member: number; at: number; uz: number } | null;
  const above = !!v && Math.abs(v.uz) > Math.abs(nodalVertical) * (1 + 1e-9) && Math.abs(v.uz) > 1e-12;
  const vertical = above ? { member: v!.member, at_m: sig(v!.at), uz_mm: sig(v!.uz * 1000) } : null;
  if (!b || b.total <= nodalPeak * (1 + 1e-9)) return vertical ? { vertical } : null;
  const k = b.total / Math.max(1e-300, Math.hypot(...b.d));
  return { vertical, total: {
    member: b.member, at_m: sig(b.at), total_mm: sig(b.total * 1000), ux_mm: sig(b.d[0] * k * 1000), uy_mm: sig(b.d[1] * k * 1000), uz_mm: sig(b.d[2] * k * 1000),
    how: 'on the member\'s deflected curve between its nodes, as the app draws it, from the nodal displacements and the member\'s span loads; the certificate bounds the nodal displacements',
  } };
}

/** Along each member asked for: its largest movement, its largest deflection from the chord between its displaced ends, and its length over that deflection. */
export function memberDeflections(r: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, ids: Set<number>) {
  const out = new Map<number, { largest_mm: number; at_m: number; from_chord_mm: number; from_chord_at_m: number; length_over_deflection: number | null }>();
  for (const c of sampled(r, ids)) {
    const n = c.x.length - 1;
    if (n < 1) continue;
    const L = c.x[n]! || 1;
    const dI = c.d[0]!, dJ = c.d[n]!;
    const big = refinedPeak(c.x, c.d.map((d) => Math.hypot(...d)));
    const rel = refinedPeak(c.x, c.d.map((d, k) => { const t = c.x[k]! / L; return Math.hypot(d[0] - dI[0] - t * (dJ[0] - dI[0]), d[1] - dI[1] - t * (dJ[1] - dI[1]), d[2] - dI[2] - t * (dJ[2] - dI[2])); }));
    out.set(c.member, {
      largest_mm: sig(big.value * 1000), at_m: sig(big.at), from_chord_mm: sig(rel.value * 1000), from_chord_at_m: sig(rel.at),
      length_over_deflection: rel.value > 1e-12 ? Math.round(L / rel.value) : null,
    });
  }
  return out;
}

const ev = (e: Evidence) => (e.status === 'certified' ? { status: e.status, certificate: e.certificate, bound: e.bound, unit: e.unit } : { status: e.status, ...(e.reason ? { reason: e.reason } : {}) });

interface Peaks { governing: Array<{ key: string; member: number; value: number }>; inSpan: ReturnType<typeof largestInSpan> }
const peaksOf = new WeakMap<object, Peaks>();

/** What reading a result takes a walk along every member for. A result object is never changed after it is published. */
function peaks(r: AnalysisResults3D, nodalPeak: number, nodalVertical: number): Peaks {
  const kept = peaksOf.get(r);
  if (kept) return kept;
  const governing: Peaks['governing'] = [];
  for (const [kind, key] of KINDS) {
    let best: { member: number; value: number } | null = null;
    for (const ef of r.elementForces) {
      const d = computeDiagram3D(ef, kind);
      for (const v of [d.maxValue, d.minValue]) if (!best || Math.abs(v) > Math.abs(best.value)) best = { member: ef.elementId, value: v };
    }
    if (best && best.value !== 0) governing.push({ key, ...best });
  }
  const out = { governing, inSpan: largestInSpan(r, nodalPeak, nodalVertical) };
  peaksOf.set(r, out);
  return out;
}

function summaryOf(r: AnalysisResults3D, scope: Scope) {
  const disp = maxBy(r.displacements, (d) => Math.hypot(d.ux, d.uy, d.uz));
  const uz = maxBy(r.displacements, (d) => d.uz);
  const reactions = r.reactions.reduce((s, x) => ({ fx: s.fx + x.fx, fy: s.fy + x.fy, fz: s.fz + x.fz }), { fx: 0, fy: 0, fz: 0 });
  const supported = r.reactions.map((x) => x.nodeId);
  const governing: Record<string, { member: number; value: number; evidence: ReturnType<typeof ev> }> = {};
  const { governing: largest, inSpan } = peaks(r, disp ? disp.value : 0, uz ? uz.value : 0);
  for (const g of largest) governing[g.key] = { member: g.member, value: sig(g.value), evidence: ev(memberForceEvidence(scope, g.member, g.key.split('_')[0]!, 'absmax')) };
  const nl = r.nonlinear;
  const dispEvidence = ev(displacementEvidence(scope, false));
  return {
    ...validityFields(validityOf(r)),
    largest_displacement: disp ? { node: disp.item.nodeId, total_mm: sig(disp.value * 1000), ux_mm: sig(disp.item.ux * 1000), uy_mm: sig(disp.item.uy * 1000), uz_mm: sig(disp.item.uz * 1000), evidence: dispEvidence } : null,
    largest_vertical_mm: uz ? { node: uz.item.nodeId, uz_mm: sig(uz.value * 1000) } : null,
    ...(inSpan?.total ? { largest_displacement_between_nodes: inSpan.total } : {}),
    ...(inSpan?.vertical ? { largest_vertical_between_nodes: inSpan.vertical } : {}),
    reactions_sum_kN: { fx: sig(reactions.fx), fy: sig(reactions.fy), fz: sig(reactions.fz) },
    reactions_sum_evidence: { fx: ev(reactionSumEvidence(scope, supported, 'fx')), fy: ev(reactionSumEvidence(scope, supported, 'fy')), fz: ev(reactionSumEvidence(scope, supported, 'fz')) },
    governing_forces: governing,
    ...(nl ? { nonlinear: { converged: nl.converged, iterations: nl.iterations, ...(nl.slack?.length ? { slack_members: nl.slack.slice(0, 40) } : {}), ...(nl.lifted?.length ? { lifted_supports: nl.lifted.slice(0, 40) } : {}) } } : {}),
    verification: verificationOf(scope),
  };
}

/** What a finished solve found wrong or worth knowing, as the app's Diagnostics lists it: errors and warnings first. */
export function findings(limit = 15) {
  const loaded = new Set(loadedCases(uiStore.includeSelfWeight));
  const all = collectDiagnostics(true).filter((d) => d.code !== 'MODEL_EMPTY_CASE' || !loaded.has(Number(d.details?.caseId)));
  const rank = { error: 0, warning: 1, info: 2 } as Record<string, number>;
  const sorted = [...all].sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3));
  return {
    errors: all.filter((d) => d.severity === 'error').length,
    warnings: all.filter((d) => d.severity === 'warning').length,
    shown: sorted.slice(0, limit).map((d) => ({
      severity: d.severity, code: d.code, message: d.code === 'MODEL_EMPTY_CASE' ? `Load case "${String(d.details?.caseName)}" is empty (no loads)` : t(d.message),
      ...(d.elementIds?.length ? { members: d.elementIds.slice(0, 20) } : {}), ...(d.nodeIds?.length ? { nodes: d.nodeIds.slice(0, 20) } : {}),
    })),
    total: all.length,
  };
}

/** Every case and combination solved, each summarised with its certificate. */
export function resultsSummary() {
  const name = (id: number) => modelStore.model.loadCases.find((c) => c.id === id)?.name ?? `case ${id}`;
  const combo = (id: number) => modelStore.combinations.find((c) => c.id === id)?.name ?? `combination ${id}`;
  return {
    cases: [...resultsStore.perCase3D].map(([id, r]) => ({ id, name: name(id), ...summaryOf(r as AnalysisResults3D, { kind: 'case', id }) })),
    combinations: [...resultsStore.perCombo3D].map(([id, r]) => ({ id, name: combo(id), ...summaryOf(r as AnalysisResults3D, { kind: 'combo', id }) })),
  };
}

export function resultsFor(scope: Scope): AnalysisResults3D | null {
  return ((scope.kind === 'case' ? resultsStore.perCase3D : resultsStore.perCombo3D).get(scope.id) as AnalysisResults3D | undefined) ?? null;
}

/** Waits until the certificates of the published results are computed, or the time is up. */
export async function settledCertificates(timeoutMs = 60_000): Promise<void> {
  const until = Date.now() + timeoutMs;
  await new Promise((r) => setTimeout(r, 0));
  certificateStore.startPending();
  for (let wait = 2; certificateStore.computing && Date.now() < until; wait = Math.min(50, wait * 2)) await new Promise((r) => setTimeout(r, wait));
}

type Summary = ReturnType<typeof summaryOf> & { id: number; name: string };
type Status = { status: string };

/** One line per result for models with many: the same numbers, and of their evidence only what is not certified. */
function compactOf(x: Summary) {
  const parts: Record<string, Status | undefined> = {
    largest_displacement: x.largest_displacement?.evidence,
    ...Object.fromEntries(Object.entries(x.reactions_sum_evidence).map(([k, e]) => [`reactions_sum ${k}`, e])),
    ...Object.fromEntries(Object.entries(x.governing_forces).map(([k, g]) => [k.split('_')[0]!, g.evidence])),
  };
  const open = Object.entries(parts).filter(([, e]) => e && e.status !== 'certified').map(([k, e]) => `${k}: ${e!.status}`);
  const { largest_displacement: d, reactions_sum_evidence: _r, governing_forces: g, verification: v, largest_displacement_between_nodes: t, ...rest } = x;
  return {
    ...rest,
    largest_displacement: d ? { node: d.node, total_mm: d.total_mm } : null,
    ...(t ? { largest_displacement_between_nodes: { member: t.member, at_m: t.at_m, total_mm: t.total_mm } } : {}),
    governing_forces: Object.fromEntries(Object.entries(g).map(([k, f]) => [k, { member: f.member, value: f.value }])),
    verification: v.status,
    evidence: open.length ? { not_certified: open } : 'every number of this line is certified',
  };
}

/** Over every valid result: each force's largest value and the largest movements, with the result and member that give them. */
function governingOf(list: Summary[]) {
  const forces: Record<string, { value: number; member: number; result: string }> = {};
  let moved: { total_mm: number; result: string } | null = null;
  let down: { uz_mm: number; result: string } | null = null;
  for (const x of list.filter((y) => y.valid)) {
    for (const [k, f] of Object.entries(x.governing_forces)) if (!forces[k] || Math.abs(f.value) > Math.abs(forces[k]!.value)) forces[k] = { value: f.value, member: f.member, result: x.name };
    const total = x.largest_displacement_between_nodes?.total_mm ?? x.largest_displacement?.total_mm;
    if (total !== undefined && (!moved || total > moved.total_mm)) moved = { total_mm: total, result: x.name };
    const uz = x.largest_vertical_between_nodes?.uz_mm ?? x.largest_vertical_mm?.uz_mm;
    if (uz !== undefined && (!down || Math.abs(uz) > Math.abs(down.uz_mm))) down = { uz_mm: uz, result: x.name };
  }
  return { forces, largest_movement: moved, largest_vertical: down };
}

export const FULL_UP_TO = 6;

/** The summary as an answer carries it: whole for a few results, one line each beyond that unless asked whole. */
export function summaryAnswer(s: { cases: Summary[]; combinations: Summary[] }, detail?: string) {
  const all = [...s.cases, ...s.combinations];
  const governing = all.length > 1 ? { governing_over_all: governingOf(s.combinations.length ? s.combinations : s.cases) } : {};
  if (detail === 'full' || (detail !== 'compact' && all.length <= FULL_UP_TO)) return { ...governing, ...s };
  return { ...governing, cases: s.cases.map(compactOf), combinations: s.combinations.map(compactOf), detail: 'compact: detail "full" adds each number\'s bound' };
}
