export interface TipPlace {
  top: number;
  left: number;
  below: boolean;
  arrowLeft: number;
}

const GAP = 6;
const MARGIN = 8;

/**
 * Where a tip of `w`×`h` sits for a trigger at `r`: under it when it fits, else above, centred on
 * the trigger and kept inside the window on both axes.
 */
export function placeTip(r: DOMRect, w: number, h: number, vw: number, vh: number): TipPlace {
  const roomBelow = vh - r.bottom - GAP - MARGIN;
  const roomAbove = r.top - GAP - MARGIN;
  const below = roomBelow >= h || roomBelow >= roomAbove;
  const rawTop = below ? r.bottom + GAP : r.top - GAP - h;
  const top = Math.min(Math.max(rawTop, MARGIN), Math.max(MARGIN, vh - h - MARGIN));
  const centre = r.left + r.width / 2;
  const left = Math.min(Math.max(centre - w / 2, MARGIN), Math.max(MARGIN, vw - w - MARGIN));
  const arrowLeft = Math.min(Math.max(centre - left, 10), Math.max(10, w - 10));
  return { top, left, below, arrowLeft };
}
