export const PANE_VIEWS = [
  'plan', 'use', 'bottomX', 'bottomY', 'topX', 'topY', 'stripsX', 'stripsY', 'deflection', 'pressure', 'bars',
  'footingBars', 'frame',
  'cage',
] as const;
export type PaneView = (typeof PANE_VIEWS)[number];
/** One view beside the sheet; no storey of its own while it follows the element open. */
export interface SidePane { id: number; view: PaneView; storey: string | null }
export type Fold = 'main' | 'side' | null;

const KEY = 'stabileo-rc-panes';
export const MAX_PANES = 3;
export const SPLIT_LIMITS = [0.25, 0.8] as const;
const DEFAULT_SPLIT = 0.58;

interface Saved { split: number; fold: Fold; views: PaneView[] }

export function readPanes(raw: string | null | undefined): Saved {
  const clean: Saved = { split: DEFAULT_SPLIT, fold: null, views: ['plan'] };
  try {
    const v = JSON.parse(raw ?? 'null') as Partial<Saved> | null;
    if (!v || typeof v !== 'object') return clean;
    const views = (Array.isArray(v.views) ? v.views : []).filter((x): x is PaneView => PANE_VIEWS.includes(x)).slice(0, MAX_PANES);
    return {
      split: typeof v.split === 'number' && Number.isFinite(v.split) ? Math.min(SPLIT_LIMITS[1], Math.max(SPLIT_LIMITS[0], v.split)) : clean.split,
      fold: v.fold === 'main' || v.fold === 'side' ? v.fold : null,
      views: views.length ? views : clean.views,
    };
  } catch { return clean; }
}

const stored = (): string | null => { try { return globalThis.localStorage?.getItem(KEY) ?? null; } catch { return null; } };

function createPanes() {
  const from = readPanes(stored());
  let nextId = 1;
  const pane = (view: PaneView): SidePane => ({ id: nextId++, view, storey: null });
  let split = $state(from.split), fold = $state<Fold>(from.fold), panes = $state<SidePane[]>(from.views.map(pane));
  const save = () => { try { globalThis.localStorage?.setItem(KEY, JSON.stringify({ split, fold, views: panes.map((p) => p.view) } satisfies Saved)); } catch { return; } };
  return {
    get split() { return split; },
    get fold() { return fold; },
    get panes(): readonly SidePane[] { return panes; },
    setSplit(v: number) { split = Math.min(SPLIT_LIMITS[1], Math.max(SPLIT_LIMITS[0], v)); fold = null; save(); },
    setFold(f: Fold) { fold = f; save(); },
    /** One more view, the first kind not on screen yet. */
    add() {
      if (panes.length >= MAX_PANES) return;
      const order: PaneView[] = ['plan', 'use', 'cage', 'deflection'];
      panes = [...panes, pane(order.find((v) => !panes.some((p) => p.view === v)) ?? 'plan')];
      save();
    },
    /** Taken off; the last one folds the side away and stays for when it is opened again. */
    remove(id: number) {
      if (panes.length > 1) panes = panes.filter((p) => p.id !== id);
      else fold = 'side';
      save();
    },
    setView(id: number, view: PaneView) { panes = panes.map((p) => (p.id === id ? { ...p, view } : p)); save(); },
    setStorey(id: number, storey: string | null) { panes = panes.map((p) => (p.id === id ? { ...p, storey } : p)); },
    reset() { split = DEFAULT_SPLIT; fold = null; panes = [pane('plan')]; save(); },
  };
}

export const rcPanes = createPanes();
