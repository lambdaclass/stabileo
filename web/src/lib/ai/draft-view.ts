import { uiStore } from '../store/ui.svelte';

const QUIET = ['showNodeLabels3D', 'showElementLabels3D', 'showLengths3D', 'showLoads3D'] as const;
type QuietKey = (typeof QUIET)[number];

let saved: Record<QuietKey, boolean> | null = null;

/** In PRO, a pending draft is shown bare: no node or member labels, lengths or load glyphs. */
export function quietDraftView(): void {
  if (saved || uiStore.analysisMode !== 'pro') return;
  saved = Object.fromEntries(QUIET.map((k) => [k, uiStore[k]])) as Record<QuietKey, boolean>;
  for (const k of QUIET) uiStore[k] = false;
}

/** The view as the person had it before the draft, once it is applied or discarded. */
export function restoreDraftView(): void {
  if (!saved) return;
  if (uiStore.analysisMode === 'pro') for (const k of QUIET) uiStore[k] = saved[k];
  saved = null;
}

/** The view as the person has it under a draft shown bare, for whoever keeps it meanwhile. */
export function viewBeforeDraft(): Partial<Record<QuietKey, boolean>> {
  return saved && uiStore.analysisMode === 'pro' ? { ...saved } : {};
}

export const draftViewQuiet = (): boolean => saved !== null;

/** Both viewports frame the model on this event, the 3D one tight to its box; asked twice, as a loaded example is, so a panel still settling is framed too. */
export function frameModel(): void {
  for (const ms of [200, 600]) setTimeout(() => globalThis.window?.dispatchEvent(new CustomEvent('stabileo-zoom-to-fit', { detail: { tight: true } })), ms);
}

export function extentOf(nodes: Iterable<{ x: number; y: number; z?: number }>): string {
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const n of nodes) {
    [n.x, n.y, n.z ?? 0].forEach((v, i) => { lo[i] = Math.min(lo[i]!, v); hi[i] = Math.max(hi[i]!, v); });
  }
  return [...lo, ...hi].map((v) => (Number.isFinite(v) ? Math.round(v * 1000) : 'x')).join(',');
}
