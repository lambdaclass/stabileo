/**
 * What the viewer in the chat shows (`web/mcp/viewer`): the app's own figures of the model and of
 * each result (the vector figures its export draws: loads with their values, reactions, M, V and N
 * with their largest values, the deformed shape), and the model in space for turning around, with
 * each member's displaced curve. Sent as the tool result's structuredContent, which hosts give the
 * view and keep out of the model's context.
 */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { verificationOf } from './results';
import { validityOf } from './validity';
import { memberCurves } from '../export/member-curves';
import { memberFrame3D, distributedGlobalEnds } from '../engine/member-loads';
import { pointGlobal } from '../engine/member-point-loads';
import { casesOfCombination, figureViewOf, modeFigure, resultFigures, figureSvg, viewShowing, type ResultFigure } from './figures';
import type { FigureView } from '../export/view-figure';
import type { AnalysisResults3D, Displacement3D } from '../engine/types-3d';

export const VIEW_FORMAT = 2;
const FIGURE_BUDGET = 3_000_000;
const CURVE_BUDGET = 1_500_000;
const MAX_VIEW_MEMBERS = 20_000;

const r = (v: number, k = 1e4) => Math.round(v * k) / k;

export interface ViewScope {
  key: string;
  name: string;
  kind: 'case' | 'combination' | 'all';
  certified: boolean | null;
  invalid?: string;
  figures: Partial<Record<ResultFigure, string>>;
  /** Per member, in `members` order: stations as x, y, z, dx, dy, dz (m), or [] when left out for size. */
  curves: number[][];
  maxDisplacementMm: number;
  view: FigureView;
}

export interface ViewMode { n: number; label: string; value: number; dir?: string; figure: string | null; curves: number[][]; view: FigureView }

export interface ModelView {
  format: number;
  model: { id: string; name: string };
  view: FigureView;
  nodes: number[][];
  members: number[][];
  sections: string[];
  supports: Array<[number, string]>;
  /** nodal: node, fx, fy, fz, case; line: member, t0, t1, qI (x, y, z), qJ (x, y, z), case; point: member, t, fx, fy, fz, case. Global, kN and kN/m. */
  loads: { nodal: number[][]; line: number[][]; point: number[][] };
  figure?: string | null;
  scopes?: ViewScope[];
  active?: string;
  modes?: { kind: 'modal' | 'buckling'; items: ViewMode[]; loads?: string; verified?: boolean | null };
  link?: string;
  note?: string;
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
  const nodal: number[][] = [], line: number[][] = [], point: number[][] = [];
  for (const l of modelStore.loads) {
    const caseId = (l.data as { caseId?: number }).caseId ?? 1;
    if (l.type === 'nodal3d') { const d = l.data; nodal.push([d.nodeId, r(d.fx ?? 0), r(d.fy ?? 0), r(d.fz ?? 0), caseId]); continue; }
    if (l.type !== 'distributed3d' && l.type !== 'pointOnElement3d') continue;
    const e = modelStore.elements.get(l.data.elementId);
    const f = e ? memberFrame3D(modelStore, e) : null;
    if (!f || !(f.ax.L > 1e-9)) continue;
    const axes = { ex: f.ax.ex, ey: f.ax.ey, ez: f.ax.ez, L: f.ax.L };
    if (l.type === 'distributed3d') {
      const g = distributedGlobalEnds(l.data, axes);
      line.push([l.data.elementId, r(g.a / axes.L), r(g.b / axes.L), ...g.gI.map((v) => r(v)), ...g.gJ.map((v) => r(v)), caseId]);
    } else {
      const g = pointGlobal(l.data, axes);
      point.push([l.data.elementId, r(l.data.a / axes.L), ...g.F.map((v) => r(v)), caseId]);
    }
  }
  return { format: VIEW_FORMAT, model: { id, name }, view: figureViewOf(), nodes, members, sections, supports, loads: { nodal, line, point } };
}

function curvesOf(res: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, order: number[], mode: boolean): { curves: number[][]; peak: number } {
  const byId = new Map(memberCurves(res, false, mode).map((c) => [c.id, c]));
  let peak = 0;
  const curves = order.map((id) => {
    const c = byId.get(id);
    if (!c) return [];
    const out: number[] = [];
    c.p0.forEach((p, k) => {
      const q = c.p1[k]!;
      const d = [q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)];
      peak = Math.max(peak, Math.hypot(d[0]!, d[1]!, d[2]!));
      out.push(r(p.x), r(p.y), r(p.z ?? 0), r(d[0]!, 1e7), r(d[1]!, 1e7), r(d[2]!, 1e7));
    });
    return out;
  });
  return { curves, peak };
}

const certifiedOf = (scope: { kind: 'case' | 'combo'; id: number } | { kind: 'single' }) => {
  const v = verificationOf(scope);
  return v.status === 'certified' ? true : v.status === 'not_certified' ? false : null;
};

