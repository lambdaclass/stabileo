import type { Component } from 'svelte';
import { i18n, registerFeatureDictionaries } from '../i18n/store.svelte';
import { uiStore } from '../store/ui.svelte';
import { SWITCH_WORKSPACE_EVENT } from '../tool-keys';
import type { Workspace } from '../store/workspace-switch';

export type BuildingMode = 'bim' | 'works';
export const BUILDING_MODES: readonly BuildingMode[] = ['bim', 'works'];

let current = $state<BuildingMode | null>(null);
let loading = $state<BuildingMode | null>(null);
let failed = $state(false);

const dictionaries = import.meta.glob<{ default: Record<string, string> }>('./i18n/*.ts');
const registered = new Set<string>();
async function loadTexts(locale: string): Promise<void> {
  if (registered.has(locale)) return;
  const load = dictionaries[`./i18n/${locale}.ts`];
  if (!load) return;
  const { default: texts } = await load();
  registerFeatureDictionaries({ [locale]: texts });
  registered.add(locale);
}
export const ensureBuildingTexts = (locale: string = i18n.locale): Promise<unknown> => Promise.all([loadTexts('en'), loadTexts(locale)]);

const VIEWS: Record<BuildingMode, () => Promise<{ default: Component }>> = {
  bim: () => import('../../components/building/bim/BimWorkspace.svelte') as Promise<{ default: Component }>,
  works: () => import('../../components/building/works/WorksWorkspace.svelte') as Promise<{ default: Component }>,
};
let views = $state.raw<Partial<Record<BuildingMode, Component>>>({});

/** The two modes that work on the building itself, over the same project as PRO. */
export const buildingMode = {
  get current() { return current; },
  get loading() { return loading; },
  get failed() { return failed; },
  get view(): Component | undefined { return current ? views[current] : undefined; },
  async enter(mode: BuildingMode): Promise<void> {
    if (current === mode || loading === mode) return;
    loading = mode; failed = false;
    try {
      const [view] = await Promise.all([views[mode] ? { default: views[mode]! } : VIEWS[mode](), ensureBuildingTexts()]);
      views = { ...views, [mode]: view.default };
      if (uiStore.appMode !== 'pro') window.dispatchEvent(new CustomEvent<Workspace>(SWITCH_WORKSPACE_EVENT, { detail: 'pro' }));
      if (uiStore.appMode === 'pro') current = mode;
    } catch { failed = true; } finally { loading = null; }
  },
  leave(to: Workspace = 'pro'): void {
    current = null;
    if (to !== 'pro') window.dispatchEvent(new CustomEvent<Workspace>(SWITCH_WORKSPACE_EVENT, { detail: to }));
  },
};
