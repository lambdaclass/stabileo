/** Where a bar's menu opens: down from a bar at the head of the window, up from one at its foot, and never past the other end. */
export function menuPlace(bar: { top: number; bottom: number }, windowHeight: number, gap = 4): string {
  const up = (bar.top + bar.bottom) / 2 > windowHeight / 2;
  const room = Math.max(0, Math.floor((up ? bar.top : windowHeight - bar.bottom) - gap - 8));
  return `${up ? `bottom:${Math.round(windowHeight - bar.top + gap)}px` : `top:${Math.round(bar.bottom + gap)}px`};max-height:${room}px;overflow-y:auto`;
}
