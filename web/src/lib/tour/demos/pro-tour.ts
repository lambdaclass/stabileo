import type { TourStep } from '../../store/tour.svelte';
import { t, tp } from '../../i18n';
import { uiStore, resultsStore } from '../../store';
import { requestTutorial, UI_NAMES } from '../demo-helpers';
import { PRO, openStage, runCommand, loadProExampleById, hasResults3D } from '../pro-helpers';

export const PRO_TOUR_EXAMPLE = 'pro-simple-shed';

export function buildProTour(): TourStep[] {
  return [
    {
      id: 'welcome',
      target: 'none',
      title: t('demo.proTour.welcomeTitle'),
      description: t('demo.proTour.welcomeDesc'),
      position: 'center',
      onEnter: () => { void loadProExampleById(PRO_TOUR_EXAMPLE); },
    },
    {
      id: 'stages',
      target: PRO.stages,
      title: t('demo.proTour.stagesTitle'),
      description: tp('demo.proTour.stagesDesc', UI_NAMES()),
      position: 'bottom',
      onEnter: () => openStage('model'),
    },
    {
      id: 'panel',
      target: PRO.panel,
      title: t('demo.proTour.panelTitle'),
      description: t('demo.proTour.panelDesc'),
      position: 'right',
      allowInteraction: true,
      onEnter: () => { openStage('model'); runCommand('elements'); },
    },
    {
      id: 'modellers',
      target: PRO.menu('moreTools'),
      title: t('demo.proTour.modellersTitle'),
      description: t('demo.proTour.modellersDesc'),
      position: 'bottom',
      onEnter: () => openStage('model'),
    },
    {
      id: 'loads',
      target: PRO.cmd('loads'),
      title: t('demo.proTour.loadsTitle'),
      description: tp('demo.proTour.loadsDesc', { button: t('autoLoad.autoGenBtn') }),
      position: 'bottom',
      allowInteraction: true,
      onEnter: () => { openStage('model'); runCommand('loads'); },
    },
    {
      id: 'analyse',
      target: PRO.stage('analyse'),
      title: t('ribbon.tabAnalyse'),
      description: t('demo.proTour.analyseDesc'),
      position: 'bottom',
      onEnter: () => openStage('analyse'),
    },
    {
      id: 'solve',
      target: PRO.cmd('solve'),
      title: t('demo.proTour.solveTitle'),
      description: t('demo.proTour.solveDesc'),
      position: 'bottom',
      allowInteraction: true,
      waitFor: hasResults3D,
      autoAdvance: true,
      actionButton: { label: t('demo.action.solve'), action: () => runCommand('solve') },
      onEnter: () => openStage('analyse'),
    },
    {
      id: 'results',
      target: '[data-group="diagrams"]',
      title: t('demo.proTour.resultsTitle'),
      description: t('demo.proTour.resultsDesc'),
      position: 'bottom',
      allowInteraction: true,
      onEnter: () => { openStage('analyse'); resultsStore.diagramType = 'deformed'; },
    },
    ...(uiStore.designInPro ? [{
      id: 'design',
      target: PRO.stage('design'),
      title: t('demo.proTour.designTitle'),
      description: t('demo.proTour.designDesc'),
      position: 'bottom' as const,
    }] : []),
    {
      id: 'search',
      target: PRO.search,
      title: t('demo.proTour.searchTitle'),
      description: t('demo.proTour.searchDesc'),
      position: 'left',
    },
    {
      id: 'back',
      target: '[data-tour="mode-toggle"]',
      title: t('demo.proTour.backTitle'),
      description: t('demo.proTour.backDesc'),
      position: 'right',
    },
    {
      id: 'done',
      target: 'none',
      title: t('demo.proTour.doneTitle'),
      description: t('demo.proTour.doneDesc'),
      position: 'center',
      multiAction: [
        { label: t('demo.proBuilding.title'), action: () => requestTutorial('pro-building'), advanceAfter: false },
        { label: t('demo.proLoads.title'), action: () => requestTutorial('pro-loads'), advanceAfter: false },
      ],
    },
  ];
}
