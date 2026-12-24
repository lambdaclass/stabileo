import type { TourStep } from '../../store/tour.svelte';
import { t, tp } from '../../i18n';
import { resultsStore } from '../../store';
import { requestTutorial, UI_NAMES } from '../demo-helpers';
import { PRO, openStage, runCommand, openProPanel, loadProExampleById, hasResults3D } from '../pro-helpers';
import { PRO_TOUR_EXAMPLE } from './pro-tour';

export function buildProAnalysis(): TourStep[] {
  return [
    {
      id: 'welcome',
      target: 'none',
      title: t('demo.proAnalysis.welcomeTitle'),
      description: t('demo.proAnalysis.welcomeDesc'),
      position: 'center',
      onEnter: () => { void loadProExampleById(PRO_TOUR_EXAMPLE); },
    },
    {
      id: 'stage',
      target: PRO.stage('analyse'),
      title: tp('demo.proAnalysis.stageTitle', UI_NAMES()),
      description: t('demo.proAnalysis.stageDesc'),
      position: 'bottom',
      onEnter: () => openStage('analyse'),
    },
    {
      id: 'solve',
      target: PRO.cmd('solve'),
      title: t('demo.proAnalysis.solveTitle'),
      description: t('demo.proAnalysis.solveDesc'),
      position: 'bottom',
      allowInteraction: true,
      waitFor: hasResults3D,
      autoAdvance: true,
      actionButton: { label: t('demo.action.solve'), action: () => runCommand('solve') },
      onEnter: () => openStage('analyse'),
    },
    {
      id: 'diagnostics',
      target: PRO.panel,
      title: t('demo.proAnalysis.diagnosticsTitle'),
      description: t('demo.proAnalysis.diagnosticsDesc'),
      position: 'right',
      allowInteraction: true,
      onEnter: () => { openStage('analyse'); runCommand('diagnostics'); },
    },
    {
      id: 'diagrams',
      target: '[data-group="diagrams"]',
      title: t('demo.proAnalysis.diagramsTitle'),
      description: t('demo.proAnalysis.diagramsDesc'),
      position: 'bottom',
      allowInteraction: true,
      onEnter: () => { openStage('analyse'); resultsStore.diagramType = 'deformed'; },
    },
    {
      id: 'tables',
      target: PRO.panel,
      title: t('demo.proAnalysis.tablesTitle'),
      description: t('demo.proAnalysis.tablesDesc'),
      position: 'right',
      allowInteraction: true,
      onEnter: () => openProPanel('results'),
    },
    {
      id: 'studies',
      target: '[data-group="advancedAnalysis"]',
      title: t('demo.proAnalysis.studiesTitle'),
      description: t('demo.proAnalysis.studiesDesc'),
      position: 'bottom',
      onEnter: () => openStage('analyse'),
    },
    {
      id: 'export',
      target: PRO.menu('export'),
      title: t('demo.proAnalysis.exportTitle'),
      description: t('demo.proAnalysis.exportDesc'),
      position: 'bottom',
      onEnter: () => openStage('analyse'),
    },
    {
      id: 'done',
      target: 'none',
      title: t('demo.proAnalysis.doneTitle'),
      description: tp('demo.proAnalysis.doneDesc', { next: t('demo.proBuilding.title') }),
      position: 'center',
      multiAction: [
        { label: t('demo.proBuilding.title'), action: () => requestTutorial('pro-building'), advanceAfter: false },
      ],
    },
  ];
}