const sizeOf = (figures: Partial<Record<string, string>>) => Object.values(figures).reduce((s, f) => s + (f?.length ?? 0), 0);

/** The model, with the figures of every case and combination when it has been solved. */
export function modelView(id: string, name: string, opts: { results?: boolean; prefer?: string; link?: string } = {}): ModelView {
  const view = geometry(id, name);
  if (opts.link) view.link = opts.link;
  if (view.members.length > MAX_VIEW_MEMBERS) {
    return { ...view, members: view.members.slice(0, MAX_VIEW_MEMBERS), note: `Only the first ${MAX_VIEW_MEMBERS} of ${view.members.length} members are drawn.` };
  }
  if (!opts.results) {
    view.figure = figureSvg('model', { view: view.view, titles: false });
    return view;
  }
  const order = view.members.map((m) => m[0]!);
  const states: Array<{ key: string; name: string; kind: ViewScope['kind']; res: AnalysisResults3D; cases: number[]; certified: boolean | null }> = [];
  for (const [cid, res] of resultsStore.perCombo3D) {
    states.push({ key: `k${cid}`, name: modelStore.combinations.find((c) => c.id === cid)?.name ?? `combination ${cid}`, kind: 'combination', res: res as AnalysisResults3D, cases: casesOfCombination(cid), certified: certifiedOf({ kind: 'combo', id: cid }) });
  }
  for (const [cid, res] of resultsStore.perCase3D) {
    states.push({ key: `c${cid}`, name: modelStore.model.loadCases.find((c) => c.id === cid)?.name ?? `case ${cid}`, kind: 'case', res: res as AnalysisResults3D, cases: [cid], certified: certifiedOf({ kind: 'case', id: cid }) });
  }
  if (!states.length && resultsStore.results3D) {
    states.push({ key: 'all', name: 'All loads', kind: 'all', res: resultsStore.results3D as AnalysisResults3D, cases: modelStore.model.loadCases.map((c) => c.id), certified: certifiedOf({ kind: 'single' }) });
  }
  const preferred = opts.prefer && states.some((s) => s.key === opts.prefer) ? opts.prefer : states[0]?.key;
  states.sort((a, b) => Number(b.key === preferred) - Number(a.key === preferred));
  const scopes: ViewScope[] = [];
  let figureBytes = 0, curveNumbers = 0, left = 0;
  for (const s of states) {
    if (scopes.length && figureBytes > FIGURE_BUDGET) { left++; continue; }
    const v = validityOf(s.res);
    const shown = viewShowing(view.view, s.res.displacements);
    const figures = resultFigures(s.res, s.name, s.cases, shown, false);
    figureBytes += sizeOf(figures);
    const c = curvesOf(s.res, order, false);
    const n = c.curves.reduce((t, x) => t + x.length, 0);
    const keepCurves = curveNumbers + n <= CURVE_BUDGET;
    if (keepCurves) curveNumbers += n;
    scopes.push({
      key: s.key, name: s.name, kind: s.kind,
      certified: v.valid ? s.certified : false, ...(v.valid ? {} : { invalid: v.reason }),
      figures, curves: keepCurves ? c.curves : [], maxDisplacementMm: r(c.peak * 1000, 1e3), view: shown,
    });
  }
  view.scopes = scopes;
  view.active = preferred;
  if (left) view.note = `Figures of ${scopes.length} of ${states.length} cases and combinations are included; the model is large. Ask for the others by name, or open it in Stabileo.`;
  return view;
}

/** Mode shapes (modal or buckling) on the model: the app's deformed figure of each, its members curved by their end rotations. */
export function modesView(base: ModelView, kind: 'modal' | 'buckling', modes: Array<{ n: number; label: string; value: number; dir?: string; displacements: Displacement3D[] }>, about: { loads?: string; verified?: boolean | null } = {}): ModelView {
  const order = base.members.map((m) => m[0]!);
  const items = modes.slice(0, 12).map((mode) => {
    const peak = Math.max(1e-30, ...mode.displacements.map((d) => Math.hypot(d.ux, d.uy, d.uz)));
    const unit = mode.displacements.map((d) => ({ ...d, ux: d.ux / peak, uy: d.uy / peak, uz: d.uz / peak, rx: d.rx / peak, ry: d.ry / peak, rz: d.rz / peak }));
    const title = `${kind === 'modal' ? 'Mode' : 'Buckling mode'} ${mode.n}: ${mode.label}`;
    const shown = viewShowing(base.view, unit);
    return {
      n: mode.n, label: mode.label, value: mode.value, ...(mode.dir ? { dir: mode.dir } : {}),
      figure: modeFigure(unit, title, shown),
      curves: curvesOf({ displacements: unit, elementForces: [] }, order, true).curves,
      view: shown,
    };
  });
  return { ...base, modes: { kind, items, ...about } };
}
