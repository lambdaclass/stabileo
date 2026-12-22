/**
 * demos.ts — the catalogue of guided walkthroughs.
 *
 * # Why a catalogue instead of one tour
 *
 * `/demo` used to be a single fourteen-step walk that tried to cover the whole
 * of Basic at once: load, draw, solve, read results, and the advanced panels.
 * It pointed at eight anchors, six of which live inside the left toolbar — and
 * desktop Basic stopped mounting that toolbar when the ribbon replaced it. Half
 * the tour was aiming at elements that are not on the screen.
 *
 * Rebuilding it as one long walk would repeat the mistake in a different way:
 * a person who wants to know how selection works should not have to sit
 * through drawing a beam to get there. So there are several short ones, each
 * answering a single question, and a menu to pick from.
 *
 * # What belongs in one
 *
 * One question, and short enough that a reader finishes it. The estimate in
 * `seconds` is shown in the menu for exactly that reason — nobody should start
 * a ninety-second walkthrough thinking it is a tooltip.
 */

import type { TourStep } from '../store/tour.svelte';
import { tourStore } from '../store/tour.svelte';
import { modelStore } from '../store';
import { t, tp } from '../i18n';
import { tutorialProgress } from './progress.svelte';
import { requestTutorial } from './demo-helpers';
import { tutorialEvents } from './tutorial-events';

export type DemoGroup = 'start' | 'basics' | 'advanced' | 'pro';
export type DemoTab = 'basic' | 'pro';
export type DemoMode = 'basico' | 'pro' | 'here';

export interface Demo {
  id: string;
  /** Menu label and one-line description. */
  titleKey: string;
  descKey: string;
  group: DemoGroup;
  mode: DemoMode;
  desktopOnly?: boolean;
  /** Draws on whatever model is open instead of loading one, so it needs an empty tab. */
  startsEmpty?: boolean;
  /**
   * Roughly how long it takes, shown in the menu.
   *
   * Measured rather than guessed: the words in each card at 2.6 per second —
   * slower than prose, because a reader is also looking at what the card
   * points at — plus a click per step and the time each interaction actually
   * takes. The first set of these numbers was invented and was out by about
   * half, which is the kind of promise that makes the next number worthless.
   */
  seconds: number;
  build: () => TourStep[];
}

/*
 * Built lazily, one import per demo file.
 *
 * The step lists reference the stores and i18n at build time, so evaluating
 * all seven at module load would run every `t()` call before the language is
 * settled and would hold every demo's closure alive for the one that runs.
 */
import { buildBasics2D } from './demos/basics-2d';
import { buildBasics3D } from './demos/basics-3d';
import { buildModelling2D } from './demos/modelling-2d';
import { buildNavigation } from './demos/navigation';
import { buildResults } from './demos/results';
import { buildKinematics } from './demos/kinematics';
import { buildSectionAnalysis } from './demos/section-analysis';
import { buildSettings } from './demos/settings';
import { buildWelcome } from './demos/welcome';
import { buildProTour } from './demos/pro-tour';
import { buildProBuilding } from './demos/pro-building';
import { buildProLoads } from './demos/pro-loads';
import { buildProAnalysis } from './demos/pro-analysis';

