/**
 * What the viewer in the chat draws (`web/mcp/viewer`): the model, its loads, and the results of
 * the tool that answered, as compact arrays. Sent as the tool result's structuredContent, which
 * hosts give the view and keep out of the model's context.
 */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { verificationOf } from './results';
import { validityOf } from './validity';
import { computeDiagram3D } from '../engine/diagrams-3d';
import type { AnalysisResults3D, Displacement3D } from '../engine/types-3d';

export const VIEW_FORMAT = 1;
/** Past this many values of results the view keeps only the governing ones. */
const RESULT_BUDGET = 400_000;
const MAX_VIEW_MEMBERS = 20_000;

const r = (v: number, k = 1e4) => Math.round(v * k) / k;

export interface ViewScope {
  key: string;
  name: string;
  kind: 'case' | 'combination' | 'all';
  certified: boolean | null;
  /** Why this result is not an equilibrium of the model, when it is not. */
  invalid?: string;
  /** Per node, in `nodes` order: ux, uy, uz in m. */
  d: number[][];
  /** Per member, in `members` order: axial force at its largest magnitude, kN (tension positive). */
  n: number[];
  /** Per member: largest bending moment magnitude along it, kN·m. */
  m: number[];
}

export interface ViewMode { n: number; label: string; value: number; dir?: string; shape: number[][] }

export interface ModelView {
  format: number;
  model: { id: string; name: string };
  nodes: number[][];
  members: number[][];
  sections: string[];
  supports: Array<[number, string]>;
  loads: { nodal: number[][]; line: number[][] };
  scopes?: ViewScope[];
  active?: string;
  modes?: { kind: 'modal' | 'buckling'; items: ViewMode[]; loads?: string; verified?: boolean | null };
  link?: string;
  note?: string;
  /** A parametric study's table, drawn as a chart. */
  sweep?: { param: string; rows: Array<Record<string, unknown>> };
}

function geometry(id: string, name: string): ModelView {
  const nodes = [...modelStore.nodes.values()].map((n) => [n.id, r(n.x), r(n.y), r(n.z ?? 0)]);
  const sectionIndex = new Map<number, number>();
  const sections: string[] = [];
  const members: number[][] = [];
  for (const e of modelStore.elements.values()) {
    if (!sectionIndex.has(e.sectionId)) {
      sectionIndex.set(e.sectionId, sections.length);
      sections.push(modelStore.sections.get(e.sectionId)?.name ?? `section ${e.sectionId}`);
    }
    members.push([e.id, e.nodeI, e.nodeJ, sectionIndex.get(e.sectionId)!, e.type === 'truss' ? 1 : 0]);
  }
  const supports = [...modelStore.supports.values()].map((s) => [s.nodeId, String(s.type)] as [number, string]);
  const nodal: number[][] = [];
  const line: number[][] = [];
  for (const l of modelStore.loads) {
    const d = l.data as unknown as Record<string, number>;
    if (l.type === 'nodal3d') nodal.push([d.nodeId!, r(d.fx ?? 0), r(d.fy ?? 0), r(d.fz ?? 0), d.caseId ?? 1]);
    if (l.type === 'distributed3d') line.push([d.elementId!, r(d.qZI ?? 0), r(d.qZJ ?? 0), (l.data as { frame?: string }).frame === 'global' ? 1 : 0, d.caseId ?? 1]);
  }
  return { format: VIEW_FORMAT, model: { id, name }, nodes, members, sections, supports, loads: { nodal, line } };
}

