/**
 * Standing pages: kept current rather than dated, rendered by the blog's component under
 * /<locale><path>/, prerendered and listed in the sitemap like the posts.
 */
import { cirsocPage, type StandingPage } from './cirsoc';
import { reliabilityPage } from './reliability';
import { sap2000AlternativePage } from './sap2000-alternative';
import { etabsAlternativePage } from './etabs-alternative';
import { staadProAlternativePage } from './staad-pro-alternative';
import { coveragePage } from './coverage';
import { integrationsPage } from './integrations';
import { learnPage } from './learn';
import { learnSimpleBeamPage } from './learn-simple-beam';
import { learnContinuousBeamPage } from './learn-continuous-beam';
import { learnTrussPage } from './learn-truss';
import { learnPortalFramePage } from './learn-portal-frame';
import { learnSettlementTemperaturePage } from './learn-settlement-temperature';
import { learnInfluenceLinesPage } from './learn-influence-lines';
import { learnSpaceFramePage } from './learn-space-frame';
import { learnVibrationPage } from './learn-vibration';
import { learnSteelShedPage } from './learn-steel-shed';
import { learnConcreteBuildingPage } from './learn-concrete-building';
import { addTranslations } from '../types';
import { changelogPage } from './changelog';
import { termsPage } from './terms';
import { privacyPage } from './privacy';
import { usageDataPage } from './usage-data';

export type { StandingPage };

export const STANDING_PAGES: StandingPage[] = [cirsocPage, reliabilityPage, sap2000AlternativePage, etabsAlternativePage, staadProAlternativePage, coveragePage, integrationsPage, learnPage, learnSimpleBeamPage, learnContinuousBeamPage, learnTrussPage, learnPortalFramePage, learnSettlementTemperaturePage, learnInfluenceLinesPage, learnSpaceFramePage, learnVibrationPage, learnSteelShedPage, learnConcreteBuildingPage, changelogPage, termsPage, privacyPage, usageDataPage];

addTranslations(STANDING_PAGES, (p) => `page-${p.path.slice(1)}`);

export function findStandingPage(path: string): StandingPage | undefined {
  const p = path.replace(/\/$/, '');
  return STANDING_PAGES.find((page) => page.path === p);
}
