const KEY = 'stabileo-options-bar-pos';

/** Where the floating options bar sits: its centre as a fraction of the model's width, and its top in px. */
export interface BarPos { cx: number; top: number }

function read(): BarPos | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<BarPos>;
    if (typeof p.cx !== 'number' || typeof p.top !== 'number' || !Number.isFinite(p.cx) || !Number.isFinite(p.top)) return null;
    return { cx: Math.min(1, Math.max(0, p.cx)), top: Math.max(0, p.top) };
  } catch {
    return null;
  }
}

let pos = $state<BarPos | null>(typeof window === 'undefined' ? null : read());
/** Where the bar is drawn right now, in the model's coordinates; null while it is not mounted. */
let rect = $state<{ left: number; top: number; w: number; h: number } | null>(null);

export const floatingBar = {
  get pos(): BarPos | null { return pos; },
  move(p: BarPos): void { pos = p; },
  get rect() { return rect; },
  set rect(r: { left: number; top: number; w: number; h: number } | null) { rect = r; },
  remember(): void {
    try {
      if (pos) localStorage.setItem(KEY, JSON.stringify(pos));
      else localStorage.removeItem(KEY);
    } catch {
      return;
    }
  },
  reset(): void {
    pos = null;
    this.remember();
  },
};

/** The bar's top-left inside a model of `W`×`H`, kept whole on screen with an 8 px margin. */
export function placeBar(p: BarPos | null, w: number, h: number, W: number, H: number): { left: number; top: number } {
  const m = 8;
  const cx = p?.cx ?? 0.5;
  const top = p?.top ?? 10;
  const left = Math.min(Math.max(cx * W - w / 2, m), Math.max(m, W - w - m));
  return { left, top: Math.min(Math.max(top, m), Math.max(m, H - h - m)) };
}

/** How far down a notice pinned to the model's top starts, so it never lies under the floating bar. */
export function belowFloatingBar(rest = 8): number {
  const r = rect;
  return r && r.top < 96 ? Math.round(r.top + r.h + 8) : rest;
}
