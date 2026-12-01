/**
 * The figure of each thing drawn on the plan, as a CAD program marks its tools: on the pointer-mode
 * button, the Building panel's draw button, the bar's kinds and beside the cross of the pointer.
 */
import type { PlanDrawKind } from '../store/plan-draw.svelte';

export type DrawGlyph = PlanDrawKind | 'wall' | 'pick';

/** Paths on a 16 × 16 grid, stroked. */
export const DRAW_GLYPHS: Record<DrawGlyph, string> = {
  column: 'M4.5 4.5h7v7h-7z M4.5 8.5l4-4 M4.5 11.5l7-7 M7.5 11.5l4-4',
  wall: 'M1.5 6h13v4h-13z M3 10l4-4 M6.5 10l4-4 M10 10l4-4',
  beam: 'M1.5 5.5h3v5h-3z M11.5 5.5h3v5h-3z M4.5 7h7 M4.5 9h7',
  slab: 'M2 3h12v10H2z M2 3l12 10 M14 3L2 13',
  stair: 'M4 1.5h8v13H4z M4 4.5h8 M4 7.5h8 M4 10.5h8 M8 13V3 M6.5 4.5L8 3l1.5 1.5',
  load: 'M2.5 2.5h11 M4.5 2.5v8 M8 2.5v8 M11.5 2.5v8 M3 9l1.5 1.5L6 9 M6.5 9L8 10.5 9.5 9 M10 9l1.5 1.5L13 9 M2.5 13.5h11',
  pick: 'M8 1.5v4 M8 10.5v4 M1.5 8h4 M10.5 8h4 M6 6h4v4H6z',
};

/** The figure a column tool draws with: a wall's when it draws walls. */
export function drawGlyphOf(kind: PlanDrawKind | null, column?: { as: string; mode: string }): DrawGlyph {
  if (kind === null) return 'pick';
  return kind === 'column' && column && (column.as === 'wall' || column.mode === 'polyline') ? 'wall' : kind;
}

/** The pointer while drawing: a thin cross with a pick box at the click, and the figure of what is drawn beside it. */
export function cadCursor(glyph: DrawGlyph): string {
  const cross = 'M16 1v11 M16 20v11 M1 16h11 M20 16h11 M13 13h6v6h-6z';
  const figure = glyph === 'pick' ? '' : `<g transform="translate(20 20) scale(0.7)"><path d="${DRAW_GLYPHS[glyph]}" stroke="#000" stroke-width="3.4" opacity="0.55"/><path d="${DRAW_GLYPHS[glyph]}" stroke="#fff" stroke-width="1.4"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="${cross}" stroke="#000" stroke-width="3" opacity="0.55"/><path d="${cross}" stroke="#fff" stroke-width="1"/>${figure}</svg>`;
  return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}") 16 16, crosshair`;
}
