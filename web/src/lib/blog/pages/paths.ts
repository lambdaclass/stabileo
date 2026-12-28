import { buildFeatures } from '../../../../config/public-features.mjs';

const accountsBuilt = typeof __PUBLIC_FEATURES_COMPILED__ === 'undefined' ? buildFeatures().accounts : __PUBLIC_FEATURES__.accounts;

export const STANDING_PAGE_PATHS: readonly string[] = ['/cirsoc', '/reliability', '/sap2000-alternative', '/etabs-alternative', '/staad-pro-alternative', '/coverage', '/integrations', '/learn', '/learn/simple-beam', '/learn/continuous-beam', '/learn/truss', '/learn/portal-frame', '/learn/settlement-temperature', '/learn/influence-lines', '/learn/space-frame', '/learn/vibration', '/learn/steel-shed', '/learn/concrete-building', '/changelog', ...(accountsBuilt ? ['/terms', '/privacy', '/usage-data'] : [])];

export function isStandingPagePath(path: string): boolean {
  return STANDING_PAGE_PATHS.includes(path.replace(/\/$/, ''));
}
