import type { Component } from 'svelte';
import { publicI18n } from '../../lib/i18n/store.svelte';
import { findTool, type ToolEntry } from './registry';
import { STUDIO_IDS } from './studio/titles';

type Detail = Component<{ id: string }>;

/** The route loader resolves these before ToolsPage renders or its scroll resets. */
export const details = new Map<string, Detail>();

export const detailKey = (tool: ToolEntry) => (tool.kind === 'page' ? tool.id : tool.kind);

export async function loadToolDetail(path: string) {
  const tool = findTool(path);
  if (!tool) return;
  const strings = (STUDIO_IDS as readonly string[]).includes(tool.id) ? import('./studio/kit/strings').then(m => m.loadStrings(publicI18n.locale)) : undefined;
  if (details.has(detailKey(tool))) { await strings; return; }
  const page = tool.kind === 'page' ? tool.page()
    : tool.kind === 'calculator' ? import('./CalculatorTool.svelte')
      : tool.kind === 'batch' ? import('./BatchTool.svelte')
        : import('./ModelTool.svelte');
  const [loaded] = await Promise.all([page, strings]);
  details.set(detailKey(tool), loaded.default as unknown as Detail);
}
