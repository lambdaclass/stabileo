import type { Component } from 'svelte';
import { publicFeatureEnabled, tools } from '../../lib/features';

export const TOPICS = ['beams', 'stability', 'stresses', 'models'] as const;
export type Topic = typeof TOPICS[number];

export type ReviewBatch = 'tools-batch-1' | 'tools-batch-2';

/**
 * One public tool, at `/<locale>/tools/<id>/`. Its title and subtitle are `tools.<id>` and
 * `tools.<id>.subtitle` in the tools dictionaries; its card picture is drawn by ToolPreview.svelte.
 * `model` tools share ModelTool.svelte; a `page` tool brings its own component, which receives
 * `{ id }`. Playwright reads this file too: nothing here may reach a Vite virtual module, not even
 * through `import()` (utils/__tests__/e2e-imports-loadable.test.ts).
 */
export type ToolEntry = {
  id: string;
  topic: Topic;
  /** `before`: the batch that dates the page while the `tools` switch is off, which shows the calculator it replaced. */
  dated: { updated: string; before?: ReviewBatch };
} & (
  | { kind: 'model' }
  | { kind: 'page'; page: () => Promise<{ default: Component<{ id: string }> }> }
);

export const TOOLS: readonly ToolEntry[] = [
  { id: 'simply-supported-beam', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-1' }, page: () => import('./studio/span/SpanStudio.svelte') },
  { id: 'cantilever-beam', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-1' }, page: () => import('./studio/span/SpanStudio.svelte') },
  { id: 'continuous-beam', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-2' }, page: () => import('./studio/beam/BeamStudio.svelte') },
  { id: 'three-support-beam', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28' }, page: () => import('./studio/beam/BeamStudio.svelte') },
  { id: 'arch', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28' }, page: () => import('./studio/arch/ArchStudio.svelte') },
  { id: 'influence-line', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-2' }, page: () => import('./studio/influence/InfluenceStudio.svelte') },
  { id: 'portal-frame', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-2' }, page: () => import('./studio/portal/PortalStudio.svelte') },
  { id: 'truss-2d', topic: 'beams', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-2' }, page: () => import('./studio/truss/TrussStudio.svelte') },
  { id: 'beam-frame', topic: 'beams', kind: 'model', dated: { updated: '2026-11-11' } },
  { id: 'column-buckling', topic: 'stability', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-1' }, page: () => import('./studio/column/BucklingStudio.svelte') },
  { id: 'beam-natural-frequency', topic: 'stability', kind: 'page', dated: { updated: '2026-12-28', before: 'tools-batch-2' }, page: () => import('./studio/vibration/VibrationStudio.svelte') },
  { id: 'tower', topic: 'stability', kind: 'model', dated: { updated: '2026-11-11' } },
  { id: 'earthquake-frame', topic: 'stability', kind: 'model', dated: { updated: '2026-11-11' } },
  { id: 'mohr-2d', topic: 'stresses', kind: 'page', dated: { updated: '2026-11-11' }, page: () => import('./MohrTool.svelte') },
  { id: 'mohr-3d', topic: 'stresses', kind: 'page', dated: { updated: '2026-11-11' }, page: () => import('./MohrTool.svelte') },
  { id: 'rc-beam', topic: 'stresses', kind: 'page', dated: { updated: '2026-12-28' }, page: () => import('./studio/rc/RcBeamStudio.svelte') },
  { id: 'rc-column', topic: 'stresses', kind: 'page', dated: { updated: '2026-12-28' }, page: () => import('./studio/rc/RcColumnStudio.svelte') },
  { id: 'slab-on-columns', topic: 'models', kind: 'model', dated: { updated: '2026-11-11' } },
  { id: 'outrigger', topic: 'models', kind: 'model', dated: { updated: '2026-11-11' } },
];

export const TOOL_ROUTE = '/tools';

export function findTool(path: string): ToolEntry | undefined {
  const route = path.replace(/\/+$/, '');
  return TOOLS.find(tool => route === `${TOOL_ROUTE}/${tool.id}`);
}

export const availableTools = (): readonly ToolEntry[] => TOOLS.filter(tool => publicFeatureEnabled(`/tools/${tool.id}`));

export function toolsIn(topic: Topic): ToolEntry[] {
  return availableTools().filter(tool => tool.topic === topic);
}

export function toolPaths(): string[] {
  return [TOOL_ROUTE, ...TOOLS.map(tool => `${TOOL_ROUTE}/${tool.id}`)];
}

export function toolLastmod(tool: ToolEntry, reviews: { id: string; reviews: { date: string }[] }[]): string {
  const batch = tools() ? undefined : tool.dated.before;
  if (!batch) return tool.dated.updated;
  return reviews.find(b => b.id === batch)!.reviews.map(r => r.date).sort().at(-1)!;
}
