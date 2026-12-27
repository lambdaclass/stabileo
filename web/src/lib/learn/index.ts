/**
 * The workbook's models (`/learn`), kept as model code. `learn-start-*` are the empty projects its
 * exercises begin from: materials, load combinations and codes otherwise follow the reader's
 * country, and the printed results would not be theirs. They are opened by address, so they stay
 * out of the example galleries.
 */
import { t } from '../i18n';
import { DEFAULT_CASE_NAME_KEYS } from '../model/default-loads';
import { modelStore } from '../store/model.svelte';
import { fitRequest } from '../store/fit-request.svelte';
import { resultsStore } from '../store/results.svelte';
import { tabManager } from '../store/tabs.svelte';
import { uiStore } from '../store/ui.svelte';
import { setLoadCasesEnabled } from '../actions/load-cases';
import { openModelCode } from '../model/code/open';
import { examplesUi, type ExampleShelf } from '../store/examples-ui.svelte';

/** `cases`: the exercise reads its results by load case, which Basic shows once asked to. */
type LearnModel = { workspace: ExampleShelf; cases?: true; code: () => Promise<{ default: string }> };

export const LEARN_MODELS = {
  'learn-start-plane': { workspace: 'plane', code: () => import('./models/start-basic.stabileo.txt?raw') },
  'learn-start-space': { workspace: 'space', code: () => import('./models/start-basic.stabileo.txt?raw') },
  'learn-start-pro': { workspace: 'pro', code: () => import('./models/start-pro.stabileo.txt?raw') },
  'learn-simple-beam': { workspace: 'plane', code: () => import('./models/simple-beam.stabileo.txt?raw') },
  'learn-continuous-beam': { workspace: 'plane', cases: true, code: () => import('./models/continuous-beam.stabileo.txt?raw') },
  'learn-truss': { workspace: 'plane', code: () => import('./models/truss.stabileo.txt?raw') },
  'learn-portal-frame': { workspace: 'plane', code: () => import('./models/portal-frame.stabileo.txt?raw') },
  'learn-settlement-temperature': { workspace: 'plane', code: () => import('./models/settlement-temperature.stabileo.txt?raw') },
  'learn-influence-lines': { workspace: 'plane', code: () => import('./models/influence-lines.stabileo.txt?raw') },
  'learn-space-frame': { workspace: 'space', code: () => import('./models/space-frame.stabileo.txt?raw') },
  'learn-vibration': { workspace: 'plane', code: () => import('./models/vibration.stabileo.txt?raw') },
  'learn-steel-shed': { workspace: 'pro', code: () => import('./models/steel-shed.stabileo.txt?raw') },
  'learn-concrete-building': { workspace: 'pro', code: () => import('./models/concrete-building.stabileo.txt?raw') },
} satisfies Record<string, LearnModel>;

export type LearnModelId = keyof typeof LEARN_MODELS;

export function isLearnModelId(id: string): id is LearnModelId {
  return Object.hasOwn(LEARN_MODELS, id);
}

export async function learnModelCode(id: LearnModelId): Promise<string> {
  return (await LEARN_MODELS[id].code()).default;
}

const MODE = { plane: '2d', space: '3d', pro: 'pro' } as const;

export async function loadLearnModel(id: LearnModelId): Promise<boolean> {
  const code = await learnModelCode(id);
  const { workspace, cases }: LearnModel = LEARN_MODELS[id];
  if (uiStore.analysisMode !== MODE[workspace]) uiStore.analysisMode = MODE[workspace];
  modelStore.batch(() => {
    openModelCode(id, code);
    for (const c of modelStore.loadCases) {
      const key = c.type && (DEFAULT_CASE_NAME_KEYS as Partial<Record<string, string>>)[c.type];
      if (key) modelStore.updateLoadCase(c.id, t(key));
    }
  });
  if (workspace !== 'plane') uiStore.useNative3DPresentation();
  if (workspace !== 'pro') setLoadCasesEnabled(cases ?? false);
  examplesUi.dismissStart(tabManager.activeTabId);
  tabManager.syncActiveTabName();
  resultsStore.clear();
  resultsStore.forgetView();
  resultsStore.clear3D();
  fitRequest.afterLoad();
  return true;
}
