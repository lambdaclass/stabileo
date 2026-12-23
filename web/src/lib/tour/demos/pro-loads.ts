// The generator is the Loads panel's own dialog: it is opened and closed with the panel's buttons, never from here.

import type { TourStep } from '../../store/tour.svelte';
import { t, tp } from '../../i18n';
import { requestTutorial } from '../demo-helpers';
import { openStage, runCommand, loadProExampleById } from '../pro-helpers';
import { PRO_TOUR_EXAMPLE } from './pro-tour';

const press = (selector: string) => (document.querySelector(selector) as HTMLElement | null)?.click();
const dialogOpen = () => !!document.querySelector('[data-testid="al-nav-regulations"]');

function openDialog(): void {
  if (dialogOpen()) return;
  openStage('model');
  runCommand('loads');
  requestAnimationFrame(() => press('[data-testid="pro-auto-loads-btn"]'));
}

function section(id: 'regulations' | 'dead' | 'live' | 'wind' | 'seismic' | 'combos', key: string): TourStep {
  return {
    id,
    target: `[data-testid="al-nav-${id}"]`,
    title: t(`demo.proLoads.${key}Title`),
    description: tp(`demo.proLoads.${key}Desc`, { preview: t('autoLoad.preview'), apply: t('autoLoad.apply') }),
    position: 'right',
    allowInteraction: true,
    onEnter: () => {
      openDialog();
      setTimeout(() => press(`[data-testid="al-nav-${id}"]`), 120);
    },
    onEnd: () => press('[data-testid="al-cancel"]'),
  };
}

export function buildProLoads(): TourStep[] {
  return [
    {
      id: 'welcome',
      target: 'none',
      title: t('demo.proLoads.welcomeTitle'),
      description: t('demo.proLoads.welcomeDesc'),
      position: 'center',
      onEnter: () => { void loadProExampleById(PRO_TOUR_EXAMPLE); },
    },
    {
      id: 'cases',
      target: '[data-testid="pro-panel"]',
      title: t('demo.proLoads.casesTitle'),
      description: t('demo.proLoads.casesDesc'),
      position: 'right',
      allowInteraction: true,
      onEnter: () => { press('[data-testid="al-cancel"]'); openStage('model'); runCommand('loads'); },
    },
    {
      id: 'generate',
      target: '[data-testid="pro-auto-loads-btn"]',
      title: t('autoLoad.autoGenBtn'),
      description: t('demo.proLoads.generateDesc'),
      position: 'right',
      onEnter: () => { press('[data-testid="al-cancel"]'); openStage('model'); runCommand('loads'); },
    },
    section('regulations', 'regulations'),
    section('dead', 'dead'),
    section('live', 'live'),
    section('wind', 'wind'),
    section('seismic', 'seismic'),
    section('combos', 'combos'),
    {
      id: 'done',
      target: 'none',
      title: t('demo.proLoads.doneTitle'),
      description: t('demo.proLoads.doneDesc'),
      position: 'center',
      onEnter: () => press('[data-testid="al-cancel"]'),
      multiAction: [
        { label: t('demo.proAnalysis.title'), action: () => requestTutorial('pro-analysis'), advanceAfter: false },
      ],
    },
  ];
}
