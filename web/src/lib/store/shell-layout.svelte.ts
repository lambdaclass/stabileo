export type PanelSide = 'left' | 'right';

const KEY = 'stabileo-panel-side';
const WIDTH_KEY = 'stabileo-panel-width';
const OPEN_KEY = 'stabileo-panel-open';
export const DEFAULT_PANEL_WIDTH = 540;

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string): void {
  try { localStorage.setItem(key, value); } catch { /* private window */ }
}

const clampWidth = (v: number) => Math.min(1200, Math.max(240, v));

function storedWidth(): number {
  const raw = read(WIDTH_KEY);
  const v = Number(raw);
  return raw && Number.isFinite(v) && v > 0 ? clampWidth(v) : DEFAULT_PANEL_WIDTH;
}

let side = $state<PanelSide>(read(KEY) === 'right' ? 'right' : 'left');
let width = $state(storedWidth());

export const shellLayout = {
  get panelSide(): PanelSide { return side; },
  set panelSide(v: PanelSide) {
    side = v;
    write(KEY, v);
    if (typeof window !== 'undefined') requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
  },
  toggle(): void {
    this.panelSide = side === 'left' ? 'right' : 'left';
  },
  /** One width for the docked panel in every mode; set while dragging, kept with `rememberWidth`. */
  get panelWidth(): number { return width; },
  set panelWidth(v: number) { width = v; },
  rememberWidth(): void { write(WIDTH_KEY, String(Math.round(clampWidth(width)))); },
  get panelOpenAtStart(): boolean { return read(OPEN_KEY) !== 'closed'; },
  rememberPanelOpen(open: boolean): void { write(OPEN_KEY, open ? 'open' : 'closed'); },
};
