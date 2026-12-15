/**
 * The site's sections, in order: the one list every public page's header is built from.
 * `section` items are parts of the landing (scrolled to there, linked to from elsewhere); `page`
 * items are pages of their own.
 */
import { buildFeatures } from '../../../config/public-features.mjs';
import { tools, publicFeatureEnabled, PUBLIC_POLICY_AVAILABLE } from '../../lib/features';

export type NavPage = 'examples' | 'tools' | 'game' | 'research' | 'autoresearch' | 'pricing' | 'blog' | 'download';

export type NavItem =
  | { kind: 'section'; id: string; key: string }
  | { kind: 'page'; id: NavPage; to: string; key: string };

const NAV_ITEMS: NavItem[] = [
  { kind: 'section', id: 'basic', key: 'landing.navProduct' },
  { kind: 'page', id: 'examples', to: '/examples', key: 'landing.navExamples' },
  { kind: 'page', id: 'tools', to: '/tools', key: 'landing.navTools' },
  { kind: 'page', id: 'research', to: '/research', key: 'landing.navResearch' },
  { kind: 'page', id: 'autoresearch', to: '/autoresearch', key: 'landing.navAutoresearch' },
  { kind: 'page', id: 'pricing', to: '/prices', key: 'landing.navPricing' },
  { kind: 'page', id: 'blog', to: '/blog', key: 'landing.navBlog' },
  { kind: 'page', id: 'download', to: '/download', key: 'landing.navDownload' },
];

export const SITE_NAV = PUBLIC_POLICY_AVAILABLE ? NAV_ITEMS.flatMap(item => {
  if (item.id === 'examples' && tools()) return [];
  return item.id === 'tools' && (typeof __PUBLIC_FEATURES_COMPILED__ === 'undefined' ? buildFeatures().diagramGame : __PUBLIC_FEATURES__.diagramGame) ? [item, { kind: 'page', id: 'game', to: '/games', key: 'landing.navGame' } as const] : [item];
}).filter(item => item.kind !== 'page' || publicFeatureEnabled(item.to)) : NAV_ITEMS;

export type NavCurrent = NavPage | null;

const UNDER = ([
  ...SITE_NAV.flatMap((item): Array<[string, NavPage]> => (item.kind === 'page' ? [[item.to, item.id]] : [])),
  ['/paper', 'research'],
  ['/changelog', 'blog'],
] as Array<[string, NavPage]>).sort(([a], [b]) => b.length - a.length);

/** Active public section, including nested articles and tools; the paper sits under research and the changelog under the blog. The longest matching route wins. */
export function currentNav(path: string): NavCurrent {
  for (const [to, id] of UNDER) {
    if (path === to || path.startsWith(to + '/')) return id;
  }
  return null;
}
