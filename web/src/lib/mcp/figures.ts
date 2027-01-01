import { modelStore } from '../store/model.svelte';
import { plan2D, toSvg, DEFAULT_FIGURE_OPTIONS, type FigureContent, type FigureView } from '../export/view-figure';
import type { AnalysisResults3D, Displacement3D } from '../engine/types-3d';
import type { ShellContourComponent } from '../engine/shell-stress';
import type { MemberCurve } from '../export/member-curves';

export const RESULT_FIGURES = ['model', 'reactions', 'moment', 'shear', 'axial', 'plates', 'deformed'] as const;
export type ResultFigure = (typeof RESULT_FIGURES)[number];

/** What the map of the plates paints: quantities that do not depend on how each element of the mesh is turned. */
export const PLATE_MAPS = { m_max: 'mmax', m_min: 'mmin', q_max: 'vmax', von_mises: 'vonMises' } as const satisfies Record<string, ShellContourComponent>;
export type PlateMap = keyof typeof PLATE_MAPS;

const FLAT = 1e-6;

export function figureViewOf(): FigureView {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const n of modelStore.nodes.values()) {
    x0 = Math.min(x0, n.x); x1 = Math.max(x1, n.x); y0 = Math.min(y0, n.y); y1 = Math.max(y1, n.y);
  }
  if (!Number.isFinite(x0)) return 'iso';
  if (y1 - y0 < FLAT) return 'front';
  if (x1 - x0 < FLAT) return 'side';
  return 'iso';
}

/** The view that shows a displaced shape: the model's own, or in perspective when the shape leaves the model's plane. */
export function viewShowing(base: FigureView, displacements: ReadonlyArray<{ ux: number; uy: number; uz: number }>): FigureView {
  if (base !== 'front' && base !== 'side') return base;
  let out = 0, all = 0;
  for (const d of displacements) {
    const n = Math.abs(base === 'front' ? d.uy : d.ux);
    out = Math.max(out, n);
    all = Math.max(all, Math.hypot(d.ux, d.uy, d.uz));
  }
  return all > 0 && out > 0.2 * all ? 'iso' : base;
}

export function casesOfCombination(id: number): number[] {
  const combo = modelStore.combinations.find((c) => c.id === id);
  return combo ? combo.factors.filter((f) => f.factor !== 0).map((f) => f.caseId) : [];
}

export interface FigureRequest {
  results?: AnalysisResults3D | null;
  resultsName?: string;
  loadCases?: readonly number[];
  view?: FigureView;
  titles?: boolean;
  values?: boolean;
  modeShape?: boolean;
  loads?: boolean;
  curves?: readonly MemberCurve[];
  shellComponent?: ShellContourComponent;
}

export function figureSvg(content: FigureContent, req: FigureRequest = {}): string | null {
  const plan = plan2D(content, {
    ...DEFAULT_FIGURE_OPTIONS,
    view: req.view ?? figureViewOf(),
    titles: req.titles ?? true,
    values: req.values ?? true,
    ...(req.results !== undefined ? { results: req.results } : {}),
    ...(req.resultsName ? { resultsName: req.resultsName } : {}),
    ...(req.loadCases ? { loadCases: req.loadCases } : {}),
    ...(req.modeShape ? { modeShape: true } : {}),
    ...(req.loads === false ? { loads: false } : {}),
    ...(req.curves ? { curves: req.curves } : {}),
    ...(req.shellComponent ? { shellComponent: req.shellComponent } : {}),
  });
  return plan ? toSvg(plan) : null;
}

/** Past this many members the reactions figure leaves the loads out: on a large model they bury the reactions. */
const LOADS_ON_REACTIONS = 40;

/** One figure of a result, as the viewer shows it: no heading (the viewer says what it is). */
export function resultFigure(content: ResultFigure, results: AnalysisResults3D, name: string, loadCases: readonly number[], view: FigureView, titles = false): string | null {
  if (content === 'plates') return figureSvg('shellMap', { view, titles, results, resultsName: name, shellComponent: PLATE_MAPS[plateMapFor(results)] });
  return content === 'model'
    ? figureSvg('model', { view, titles, loadCases })
    : figureSvg(content, { view, titles, results, resultsName: name, loadCases, ...(content === 'reactions' && modelStore.elements.size > LOADS_ON_REACTIONS ? { loads: false } : {}) });
}

/** The map that says most of these plates: their largest moment, or the stress when they bend little for the membrane force they carry. */
export function plateMapFor(results: AnalysisResults3D): PlateMap {
  let bending = 0, membrane = 0;
  for (const s of [...(results.quadStresses ?? []), ...(results.plateStresses ?? [])]) {
    const t = (modelStore.quads.get(s.elementId) ?? modelStore.plates.get(s.elementId))?.thickness ?? 0;
    if (!(t > 0)) continue;
    bending = Math.max(bending, (6 * Math.hypot(s.mx, s.my, s.mxy)) / (t * t));
    membrane = Math.max(membrane, Math.hypot(s.sigmaXx, s.sigmaYy, s.tauXy));
  }
  return bending >= membrane ? 'm_max' : 'von_mises';
}

export function modeFigure(displacements: Displacement3D[], title: string, view: FigureView, titles = false, curves?: readonly MemberCurve[]): string | null {
  const results = { displacements, reactions: [], elementForces: [] } as unknown as AnalysisResults3D;
  return figureSvg('deformed', { view, results, resultsName: title, modeShape: true, values: false, titles, ...(curves ? { curves } : {}) });
}
