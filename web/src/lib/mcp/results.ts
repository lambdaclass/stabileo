/**
 * What the MCP tools answer with: the model and its results read from the stores as plain JSON,
 * small enough for an assistant's context. Units SI: m, kN, kN·m, mm for displacements.
 */
import { modelStore } from '../store/model.svelte';
import { uiStore } from '../store/ui.svelte';
import { resultsStore } from '../store/results.svelte';
import { certificateStore } from '../store/certificate.svelte';
import { computeDiagram3D, type Diagram3DKind } from '../engine/diagrams-3d';
import { collectDiagnostics } from '../pro/diagnostics-list';
import type { AnalysisResults3D } from '../engine/types-3d';
import type { Scope } from './scope';
import { displacementEvidence, memberForceEvidence, reactionSumEvidence, resultEvidence, type Evidence } from './evidence';
import { validityFields, validityOf } from './validity';

import { sig } from './tool';
import { memberCurves } from '../export/member-curves';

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

/** The weight of the members (kg) from the sections' table area and the materials' unit weight: the area the app's self-weight is computed with. */
export function memberWeightKg(): number {
  let kg = 0;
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
  const used = { materials: new Set(elements.map((e) => e.materialId)), sections: new Set(elements.map((e) => e.sectionId)) };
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
    loads_by_type: Object.fromEntries(byType),
    weight_kg: Math.round(memberWeightKg()),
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

/**
 * The largest movement between nodes, read on each member's deflected curve (the one the app
 * draws): a simply supported beam of one member moves most at mid-span, where it has no node.
 */
export function largestInSpan(r: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, nodalPeak: number) {
  let best: { member: number; at: number; d: [number, number, number] } | null = null;
  let bestV: { member: number; at: number; uz: number } | null = null;
  for (const c of memberCurves(r, false, false)) {
    const first = c.p0[0]!;
    c.p0.forEach((p, k) => {
      if (k === 0 || k === c.p0.length - 1) return;
      const q = c.p1[k]!;
      const d: [number, number, number] = [q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)];
      const at = Math.hypot(p.x - first.x, p.y - first.y, (p.z ?? 0) - (first.z ?? 0));
      if (!best || Math.hypot(...d) > Math.hypot(...best.d)) best = { member: c.id, at, d };
      if (!bestV || Math.abs(d[2]) > Math.abs(bestV.uz)) bestV = { member: c.id, at, uz: d[2] };
    });
  }
  const b = best as { member: number; at: number; d: [number, number, number] } | null;
  if (!b || Math.hypot(...b.d) <= nodalPeak * 1.005) return null;
  const v = bestV as { member: number; at: number; uz: number } | null;
  return {
    member: b.member, at_m: sig(b.at), total_mm: sig(Math.hypot(...b.d) * 1000), ux_mm: sig(b.d[0] * 1000), uy_mm: sig(b.d[1] * 1000), uz_mm: sig(b.d[2] * 1000),
    ...(v ? { largest_vertical: { member: v.member, at_m: sig(v.at), uz_mm: sig(v.uz * 1000) } } : {}),
    how: 'on the member\'s deflected curve between its nodes, as the app draws it, from the nodal displacements and the member\'s span loads; the certificate bounds the nodal displacements',
  };
}

/** Along each member asked for: its largest movement, and its largest deflection from the chord between its displaced ends. */
export function memberDeflections(r: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, ids: Set<number>) {
  const out = new Map<number, { largest_mm: number; at_m: number; from_chord_mm: number; from_chord_at_m: number }>();
  for (const c of memberCurves(r, false, false)) {
    if (!ids.has(c.id) || c.p0.length < 2) continue;
    const first = c.p0[0]!, n = c.p0.length - 1;
    const end = (k: number) => { const p = c.p0[k]!, q = c.p1[k]!; return [q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)]; };
    const dI = end(0), dJ = end(n);
    const L = Math.hypot(c.p0[n]!.x - first.x, c.p0[n]!.y - first.y, (c.p0[n]!.z ?? 0) - (first.z ?? 0)) || 1;
    let big = { v: 0, at: 0 }, rel = { v: 0, at: 0 };
    for (let k = 0; k <= n; k++) {
      const p = c.p0[k]!, d = end(k);
      const at = Math.hypot(p.x - first.x, p.y - first.y, (p.z ?? 0) - (first.z ?? 0));
      const t = at / L;
      const total = Math.hypot(d[0]!, d[1]!, d[2]!);
      const off = Math.hypot(d[0]! - dI[0]! - t * (dJ[0]! - dI[0]!), d[1]! - dI[1]! - t * (dJ[1]! - dI[1]!), d[2]! - dI[2]! - t * (dJ[2]! - dI[2]!));
      if (total > big.v) big = { v: total, at };
      if (off > rel.v) rel = { v: off, at };
    }
    out.set(c.id, { largest_mm: sig(big.v * 1000), at_m: sig(big.at), from_chord_mm: sig(rel.v * 1000), from_chord_at_m: sig(rel.at) });
  }
  return out;
}

