import { t, tp } from '../../i18n';
import type { AppShape } from './atlas';
import type { KnowledgeBrief } from './brief';

/** The shallowest end a trapezoidal truss was studied with, m. */
const LEAST_END_M = 0.3;
const round2 = (v: number) => Math.round(v * 100) / 100, round3 = (v: number) => Math.round(v * 1000) / 1000;

export const webName = (web: AppShape['web']): string => (web === 'warrenPosts' ? t('knowledge.typ.warrenPosts') : web === 'howe' ? 'Howe' : 'Pratt');
export const shapeName = (s: AppShape): string => (s.kind === 'pratt' ? webName(s.web) : tp(s.pointed ? 'knowledge.alt.triangular' : 'knowledge.alt.trapezoidal', { web: webName(s.web) }));

export const roofRise = (b: Pick<KnowledgeBrief, 'spanM' | 'roofSlopeDeg'>): number => (b.spanM / 2) * Math.tan(((b.roofSlopeDeg ?? 0) * Math.PI) / 180);

/** The generator's call for a studied shape `depthM` deep at its deepest, or null when the slope leaves it no end to bear on. */
export function shapeInput(b: Pick<KnowledgeBrief, 'spanM' | 'roofSlopeDeg'>, s: AppShape, depthM: number, panels: number): Record<string, unknown> | null {
  const web = { web: s.web, panels_per_half: Math.max(2, Math.round(panels / 2)) };
  if (s.kind === 'pratt') return { kind: s.kind, depth_m: round2(depthM), ...web };
  const rise = roofRise(b), end = depthM - rise;
  if (!s.pointed && end < LEAST_END_M - 0.005) return null;
  return { kind: s.kind, rise_m: round3(rise), end_depth_m: s.pointed ? 0 : round3(end), ...web };
}

/** The deepest a call's truss is, m. */
export const depthOfInput = (truss: Record<string, unknown>): number => (truss.kind === 'pratt' ? Number(truss.depth_m) : Number(truss.rise_m) + Number(truss.end_depth_m));
