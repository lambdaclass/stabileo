/**
 * The names written over the plan of a storey on screen: none over another, over the dimensions or
 * out of its panel. What finds no place is read on hover, or closer in.
 */
import type { Box, PlanTextSize } from './slab-plan-labels';
import type { PlanItem, Pt } from './structure-plan';
import { overlap, placeStructureLabels, textBox } from './structure-plan-labels';

export interface MapLabel { key: string; text: string; at: Pt; rot: number }
export interface MapPanel { key: string; name: string; note: string; box: Box }

/** Names without the storey they all share or the half of it they stand in, «Tabique 1 · 1º piso (abajo)» as «Tabique 1», unless two would then read alike. */
export function withoutStorey(named: ReadonlyArray<{ key: string; name: string }>, levels: readonly string[]): Map<string, string> {
  const up = [...levels].filter(Boolean).sort((p, q) => q.length - p.length);
  const short = (name: string): string => {
    for (const l of up) {
      const i = name.indexOf(` · ${l}`), after = name[i + 3 + l.length];
      if (i > 0 && (after === undefined || after === ' ')) return name.slice(0, i) + name.slice(i + 3 + l.length);
    }
    return name;
  };
  const plain = (name: string): string => short(name).replace(/ \([^()]*\)$/, '');
  const read = [plain, short].map((as) => {
    const seen = new Map<string, number>();
    for (const { name } of named) seen.set(as(name), (seen.get(as(name)) ?? 0) + 1);
    return (name: string) => (seen.get(as(name)) === 1 ? as(name) : undefined);
  });
  return new Map(named.map(({ key, name }) => [key, read[0]!(name) ?? read[1]!(name) ?? name]));
}

/** The scale names are placed at, px/m: in steps, so a zoom does not place them again at each frame, and never over the one on screen, where they would take more room than they were given. */
export const labelScale = (k: number): number => 2 ** (Math.floor(Math.log2(Math.max(k, 1e-6)) * 2 + 1e-9) / 2);

const LINES = [0, 1, -1, 2, -2, 3, -3];

function panelLabel(p: MapPanel, s: PlanTextSize, placed: readonly Box[]): (MapLabel & { box: Box }) | null {
  const cx = (p.box.x0 + p.box.x1) / 2, cy = (p.box.y0 + p.box.y1) / 2;
  for (const text of [`${p.name} · ${p.note}`, p.name]) for (const rot of [0, 90]) for (const n of LINES) {
    const off = n * (s.height + s.gap), at: Pt = rot ? [cx + off, cy] : [cx, cy + off];
    const box = textBox(at, text.length * s.char, s.height, rot);
    const inside = box.x0 >= p.box.x0 + s.gap && box.x1 <= p.box.x1 - s.gap && box.y0 >= p.box.y0 + s.gap && box.y1 <= p.box.y1 - s.gap;
    if (inside && !placed.some((q) => overlap(q, box))) return { key: p.key, text, at, rot, box };
  }
  return null;
}

/** The members' names first, then the panels' in what they leave; `taken` is where nothing goes. */
export function placeMapLabels(items: readonly PlanItem[], text: (it: PlanItem) => string, panels: readonly MapPanel[], s: PlanTextSize, taken: readonly Box[] = []): { members: MapLabel[]; panels: MapLabel[] } {
  const at = placeStructureLabels(items, text, s, { lines: [], boxes: [...taken] }, true);
  const members = items.flatMap((it) => { const spot = at.get(it.key); return spot ? [{ key: it.key, text: text(it), at: spot.at, rot: spot.rot }] : []; });
  const placed = [...taken, ...[...at.values()].map((x) => x.box)], out: MapLabel[] = [];
  for (const p of panels) {
    const l = panelLabel(p, s, placed);
    if (!l) continue;
    placed.push(l.box);
    out.push({ key: l.key, text: l.text, at: l.at, rot: l.rot });
  }
  return { members, panels: out };
}