function scopeOf(key: string, name: string, kind: ViewScope['kind'], res: AnalysisResults3D, order: { nodes: number[]; members: number[] }, certified: boolean | null): ViewScope {
  const byNode = new Map(res.displacements.map((d) => [d.nodeId, d]));
  const byMember = new Map(res.elementForces.map((f) => [f.elementId, f]));
  const d = order.nodes.map((id) => { const x = byNode.get(id); return x ? [r(x.ux, 1e6), r(x.uy, 1e6), r(x.uz, 1e6)] : [0, 0, 0]; });
  const n: number[] = [];
  const m: number[] = [];
  for (const id of order.members) {
    const f = byMember.get(id);
    if (!f) { n.push(0); m.push(0); continue; }
    n.push(r(Math.abs(f.nStart) >= Math.abs(f.nEnd) ? f.nStart : f.nEnd, 1e3));
    let peak = 0;
    for (const kind of ['momentY', 'momentZ'] as const) {
      try { const g = computeDiagram3D(f, kind); peak = Math.max(peak, Math.abs(g.maxValue), Math.abs(g.minValue)); } catch { peak = Math.max(peak, Math.abs(f.myStart), Math.abs(f.myEnd), Math.abs(f.mzStart), Math.abs(f.mzEnd)); }
    }
    m.push(r(peak, 1e3));
  }
  const v = validityOf(res);
  return { key, name, kind, certified: v.valid ? certified : false, ...(v.valid ? {} : { invalid: v.reason }), d, n, m };
}

const certifiedOf = (scope: { kind: 'case' | 'combo'; id: number } | { kind: 'single' }) => {
  const v = verificationOf(scope);
  return v.status === 'certified' ? true : v.status === 'not_certified' ? false : null;
};

/** The model, with the static results of every case and combination when it has been solved. */
export function modelView(id: string, name: string, opts: { results?: boolean; prefer?: string; link?: string } = {}): ModelView {
  const view = geometry(id, name);
  if (opts.link) view.link = opts.link;
  if (view.members.length > MAX_VIEW_MEMBERS) {
    return { ...view, members: view.members.slice(0, MAX_VIEW_MEMBERS), note: `Only the first ${MAX_VIEW_MEMBERS} of ${view.members.length} members are drawn.` };
  }
  if (!opts.results) return view;
  const order = { nodes: view.nodes.map((n) => n[0]!), members: view.members.map((m) => m[0]!) };
  const scopes: ViewScope[] = [];
  const caseName = (cid: number) => modelStore.model.loadCases.find((c) => c.id === cid)?.name ?? `case ${cid}`;
  const comboName = (cid: number) => modelStore.combinations.find((c) => c.id === cid)?.name ?? `combination ${cid}`;
  for (const [cid, res] of resultsStore.perCombo3D) scopes.push(scopeOf(`k${cid}`, comboName(cid), 'combination', res as AnalysisResults3D, order, certifiedOf({ kind: 'combo', id: cid })));
  for (const [cid, res] of resultsStore.perCase3D) scopes.push(scopeOf(`c${cid}`, caseName(cid), 'case', res as AnalysisResults3D, order, certifiedOf({ kind: 'case', id: cid })));
  if (!scopes.length && resultsStore.results3D) scopes.push(scopeOf('all', 'All loads', 'all', resultsStore.results3D as AnalysisResults3D, order, certifiedOf({ kind: 'single' })));
  const perScope = (order.nodes.length * 3 + order.members.length * 2);
  const keep = Math.max(1, Math.floor(RESULT_BUDGET / Math.max(1, perScope)));
  const trimmed = scopes.length > keep ? scopes.slice(0, keep) : scopes;
  view.scopes = trimmed;
  view.active = opts.prefer && trimmed.some((s) => s.key === opts.prefer) ? opts.prefer : trimmed[0]?.key;
  if (trimmed.length < scopes.length) view.note = `Results of ${trimmed.length} of ${scopes.length} cases and combinations are drawn; the model is large.`;
  return view;
}

/** Mode shapes (modal or buckling) on the model, each normalised to its largest translation. */
export function modesView(base: ModelView, kind: 'modal' | 'buckling', modes: Array<{ n: number; label: string; value: number; dir?: string; displacements: Displacement3D[] }>, about: { loads?: string; verified?: boolean | null } = {}): ModelView {
  const order = base.nodes.map((n) => n[0]!);
  const items = modes.slice(0, 12).map((mode) => {
    const by = new Map(mode.displacements.map((d) => [d.nodeId, d]));
    const peak = Math.max(1e-30, ...mode.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz)));
    const shape = order.map((id) => { const d = by.get(id); return d ? [r(d.ux / peak), r(d.uy / peak), r(d.uz / peak)] : [0, 0, 0]; });
    return { n: mode.n, label: mode.label, value: mode.value, ...(mode.dir ? { dir: mode.dir } : {}), shape };
  });
  return { ...base, modes: { kind, items, ...about } };
}
