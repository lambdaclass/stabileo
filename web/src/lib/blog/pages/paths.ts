import { buildFeatures } from '../../../../config/public-features.mjs';
import { OFFER_PUBLISHED } from '../../offer/published';

const accountsBuilt = typeof __PUBLIC_FEATURES_COMPILED__ === 'undefined' ? buildFeatures().accounts : __PUBLIC_FEATURES__.accounts;

export const STANDING_PAGE_PATHS: readonly string[] = ['/cirsoc', '/reliability', '/sap2000-alternative', '/etabs-alternative', '/staad-pro-alternative', '/cypecad-alternative', '/coverage', '/integrations', '/changelog', ...(accountsBuilt ? ['/terms', '/privacy', '/usage-data', ...(OFFER_PUBLISHED ? ['/refunds'] : [])] : [])];

export function isStandingPagePath(path: string): boolean {
  return STANDING_PAGE_PATHS.includes(path.replace(/\/$/, ''));
}