/** In the order they are best taken: each tab of the menu lists its own in this order, and each one offers the next when it ends. */
export const DEMOS: Demo[] = [
  {
    id: 'welcome',
    titleKey: 'demo.welcome.title',
    descKey: 'demo.welcome.desc',
    group: 'start',
    mode: 'here',
    seconds: 50,
    build: buildWelcome,
  },
  {
    id: 'basics-2d',
    titleKey: 'demo.basics2d.title',
    descKey: 'demo.basics2d.desc',
    group: 'basics',
    mode: 'basico',
    seconds: 80,
    build: buildBasics2D,
  },
  {
    id: 'modelling-2d',
    titleKey: 'demo.modelling.title',
    descKey: 'demo.modelling.desc',
    group: 'basics',
    mode: 'basico',
    seconds: 155,
    build: buildModelling2D,
  },
  {
    id: 'navigation',
    titleKey: 'demo.navigation.title',
    descKey: 'demo.navigation.desc',
    group: 'basics',
    mode: 'basico',
    seconds: 125,
    build: buildNavigation,
  },
  {
    id: 'results',
    titleKey: 'demo.results.title',
    descKey: 'demo.results.desc',
    group: 'basics',
    mode: 'basico',
    seconds: 130,
    build: buildResults,
  },
  {
    id: 'basics-3d',
    titleKey: 'demo.basics3d.title',
    descKey: 'demo.basics3d.desc',
    group: 'basics',
    mode: 'basico',
    seconds: 75,
    build: buildBasics3D,
  },
  {
    id: 'settings',
    titleKey: 'demo.settings.title',
    descKey: 'demo.settings.desc',
    group: 'basics',
    mode: 'basico',
    seconds: 85,
    build: buildSettings,
  },
  {
    id: 'kinematics',
    titleKey: 'demo.kinematics.title',
    descKey: 'demo.kinematics.desc',
    group: 'advanced',
    mode: 'basico',
    seconds: 90,
    build: buildKinematics,
  },
  {
    id: 'section-analysis',
    titleKey: 'demo.section.title',
    descKey: 'demo.section.desc',
    group: 'advanced',
    mode: 'basico',
    seconds: 120,
    build: buildSectionAnalysis,
  },
  {
    id: 'pro-tour',
    titleKey: 'demo.proTour.title',
    descKey: 'demo.proTour.desc',
    group: 'pro',
    mode: 'pro',
    desktopOnly: true,
    seconds: 110,
    build: buildProTour,
  },
  {
    id: 'pro-building',
    titleKey: 'demo.proBuilding.title',
    descKey: 'demo.proBuilding.desc',
    group: 'pro',
    mode: 'pro',
    desktopOnly: true,
    startsEmpty: true,
    seconds: 240,
    build: buildProBuilding,
  },
  {
    id: 'pro-loads',
    titleKey: 'demo.proLoads.title',
    descKey: 'demo.proLoads.desc',
    group: 'pro',
    mode: 'pro',
    desktopOnly: true,
    seconds: 100,
    build: buildProLoads,
  },
  {
    id: 'pro-analysis',
    titleKey: 'demo.proAnalysis.title',
    descKey: 'demo.proAnalysis.desc',
    group: 'pro',
    mode: 'pro',
    desktopOnly: true,
    seconds: 100,
    build: buildProAnalysis,
  },
];

export function menuMinutes(seconds: number): number {
  return Math.max(1, Math.ceil(seconds / 60));
}

export function demoById(id: string): Demo | undefined {
  return DEMOS.find((d) => d.id === id);
}

/** The menu tab a walkthrough is listed under; the welcome sits above both. */
export function demoTab(demo: Demo): DemoTab | null {
  if (demo.group === 'start') return null;
  return demo.group === 'pro' ? 'pro' : 'basic';
}

/** The one to take after `id`, in the same tab. */
export function nextDemo(id: string): Demo | undefined {
  const demo = demoById(id);
  const tab = demo && demoTab(demo);
  if (!tab) return undefined;
  const list = DEMOS.filter((d) => demoTab(d) === tab);
  return list[list.indexOf(demo) + 1];
}

let closedAt = -1;
/** The model's version when a walkthrough was last closed: while it holds, the tab has only what walkthroughs put there. */
export const lastClosedAt = (): number => closedAt;

/**
 * The steps of a walkthrough as it runs: reaching the last card records it as done, and a last
 * card with no choices of its own offers the next walkthrough of its tab.
 */
export function stepsOf(id: string): TourStep[] {
  const demo = demoById(id);
  if (!demo) return [];
  const steps = demo.build();
  const last = steps.at(-1);
  if (!last) return steps;
  let finished = false;
  steps.forEach((step, at) => {
    const end = step.onEnd;
    step.onEnd = () => {
      end?.();
      closedAt = modelStore.modelVersion;
      if (step !== last) tutorialEvents.left(id, at + 1, steps.length);
    };
  });
  const enter = last.onEnter;
  last.onEnter = () => {
    tutorialProgress.markDone(id);
    if (!finished) tutorialEvents.finished(id, demo.group !== 'start');
    finished = true;
    enter?.();
  };
  const next = nextDemo(id);
  if (next && !last.multiAction?.length) {
    last.multiAction = [{ label: tp('demo.menu.nextUp', { name: t(next.titleKey) }), action: () => requestTutorial(next.id), advanceAfter: false }];
  }
  return steps;
}

/** Start a walkthrough by id. Unknown ids are ignored rather than throwing. */
export function startDemo(id: string): void {
  const steps = stepsOf(id);
  if (!steps.length) return;
  tutorialEvents.started(id);
  tourStore.start(steps);
}

/** The demo `/demo` opens with, and the one the menu lists first. */
export const DEFAULT_DEMO = 'basics-2d';
