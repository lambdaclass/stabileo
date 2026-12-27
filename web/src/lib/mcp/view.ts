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
import { deflateRawSync } from 'node:zlib';
import { memberCurves, type MemberCurve } from '../export/member-curves';
import { meshedModeCurves } from './mode-curves';
import type { Subdivision } from '../model/edit/analysis-subdivision';
import { memberFrame3D, distributedGlobalEnds } from '../engine/member-loads';
import { pointGlobal } from '../engine/member-point-loads';
import { casesOfCombination, figureViewOf, modeFigure, resultFigure, figureSvg, viewShowing, type ResultFigure } from './figures';
import type { FigureView } from '../export/view-figure';
import { t } from '../i18n';
import type { AnalysisResults3D, Displacement3D } from '../engine/types-3d';

export const VIEW_FORMAT = 2;
const BUDGET = { figures: 2_000_000, curves: 600_000, ms: 2_500 };
let wanted: 'full' | 'none' = 'full';

/** `none`: the client shows no viewer, so no figure is drawn for it. */
export function setViewBudget(want: 'full' | 'none'): void {
  wanted = want;
}

export function withFullView<T>(make: () => T): T {
  const was = wanted;
  wanted = 'full';
  try { return make(); } finally { wanted = was; }
}
const MAX_VIEW_MEMBERS = 20_000;

const r = (v: number, k = 1e4) => Math.round(v * k) / k;

export interface ViewScope {
  key: string;
  name: string;
  kind: 'case' | 'combination' | 'all' | 'envelope';
  certified: boolean | null;
  invalid?: string;
  figures: Partial<Record<ResultFigure, string>>;
  /** Per member, in `members` order: stations as x, y, z, dx, dy, dz (m), or [] when left out for size. */
  curves: number[][];
  /** dx, dy, dz (m) of each node of `shellNodes`. */
  moves?: number[];
  maxDisplacementMm: number;
  view: FigureView;
}

export interface ViewMode { n: number; label: string; value: number; dir?: string; character?: string; figure: string | null; curves: number[][]; moves?: number[]; view: FigureView }

export interface ModelView {
  format: number;
  model: { id: string; name: string };
  view: FigureView;
  nodes: number[][];
  members: number[][];
  sections: string[];
  /** The mesh of the plates: the corners of each element, as positions in `shellNodes`, which holds node numbers. */
  shells?: number[][];
  shellNodes?: number[];
  supports: Array<[number, string]>;
  /** nodal: node, fx, fy, fz, case; line: member, t0, t1, qI (x, y, z), qJ (x, y, z), case; point: member, t, fx, fy, fz, case. Global, kN and kN/m. */
  loads: { nodal: number[][]; line: number[][]; point: number[][] };
  figure?: string | null;
  /** The result figures that mean something for this model: a model of truss members only has no M or V. */
  kinds?: ResultFigure[];
  scopes?: ViewScope[];
  active?: string;
  modes?: { kind: 'modal' | 'buckling'; items: ViewMode[]; loads?: string; verified?: boolean | null };
  link?: string;
  note?: string;
  sweep?: { param: string; rows: Array<Record<string, unknown>> };
}

const blank = (id: string, name: string): ModelView => ({ format: VIEW_FORMAT, model: { id, name }, view: 'front', nodes: [], members: [], sections: [], supports: [], loads: { nodal: [], line: [], point: [] } });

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
  return { format: VIEW_FORMAT, model: { id, name }, view: figureViewOf(), nodes, members, sections, ...shellMesh(), supports, loads: { nodal, line, point } };
}

function shellMesh(): Pick<ModelView, 'shells' | 'shellNodes'> {
  if (!modelStore.quads.size && !modelStore.plates.size) return {};
  const at = new Map<number, number>();
  const place = (id: number) => { if (!at.has(id)) at.set(id, at.size); return at.get(id)!; };
  const shells = [...modelStore.quads.values(), ...modelStore.plates.values()].map((s) => s.nodes.map(place));
  return { shells, shellNodes: [...at.keys()] };
}

function movesOf(displacements: ReadonlyArray<{ nodeId: number; ux: number; uy: number; uz: number }>, nodes: number[] | undefined): { moves?: number[]; peak: number } {
  if (!nodes) return { peak: 0 };
  const by = new Map(displacements.map((d) => [d.nodeId, d]));
  let peak = 0;
  const moves = nodes.flatMap((id) => {
    const d = by.get(id);
    if (!d) return [0, 0, 0];
    peak = Math.max(peak, Math.hypot(d.ux, d.uy, d.uz));
    return [r(d.ux, 1e7), r(d.uy, 1e7), r(d.uz, 1e7)];
  });
  return { moves, peak };
}

/** Stations kept per member: every one on a small model, fewer on a large one, where the 3D view needs the shape and not its every bend. */
const strideFor = (members: number) => (members > 600 ? 5 : members > 200 ? 2 : 1);

