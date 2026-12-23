import { modelStore, resultsStore, uiStore, tourStore } from '../store';
import { SHOWN_PRO_EXAMPLES } from '../pro/example-catalog';
import { loadProExample } from '../pro/load-pro-example';
import { drawnBuildingKinds } from '../model/building/drawn-kinds';
import { axesOf } from '../model/grid';

export const PRO = {
  ribbon: '[data-testid="pro-ribbon"]',
  stages: '[data-tour="pro-stages"]',
  stage: (id: 'model' | 'analyse' | 'design') => `[data-testid="pr-stage-${id}"]`,
  cmd: (id: string) => `[data-testid="pr-cmd-${id}"]`,
  menu: (id: string) => `[data-testid="pr-more-${id}"]`,
  panel: '[data-testid="pro-panel"]',
  search: '[data-testid="pr-search"]',
  buildingSteps: '[data-tour="building-steps"]',
  buildingTab: (k: string) => `[data-testid="building-tab-${k}"]`,
} as const;

function press(selector: string): void {
  (document.querySelector(selector) as HTMLElement | null)?.click();
}

export function openStage(id: 'model' | 'analyse' | 'design'): void {
  press(PRO.stage(id));
}

export function runCommand(id: string): void {
  press(PRO.cmd(id));
}

export function openProPanel(tab: string): void {
  uiStore.proActiveTab = tab;
  uiStore.proPanelVisible = true;
}

export async function loadProExampleById(id: string): Promise<void> {
  const ex = SHOWN_PRO_EXAMPLES.find((e) => e.id === id);
  if (!ex) return;
  await tourStore.hold(loadProExample(ex));
}

export function hasResults3D(): boolean {
  return resultsStore.results3D !== null;
}

export function buildingProgress(): { storeys: boolean; axes: boolean; columns: boolean; beams: boolean; slabs: boolean; stairs: boolean } {
  void modelStore.modelVersion;
  void modelStore.model.groups;
  const kinds = drawnBuildingKinds();
  const grid = modelStore.grid;
  return {
    storeys: (grid?.levels?.length ?? 0) >= 2,
    axes: axesOf(grid, 'x').length > 0 && axesOf(grid, 'y').length > 0,
    columns: kinds.has('column') || kinds.has('wall'),
    beams: kinds.has('beam'),
    slabs: kinds.has('slab'),
    stairs: kinds.has('stair') || kinds.has('ramp'),
  };
}
