// Drawing steps are `optional`: a click that misses a crossing must not trap the reader on the card.

import type { TourStep } from '../../store/tour.svelte';
import { t, tp } from '../../i18n';
import { SHOWN_PRO_EXAMPLES } from '../../pro/example-catalog';
import { buildingUi, type BuildingTool } from '../../store/building-ui.svelte';
import { requestTutorial, menuPath } from '../demo-helpers';
import { PRO, openStage, openProPanel, buildingProgress, hasResults3D } from '../pro-helpers';

const FULL_EXAMPLE_NAME = () => SHOWN_PRO_EXAMPLES.find((e) => e.id === 'pro-rc-party-wall')?.nameKey ?? 'examples.titlePro';

function step(tool: BuildingTool): void {
  openProPanel('building');
  buildingUi.tool = tool;
}

function press(selector: string): void {
  (document.querySelector(selector) as HTMLElement | null)?.click();
}

function drawStep(id: string, tool: BuildingTool, testid: string, done: () => boolean, modeKey?: string): TourStep {
  return {
    id,
    target: `[data-testid="${testid}"]`,
    title: t(`demo.proBuilding.${id}Title`),
    description: modeKey ? tp(`demo.proBuilding.${id}Desc`, { mode: t(modeKey) }) : t(`demo.proBuilding.${id}Desc`),
    position: 'right',
    allowInteraction: true,
    overlayOpacity: 0.2,
    onEnter: () => step(tool),
    waitFor: done,
    autoAdvance: true,
    optional: true,
  };
}

export function buildProBuilding(): TourStep[] {
  return [
    {
      id: 'welcome',
      target: 'none',
      title: t('demo.proBuilding.welcomeTitle'),
      description: t('demo.proBuilding.welcomeDesc'),
      position: 'center',
      onEnter: () => openStage('model'),
    },
    {
      id: 'open',
      target: PRO.menu('moreTools'),
      title: t('demo.proBuilding.openTitle'),
      description: t('demo.proBuilding.openDesc'),
      position: 'bottom',
      onExit: () => step('site'),
    },
    {
      id: 'steps',
      target: PRO.buildingSteps,
      title: t('demo.proBuilding.stepsTitle'),
      description: t('demo.proBuilding.stepsDesc'),
      position: 'right',
      onEnter: () => step('site'),
    },
    {
      id: 'site',
      target: '[data-testid="building-site"]',
      title: t('demo.proBuilding.siteTitle'),
      description: t('demo.proBuilding.siteDesc'),
      position: 'right',
      allowInteraction: true,
      onEnter: () => step('site'),
    },
    {
      id: 'storeys',
      target: '.gr-wrap:has([data-testid="grid-heights"])',
      title: t('demo.proBuilding.storeysTitle'),
      description: tp('demo.proBuilding.storeysDesc', { button: t('grid.generate') }),
      position: 'right',
      allowInteraction: true,
      onEnter: () => step('storeys'),
      waitFor: () => buildingProgress().storeys,
      autoAdvance: true,
      actionButton: { label: t('demo.proBuilding.storeysAction'), action: () => press('[data-testid="grid-generate-levels"]') },
    },
    {
      id: 'axes',
      target: '[data-testid="storey-axes"]',
      title: t('demo.proBuilding.axesTitle'),
      description: tp('demo.proBuilding.axesDesc', { button: t('grid.generate') }),
      position: 'right',
      allowInteraction: true,
      onEnter: () => step('storeys'),
      waitFor: () => buildingProgress().axes,
      autoAdvance: true,
      actionButton: {
        label: t('demo.proBuilding.axesAction'),
        action: () => { press('[data-testid="grid-generate-x"]'); press('[data-testid="grid-generate-y"]'); },
      },
    },
    drawStep('columns', 'columns', 'building-columns-draw', () => buildingProgress().columns, 'planDraw.mode.point'),
    drawStep('beams', 'beams', 'building-beams-draw', () => buildingProgress().beams, 'planDraw.mode.axis'),
    drawStep('slabs', 'slabs', 'building-slabs-draw', () => buildingProgress().slabs),
    {
      id: 'stairs',
      target: PRO.buildingTab('stairs'),
      title: t('demo.proBuilding.stairsTitle'),
      description: t('demo.proBuilding.stairsDesc'),
      position: 'right',
      onEnter: () => step('stairs'),
    },
    {
      id: 'review',
      target: PRO.buildingTab('review'),
      title: t('demo.proBuilding.reviewTitle'),
      description: t('demo.proBuilding.reviewDesc'),
      position: 'right',
      allowInteraction: true,
      onEnter: () => step('review'),
    },
    {
      id: 'solve',
      target: '[data-testid="pr-solve-go"]',
      title: t('demo.proBuilding.solveTitle'),
      description: t('demo.proBuilding.solveDesc'),
      position: 'left',
      allowInteraction: true,
      waitFor: hasResults3D,
      autoAdvance: true,
      optional: true,
      skip: () => !buildingProgress().columns,
    },
    {
      id: 'done',
      target: 'none',
      title: t('demo.proBuilding.doneTitle'),
      description: tp('demo.proBuilding.doneDesc', { path: `${menuPath('appShell.file', 'appShell.openExample', 'examples.titlePro')} → ${t(FULL_EXAMPLE_NAME())}` }),
      position: 'center',
      multiAction: [
        { label: t('demo.proLoads.title'), action: () => requestTutorial('pro-loads'), advanceAfter: false },
        { label: t('demo.proAnalysis.title'), action: () => requestTutorial('pro-analysis'), advanceAfter: false },
      ],
    },
  ];
}