const ev = (e: Evidence) => (e.status === 'certified' ? { status: e.status, certificate: e.certificate, bound: e.bound, unit: e.unit } : { status: e.status, ...(e.reason ? { reason: e.reason } : {}) });

function summaryOf(r: AnalysisResults3D, scope: Scope) {
  const disp = maxBy(r.displacements, (d) => Math.hypot(d.ux, d.uy, d.uz));
  const uz = maxBy(r.displacements, (d) => d.uz);
  const reactions = r.reactions.reduce((s, x) => ({ fx: s.fx + x.fx, fy: s.fy + x.fy, fz: s.fz + x.fz }), { fx: 0, fy: 0, fz: 0 });
  const supported = r.reactions.map((x) => x.nodeId);
  const governing: Record<string, { member: number; value: number; evidence: ReturnType<typeof ev> }> = {};
  for (const [kind, key] of KINDS) {
    let best: { member: number; value: number } | null = null;
    for (const ef of r.elementForces) {
      const d = computeDiagram3D(ef, kind);
      for (const v of [d.maxValue, d.minValue]) if (!best || Math.abs(v) > Math.abs(best.value)) best = { member: ef.elementId, value: v };
    }
    if (best && best.value !== 0) governing[key] = { member: best.member, value: sig(best.value), evidence: ev(memberForceEvidence(scope, best.member, key.split('_')[0]!, 'absmax')) };
  }
  const nl = r.nonlinear;
  const dispEvidence = ev(displacementEvidence(scope, false));
  return {
    ...validityFields(validityOf(r)),
    largest_displacement: disp ? { node: disp.item.nodeId, total_mm: sig(disp.value * 1000), ux_mm: sig(disp.item.ux * 1000), uy_mm: sig(disp.item.uy * 1000), uz_mm: sig(disp.item.uz * 1000), evidence: dispEvidence } : null,
    largest_vertical_mm: uz ? { node: uz.item.nodeId, uz_mm: sig(uz.value * 1000) } : null,
    ...(() => { const inSpan = largestInSpan(r, disp ? disp.value : 0); return inSpan ? { largest_displacement_between_nodes: inSpan } : {}; })(),
    reactions_sum_kN: { fx: sig(reactions.fx), fy: sig(reactions.fy), fz: sig(reactions.fz) },
    reactions_sum_evidence: { fx: ev(reactionSumEvidence(scope, supported, 'fx')), fy: ev(reactionSumEvidence(scope, supported, 'fy')), fz: ev(reactionSumEvidence(scope, supported, 'fz')) },
    governing_forces: governing,
    ...(nl ? { nonlinear: { converged: nl.converged, iterations: nl.iterations, ...(nl.slack?.length ? { slack_members: nl.slack.slice(0, 40) } : {}), ...(nl.lifted?.length ? { lifted_supports: nl.lifted.slice(0, 40) } : {}) } } : {}),
    verification: verificationOf(scope),
  };
}

/** What a finished solve found wrong or worth knowing, as the app's Diagnostics lists it: errors and warnings first. */
export function findings(limit = 15) {
  const all = collectDiagnostics(true);
  const rank = { error: 0, warning: 1, info: 2 } as Record<string, number>;
  const sorted = [...all].sort((a, b) => (rank[a.severity] ?? 3) - (rank[b.severity] ?? 3));
  return {
    errors: all.filter((d) => d.severity === 'error').length,
    warnings: all.filter((d) => d.severity === 'warning').length,
    shown: sorted.slice(0, limit).map((d) => ({
      severity: d.severity, code: d.code, message: d.message,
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
  await new Promise((r) => setTimeout(r, 300));
  while (certificateStore.computing && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
}
