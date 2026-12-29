export type Side = 'top' | 'bottom' | 'left' | 'right';
export interface Box { left: number; top: number; width: number; height: number }

const GAP = 14;
const MARGIN = 10;
const OPPOSITE: Record<Side, Side> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

function room(side: Side, target: Box, vw: number, vh: number): number {
  if (side === 'bottom') return vh - (target.top + target.height);
  if (side === 'top') return target.top;
  if (side === 'right') return vw - (target.left + target.width);
  return target.left;
}

function needed(side: Side, cardW: number, cardH: number): number {
  return (side === 'top' || side === 'bottom' ? cardH : cardW) + GAP + MARGIN;
}

export function pickSide(wanted: Side | 'auto', target: Box, cardW: number, cardH: number, vw: number, vh: number): Side {
  const fits = (s: Side) => room(s, target, vw, vh) >= needed(s, cardW, cardH);
  if (wanted !== 'auto') {
    if (fits(wanted)) return wanted;
    if (fits(OPPOSITE[wanted])) return OPPOSITE[wanted];
  }
  const order: Side[] = ['bottom', 'top', 'right', 'left'];
  const fitting = order.find(fits);
  if (fitting) return fitting;
  return order.reduce((best, s) => (room(s, target, vw, vh) - needed(s, cardW, cardH) > room(best, target, vw, vh) - needed(best, cardW, cardH) ? s : best));
}

export function placeCard(side: Side, target: Box, cardW: number, cardH: number, vw: number, vh: number): { x: number; y: number } {
  const cx = target.left + target.width / 2;
  let x: number, y: number;
  if (side === 'bottom') { x = cx - cardW / 2; y = target.top + target.height + GAP; }
  else if (side === 'top') { x = cx - cardW / 2; y = target.top - GAP - cardH; }
  else if (side === 'right') { x = target.left + target.width + GAP; y = target.top; }
  else { x = target.left - cardW - GAP; y = target.top; }
  return {
    x: Math.max(MARGIN, Math.min(vw - cardW - MARGIN, x)),
    y: Math.max(MARGIN, Math.min(vh - cardH - MARGIN, y)),
  };
}

export function phoneCardAtTop(target: Box | null, vh: number): boolean {
  return !!target && target.top + target.height / 2 > vh / 2;
}
