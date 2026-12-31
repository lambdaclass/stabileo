/**
 * Standing pages: kept current rather than dated, rendered by the blog's component under
 * /<locale><path>/, prerendered and listed in the sitemap like the posts.
 */
import { cirsocPage, type StandingPage } from './cirsoc';
import { reliabilityPage } from './reliability';
import { sap2000AlternativePage } from './sap2000-alternative';
import { etabsAlternativePage } from './etabs-alternative';
import { staadProAlternativePage } from './staad-pro-alternative';
import { cypecadAlternativePage } from './cypecad-alternative';
import { coveragePage } from './coverage';
import { integrationsPage } from './integrations';
import { addTranslations } from '../types';
import { changelogPage } from './changelog';
import { termsPage } from './terms';
import { privacyPage } from './privacy';
import { usageDataPage } from './usage-data';
import { refundsPage } from './refunds';
import { OFFER_PUBLISHED } from '../../offer/published';

export type { StandingPage };

export const STANDING_PAGES: StandingPage[] = [cirsocPage, reliabilityPage, sap2000AlternativePage, etabsAlternativePage, staadProAlternativePage, cypecadAlternativePage, coveragePage, integrationsPage, changelogPage, termsPage, privacyPage, usageDataPage, ...(OFFER_PUBLISHED ? [refundsPage] : [])];

addTranslations([...STANDING_PAGES, ...(OFFER_PUBLISHED ? [] : [refundsPage])], (p) => `page-${p.path.slice(1)}`);

export function findStandingPage(path: string): StandingPage | undefined {
  const p = path.replace(/\/$/, '');
  return STANDING_PAGES.find((page) => page.path === p);
}
