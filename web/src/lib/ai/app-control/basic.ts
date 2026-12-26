import { ADV_FUNCTIONS } from '../../advanced/catalog';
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
  openBasicPanel('advanced');
  const end = await runStudy('basic', { ...settings, id });
  return end ? { ...end, stays: end.ok && !CALCULATES.has(id) } : { ok: false, error: t('ai.app.noPanel') };
}

export function basicCommands(): AppCommand[] {
  const plane = !uiStore.is3DWorkspace;
  return [
    ...ADV_FUNCTIONS.filter((f) => plane || !f.requires.plane).map((f): AppCommand => ({
      id: f.id, label: t(f.titleKey), says: `${CALCULATES.has(f.id) ? 'run' : 'open'} ${t(f.titleKey)}`, onModel: !!f.requires.model,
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