function curvesOf(res: Pick<AnalysisResults3D, 'displacements' | 'elementForces'>, order: number[], mode: boolean): { curves: number[][]; peak: number } {
  const byId = new Map(memberCurves(res, false, mode).map((c) => [c.id, c]));
  const stride = strideFor(order.length);
  let peak = 0;
  const curves = order.map((id) => {
    const c = byId.get(id);
    if (!c) return [];
    const out: number[] = [];
    c.p0.forEach((p, k) => {
      const q = c.p1[k]!;
      const d = [q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)];
      peak = Math.max(peak, Math.hypot(d[0]!, d[1]!, d[2]!));
      if (k % stride !== 0 && k !== c.p0.length - 1) return;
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

/** An SVG as the viewer takes it: deflated and in base64 behind "z:", which the browser inflates (a figure of a large model runs to a megabyte as text). */
export const packFigure = (svg: string): string => `z:${deflateRawSync(Buffer.from(svg, 'utf8'), { level: 9 }).toString('base64')}`;

/** The model, with the figures of every case and combination when it has been solved. */
export function modelView(id: string, name: string, opts: { results?: boolean; prefer?: string; link?: string } = {}): ModelView {
  if (wanted === 'none') return blank(id, name);
  const view = geometry(id, name);
  if (opts.link) view.link = opts.link;
  if (view.members.length > MAX_VIEW_MEMBERS) {
    return { ...view, members: view.members.slice(0, MAX_VIEW_MEMBERS), note: `Only the first ${MAX_VIEW_MEMBERS} of ${view.members.length} members are drawn.` };
  }
  if (!opts.results) {
    const svg = figureSvg('model', { view: view.view, titles: false });
    view.figure = svg ? packFigure(svg) : null;
    return view;
  }
  const states: ResultState[] = [];
  for (const [cid, res] of resultsStore.perCombo3D) {
    states.push({ key: `k${cid}`, name: modelStore.combinations.find((c) => c.id === cid)?.name ?? `combination ${cid}`, kind: 'combination', res: res as AnalysisResults3D, cases: casesOfCombination(cid), certified: certifiedOf({ kind: 'combo', id: cid }) });
  }
  for (const [cid, res] of resultsStore.perCase3D) {
    states.push({ key: `c${cid}`, name: modelStore.model.loadCases.find((c) => c.id === cid)?.name ?? `case ${cid}`, kind: 'case', res: res as AnalysisResults3D, cases: [cid], certified: certifiedOf({ kind: 'case', id: cid }) });
  }
  if (!states.length && resultsStore.results3D) {
    states.push({ key: 'all', name: 'All loads', kind: 'all', res: resultsStore.results3D as AnalysisResults3D, cases: modelStore.model.loadCases.map((c) => c.id), certified: certifiedOf({ kind: 'single' }) });
  }
  const env = resultsStore.envelope3D;
  if (env && resultsStore.perCombo3D.size > 1) {
    states.unshift({ key: 'env', name: t('advanced.envelope'), kind: 'envelope', res: env.maxAbsResults3D, cases: [], certified: null });
  }
  return resultsView(view, states, opts.prefer);
}

export interface ResultState { key: string; name: string; kind: ViewScope['kind']; res: AnalysisResults3D; cases: number[]; certified: boolean | null; invalid?: string }

/** The figures and 3D curves of the results given, preferred first, within the view's budget. */
export function resultsView(view: ModelView, states: ResultState[], prefer?: string): ModelView {
  if (wanted === 'none') return view;
  const order = view.members.map((m) => m[0]!);
  const bending = view.members.some((m) => m[4] !== 1);
  const ofMembers: ResultFigure[] = !order.length ? [] : bending ? ['moment', 'axial', 'shear'] : ['axial'];
  const kinds: ResultFigure[] = [...(view.shells ? ['plates' as const] : []), ...ofMembers.slice(0, 1), 'deformed', 'reactions', ...ofMembers.slice(1), 'model'];
  view.kinds = kinds;
  const preferred = prefer && states.some((s) => s.key === prefer) ? prefer : states[0]?.key;
  states.sort((a, b) => Number(b.key === preferred) - Number(a.key === preferred));
  const scopes: ViewScope[] = [];
  const started = Date.now();
  let figureBytes = 0, curveNumbers = 0, left = 0;
  const room = (first: boolean) => first || (figureBytes < BUDGET.figures && Date.now() - started < BUDGET.ms);
  for (const s of states) {
    const v = s.invalid ? { valid: false, reason: s.invalid } : validityOf(s.res);
    const shown = viewShowing(view.view, s.res.displacements);
    const figures: Partial<Record<ResultFigure, string>> = {};
    for (const key of kinds) {
      if (s.kind === 'envelope' && key !== 'moment' && key !== 'shear' && key !== 'axial') continue;
      if (!room(!scopes.length && !Object.keys(figures).length)) break;
      const svg = resultFigure(key, s.res, s.name, key === 'model' && s.kind === 'combination' ? [] : s.cases, shown);
      if (!svg) continue;
      const packed = packFigure(svg);
      if (figureBytes + packed.length > BUDGET.figures && (scopes.length || Object.keys(figures).length)) continue;
      figures[key] = packed;
      figureBytes += packed.length;
    }
    if (!Object.keys(figures).length) left++;
    const c = s.kind === 'envelope' ? { curves: [] as number[][], peak: 0 } : curvesOf(s.res, order, false);
    const shift = s.kind === 'envelope' ? { peak: 0 } : movesOf(s.res.displacements, view.shellNodes);
    const n = c.curves.reduce((t, x) => t + x.length, 0) + (shift.moves?.length ?? 0);
    const keepCurves = curveNumbers + n <= BUDGET.curves;
    if (keepCurves) curveNumbers += n;
    scopes.push({
      key: s.key, name: s.name, kind: s.kind,
      certified: v.valid ? s.certified : false, ...(v.valid ? {} : { invalid: v.reason }),
      figures, curves: keepCurves ? c.curves : [], ...(keepCurves && shift.moves ? { moves: shift.moves } : {}), maxDisplacementMm: r(Math.max(c.peak, shift.peak) * 1000, 1e3), view: shown,
    });
  }
  view.scopes = scopes;
  view.active = preferred;
  if (left) view.note = `Figures of ${states.length - left} of ${states.length} cases and combinations are included; the model is large. The figure tool draws the others, or open it in Stabileo.`;
  return view;
}

/** Mode shapes (modal or buckling) on the model: the app's deformed figure of each, its members curved by their end rotations. */
export function modesView(base: ModelView, kind: 'modal' | 'buckling', modes: Array<{ n: number; label: string; value: number; dir?: string; character?: string; displacements: Displacement3D[]; meshed?: { displacements: Displacement3D[]; sub: Subdivision } }>, about: { loads?: string; verified?: boolean | null } = {}): ModelView {
  if (wanted === 'none') return base;
  const order = base.members.map((m) => m[0]!);
  let bytes = 0, numbers = 0;
  const started = Date.now();
  const items = modes.slice(0, 12).map((mode, k) => {
    const all = mode.meshed?.displacements ?? mode.displacements;
    const peak = Math.max(1e-30, ...all.map((d) => Math.hypot(d.ux, d.uy, d.uz)));
    const unit = mode.displacements.map((d) => ({ ...d, ux: d.ux / peak, uy: d.uy / peak, uz: d.uz / peak, rx: d.rx / peak, ry: d.ry / peak, rz: d.rz / peak }));
    const inside = mode.meshed ? meshedModeCurves(mode.meshed.displacements, mode.meshed.sub).curves : null;
    const title = `${kind === 'modal' ? 'Mode' : 'Buckling mode'} ${mode.n}: ${mode.label}`;
    const shown = viewShowing(base.view, mode.meshed?.displacements ?? unit);
    const svg = k === 0 || (bytes < BUDGET.figures && Date.now() - started < BUDGET.ms) ? modeFigure(unit, title, shown, false, inside ?? undefined) : null;
    const figure = svg ? packFigure(svg) : null;
    bytes += figure?.length ?? 0;
    const curves = inside ? flatten(inside, order) : curvesOf({ displacements: unit, elementForces: [] }, order, true).curves;
    const { moves } = movesOf(unit, base.shellNodes);
    const n = curves.reduce((t, x) => t + x.length, 0) + (moves?.length ?? 0);
    const keep = numbers + n <= BUDGET.curves;
    if (keep) numbers += n;
    return {
      n: mode.n, label: mode.label, value: mode.value, ...(mode.dir ? { dir: mode.dir } : {}), ...(mode.character ? { character: mode.character } : {}),
      figure, curves: keep ? curves : [], ...(keep && moves ? { moves } : {}), view: shown,
    };
  });
  return { ...base, modes: { kind, items, ...about } };
}

/** Curves as the viewer takes them, in the view's member order: x, y, z, dx, dy, dz per station. */
function flatten(curves: readonly MemberCurve[], order: number[]): number[][] {
  const byId = new Map(curves.map((c) => [c.id, c]));
  const stride = strideFor(order.length);
  return order.map((id) => {
    const c = byId.get(id);
    if (!c) return [];
    const out: number[] = [];
    c.p0.forEach((p, k) => {
      if (k % stride !== 0 && k !== c.p0.length - 1) return;
      const q = c.p1[k]!;
      out.push(r(p.x), r(p.y), r(p.z ?? 0), r(q.x - p.x, 1e7), r(q.y - p.y, 1e7), r((q.z ?? 0) - (p.z ?? 0), 1e7));
    });
    return out;
  });
}
