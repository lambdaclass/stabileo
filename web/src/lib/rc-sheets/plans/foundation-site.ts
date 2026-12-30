import { rulesFor } from '../codes';
import type { FootingRow } from '../footing-types';
import { pileDetail } from '../pile-cap-detail';
import type { Box } from '../slab-plan-labels';
import type { Pt } from '../structure-plan';
import type { SheetCode } from '../types';
import type { ColumnFoot } from './structure-plan';

export interface FoundationSite {
  row: FootingRow; box: Box;
  columns: Array<ColumnFoot & { key: string; name: string }>;
  /** The outlines of the walls standing on it, voids included, m in plan, by the key they have among its columns. */
  walls: Map<string, Pt[][]>;
  /** Centres in plan, m, and diameter. */
  piles: { at: Array<[number, number]>; diameter: number } | null;
}

/** Where a footing stands in plan, m, from where its first column does. */
export function foundationSite(row: FootingRow, code: SheetCode): FoundationSite {
  const d = row.demand, g = row.group;
  const members = d.group?.members ?? [];
  const lead = g?.columns[0], at = lead ? (members.find((m) => m.key === lead.key) ?? d).at : d.at;
  const cx = lead ? at.x - lead.x : d.at.x + row.ex, cy = lead ? at.y - lead.y : d.at.y + row.ey;
  const own = g
    ? g.columns.map((k) => ({ key: k.key, name: k.name, x: cx + k.x, y: cy + k.y, b: k.b, h: k.h }))
    : [d, ...(d.carried ? [d.carried] : [])].flatMap((q) => (q.column ? [{ key: q.key, name: q.name, x: q.at.x, y: q.at.y, b: q.column.b, h: q.column.h }] : []));
  const piles = g || row.uncovered ? null : pileDetail(row, rulesFor(code).bends);
  return {
    row, box: { x0: cx - row.B / 2, y0: cy - row.L / 2, x1: cx + row.B / 2, y1: cy + row.L / 2 },
    walls: new Map([d, ...members].flatMap((q) => (q.pier?.outline?.length ? [[q.key, [q.pier.outline, ...(q.pier.holes ?? [])].map((w) => w.map((p) => [p.x, p.y] as Pt))] as const] : []))),
    columns: own.filter((k) => k.b > 0 && k.h > 0),
    piles: piles ? { diameter: piles.diameter, at: piles.piles.map((q) => [cx + q.x, cy + q.y]) } : null,
  };
}
