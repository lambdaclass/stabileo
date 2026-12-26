import { modelStore } from '../store/model.svelte';
import { physicalPlates } from '../store/physical-plates';
import { viewVisibility } from '../store/view-state.svelte';

export interface ReplayStep { elements: number[]; shells: string[] }
/** The members and shells a draft adds or changes, by id and by shell key. */
export interface ReplayPart { elements: ReadonlySet<number>; shells: ReadonlySet<string> }

const STORAGE_KEY = 'stabileo-ai-live-build';
const Z_TOL = 0.05;
const MIN_MS = 900;
const MAX_MS = 3200;
const MS_PER_ITEM = 6;
const FRAME_MS = 40;

type Pt = { x: number; y: number; z?: number };

function readSetting(): boolean {
  try { return globalThis.localStorage?.getItem(STORAGE_KEY) !== 'off'; } catch { return true; }
}

let live = $state(readSetting());
let playing = $state(false);
let shown = $state(0);
let total = $state(0);
let cancel: (() => void) | null = null;

export const buildReplay = {
  get live() { return live; },
  set live(v: boolean) {
    live = v;
    try { globalThis.localStorage?.setItem(STORAGE_KEY, v ? 'on' : 'off'); } catch { /* private window */ }
  },
  get playing() { return playing; },
  get shown() { return shown; },
  get total() { return total; },
};

type Item = { key: string; kind: 'element' | 'shell'; z: number; rank: number; order: number };

const spread = (v: number[]) => Math.max(...v) - Math.min(...v);

/**
 * The model in the order a building goes up: storey by storey from the bottom, and in each one
 * columns, then walls, then beams, then slabs; inside a kind, the order they were placed in.
 * A plane model (every node at z = 0) rises along y instead. With `only`, those pieces alone.
 */
export function replaySteps(maxSteps: number, only?: ReplayPart | null): ReplayStep[] {
  const plane = [...modelStore.nodes.values()].every((n) => Math.abs(n.z ?? 0) < Z_TOL);
  const up = (p: Pt) => (plane ? p.y : p.z ?? 0);
  const across = (pts: Pt[]) => (plane ? spread(pts.map((p) => p.x)) : Math.hypot(spread(pts.map((p) => p.x)), spread(pts.map((p) => p.y))));
  const pointsOf = (ids: number[]) => ids.map((id) => modelStore.nodes.get(id)).filter((p): p is NonNullable<typeof p> => !!p);
  const items: Item[] = [];
  let order = 0;
  for (const [id, e] of modelStore.elements) {
    if (only && !only.elements.has(id)) continue;
    const pts = pointsOf([e.nodeI, e.nodeJ]);
    if (pts.length < 2) continue;
    const rise = spread(pts.map(up));
    items.push({ key: String(id), kind: 'element', z: Math.max(...pts.map(up)), rank: rise > across(pts) ? 0 : 2, order: order++ });
  }
  const shells: Array<[string, number[]]> = [
    ...[...modelStore.quads].map(([id, q]) => [`q${id}`, q.nodes] as [string, number[]]),
    ...[...modelStore.plates].map(([id, p]) => [`p${id}`, p.nodes] as [string, number[]]),
    ...physicalPlates()
      .filter((pl) => (pl.group.members.quads?.length ?? 0) + (pl.group.members.plates?.length ?? 0) === 0)
      .map((pl) => [`P${pl.id}`, pl.group.members.nodes ?? []] as [string, number[]]),
  ];
  for (const [key, ids] of shells) {
    if (only && !only.shells.has(key)) continue;
    const pts = pointsOf(ids);
    if (pts.length < 3) continue;
    items.push({ key, kind: 'shell', z: Math.max(...pts.map(up)), rank: spread(pts.map(up)) > Z_TOL ? 1 : 3, order: order++ });
  }
  if (items.length === 0) return [];

  const levels = [...new Set(items.map((i) => Math.round(i.z / Z_TOL)))].sort((a, b) => a - b);
  const levelOf = (z: number) => levels.indexOf(Math.round(z / Z_TOL));
  items.sort((a, b) => levelOf(a.z) - levelOf(b.z) || a.rank - b.rank || a.order - b.order);

  const per = Math.max(1, Math.ceil(items.length / Math.max(1, maxSteps)));
  const steps: ReplayStep[] = [];
  for (let i = 0; i < items.length; i += per) {
    const chunk = items.slice(i, i + per);
    steps.push({
      elements: chunk.filter((c) => c.kind === 'element').map((c) => Number(c.key)),
      shells: chunk.filter((c) => c.kind === 'shell').map((c) => c.key),
    });
  }
  return steps;
}

export function replayDuration(items: number): number {
  return Math.min(MAX_MS, Math.max(MIN_MS, items * MS_PER_ITEM));
}

export function finishReplay(): void {
  cancel?.();
}

/** With `only`, just those pieces go up and the rest stands. Ends with nothing hidden in the view, so anything the person had hidden before shows again. */
export function playReplay(opts: { schedule?: (fn: () => void, ms: number) => unknown; only?: ReplayPart | null } = {}): Promise<void> {
  finishReplay();
  const schedule = opts.schedule ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  const { only } = opts;
  const count = only ? only.elements.size + only.shells.size : modelStore.elements.size + modelStore.quads.size + modelStore.plates.size + physicalPlates().length;
  const frames = Math.max(1, Math.round(replayDuration(count) / FRAME_MS));
  const steps = replaySteps(frames, only);
  if (steps.length === 0 || (!only && steps.length === 1)) return Promise.resolve();

  const hiddenElements = new Set(steps.flatMap((s) => s.elements));
  const hiddenShells = new Set(steps.flatMap((s) => s.shells));
  total = hiddenElements.size + hiddenShells.size;
  shown = 0;
  playing = true;
  viewVisibility.restore({ elements: [...hiddenElements], shells: [...hiddenShells] });

  return new Promise((resolve) => {
    let i = 0;
    let done = false;
    const end = () => {
      if (done) return;
      done = true;
      cancel = null;
      playing = false;
      shown = total;
      viewVisibility.showAll();
      resolve();
    };
    cancel = end;
    const tick = () => {
      if (done) return;
      const step = steps[i++];
      if (!step) { end(); return; }
      for (const e of step.elements) hiddenElements.delete(e);
      for (const s of step.shells) hiddenShells.delete(s);
      shown = total - hiddenElements.size - hiddenShells.size;
      if (i >= steps.length) { end(); return; }
      viewVisibility.restore({ elements: [...hiddenElements], shells: [...hiddenShells] });
      schedule(tick, FRAME_MS);
    };
    schedule(tick, FRAME_MS);
  });
}
