import { buildFeatures } from '../../../../config/public-features.mjs';

const accountsBuilt = typeof __PUBLIC_FEATURES_COMPILED__ === 'undefined' ? buildFeatures().accounts : __PUBLIC_FEATURES__.accounts;

/** False until /refunds has an approved text among the standing pages. */
export const REFUNDS_PUBLISHED = false;

export const STANDING_PAGE_PATHS: readonly string[] = ['/cirsoc', '/reliability', '/sap2000-alternative', '/etabs-alternative', '/staad-pro-alternative', '/coverage', '/changelog', ...(accountsBuilt ? ['/terms', '/privacy', '/usage-data', ...(REFUNDS_PUBLISHED ? ['/refunds'] : [])] : [])];

export function isStandingPagePath(path: string): boolean {
  return STANDING_PAGE_PATHS.includes(path.replace(/\/$/, ''));
}
