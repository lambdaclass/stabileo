/** The footings' bars as the foundation plan draws them, m in the model's plan. */
import { footingDetail } from './footing-detail';
import { groupDetail, groupLayers } from './footing-group-detail';
import { meshText } from './footing-mesh';
import { pileDetail } from './pile-cap-detail';
import type { FootingLayerBars } from './footing-detail';
import type { FootingOnPlan } from './level-map';
import type { PlanBox } from './plan-view';
import type { BendRules } from './shape';

export interface PlanBarLayer {
  dir: 'x' | 'y'; face: 'bottom' | 'top'; dia: number; count: number;
  bars: Array<[number, number, number, number]>;
}
export interface FootingPlanBars {
  key: string;
  layers: PlanBarLayer[];
  /** "Ø12 c/15" of each direction's bottom mesh, with the top one after a bar. */
  text: { x: string; y: string };
  straps: Array<PlanBox & { name: string }>;
  piles: Array<{ at: [number, number]; r: number }>;
}

export function footingPlanBars({ row, box }: FootingOnPlan, R: BendRules): FootingPlanBars {
  const cx = (box.x0 + box.x1) / 2, cy = (box.y0 + box.y1) / 2, a = row.adopted;
  const own = row.group ? null : footingDetail(row, R), grouped = row.group ? groupLayers(groupDetail(row, R)) : [];
  const layer = (l: FootingLayerBars, face: 'bottom' | 'top'): PlanBarLayer => ({
    dir: l.dir, face, dia: l.dia, count: l.positions.length,
    bars: l.positions.map((p) => (l.dir === 'x' ? [cx + l.from, cy + p, cx + l.to, cy + p] : [cx + p, cy + l.from, cx + p, cy + l.to])),
  });
  const layers = own ? [...own.layers.map((l) => layer(l, 'bottom')), ...own.tops.map((l) => layer(l, 'top'))] : grouped.map((l) => layer(l, l.face));
  const text = (dir: 'x' | 'y') => {
    const top = a.tops?.[dir] ?? (row.combined?.axis === dir ? a.top : undefined);
    return [a[dir], top].flatMap((m) => (m && m.dia > 0 && m.spacing > 0 ? [meshText(m)] : [])).join(' | ');
  };
  const piles = row.cap ? pileDetail(row, R) : null;
  return {
    key: row.key, layers, text: { x: text('x'), y: text('y') },
    straps: (own?.straps ?? []).map((s) => ({ x0: cx + s.rect.x0, x1: cx + s.rect.x1, y0: cy + s.rect.y0, y1: cy + s.rect.y1, name: s.name || s.partner })),
    piles: (piles?.piles ?? []).map((p) => ({ at: [cx + p.x, cy + p.y], r: piles!.diameter / 2 })),
  };
}
