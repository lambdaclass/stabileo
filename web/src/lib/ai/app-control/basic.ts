import { closeStepViews, openExplainedCatalog } from '../../actions/step-wizards';
import { ADV_FUNCTIONS, advFunction } from '../../advanced/catalog';
import { t, tp } from '../../i18n';
import { getPredefinedTrains } from '../../engine/moving-loads';
import { uiStore } from '../../store';
import { exportRequest } from '../../store/export-request.svelte';
import { runStudy } from '../../store/study-runs';
import { OPEN_PANEL_EVENT, type OpenPanelRequest } from '../../tool-keys';
import { bool, int, oneOf } from '../capabilities/changes/kinds';
import type { AppCommand, CommandEnd } from './types';

export const openBasicPanel = (panel: string, dataTab?: string): void => {
  window.dispatchEvent(new CustomEvent<OpenPanelRequest>(OPEN_PANEL_EVENT, { detail: { panel, toggle: false, ...(dataTab ? { dataTab } : {}) } }));
};

/** The functions of the Advanced panel that answer with numbers; the others open their own panel to be read there. */
const CALCULATES = new Set(['pdelta', 'modal', 'buckling', 'plastic', 'trainLoad']);
const DATA_TABS = ['nodes', 'elements', 'materials', 'sections', 'supports', 'loads'] as const;
const PANELS = ['results', 'selection', 'move', 'settings', 'project'] as const;

async function advanced(id: string, settings: Readonly<Record<string, unknown>>): Promise<CommandEnd> {
  if (id === 'trainLoad' && settings.train !== undefined && !getPredefinedTrains()[settings.train as number]) {
    return { ok: false, error: tp('ai.app.choices', { list: getPredefinedTrains().map((x, i) => `${i}: ${x.name}`).join(', ') }) };
  }
  const fn = advFunction(id);
  if (id === 'steps' || fn?.stepsGroup) {
    openBasicPanel('advanced');
    openExplainedCatalog(fn?.stepsGroup ?? null);
    return { ok: true, stays: true };
  }
  // A step-by-step view takes the place of the Advanced panel, which is what runs the rest.
  closeStepViews();
  openBasicPanel('advanced');
  const end = await runStudy('basic', { ...settings, id });
  return end ? { ...end, stays: end.ok && !CALCULATES.has(id) } : { ok: false, error: t('ai.app.noPanel') };
}

/** The step-by-step topics in words of their own: their titles come with the course's dictionary, which loads with the course. */
const STEP_TOPICS: Readonly<Record<string, string>> = {
  steps: 'the catalogue of methods explained step by step',
  stepsStiffness: 'the stiffness method step by step',
  stepsFlexibility: 'the flexibility method step by step',
  stepsContinuous: 'continuous beams step by step',
  stepsFrames: 'frames step by step',
  stepsTrusses: 'trusses step by step',
  stepsDeformation: 'deflections step by step',
};

function titleOf(f: { id: string; titleKey: string }): string {
  const title = t(f.titleKey);
  return title === f.titleKey ? STEP_TOPICS[f.id] ?? title : title;
}

export function basicCommands(): AppCommand[] {
  const plane = !uiStore.is3DWorkspace;
  return [
    ...ADV_FUNCTIONS.filter((f) => plane || !f.requires.plane).map((f): AppCommand => ({
      id: f.id, label: titleOf(f), says: `${CALCULATES.has(f.id) ? 'run' : 'open'} ${STEP_TOPICS[f.id] ?? titleOf(f)}`, onModel: !!f.requires.model,
      ...(f.id === 'trainLoad' ? { takes: { train: int(`0 to ${getPredefinedTrains().length - 1}: ${getPredefinedTrains().map((x) => x.name).join(', ')}`) } } : {}),
      run: (s) => advanced(f.id, s),
    })),
    {
      id: 'open', label: t('ai.app.open'), says: 'open a panel: a table of the model, or another', takes: { panel: oneOf(...DATA_TABS, ...PANELS) }, needs: ['panel'],
      run: ({ panel }) => {
        if ((DATA_TABS as readonly unknown[]).includes(panel)) openBasicPanel('data', panel as string);
        else openBasicPanel(panel as string);
        return { ok: true, stays: true };
      },
    },
    {
      id: 'export', label: t('ribbon.project'), says: 'the calculation report, the tables of data and results, or the drawings', takes: { what: oneOf('report', 'data', 'drawings') }, needs: ['what'],
      run: ({ what }) => { exportRequest.ask(what as 'report'); openBasicPanel('project'); return { ok: true, stays: true }; },
    },
    { id: 'self_weight', label: t('selfWeight.title'), says: 'count the members\' own weight in the calculation', takes: { on: bool() }, needs: ['on'], run: ({ on }) => { uiStore.includeSelfWeight = on as boolean; return { ok: true }; } },
  ];
}
