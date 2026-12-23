import { publicFeatures, type PublicFeatures } from './features';
import { EXAMPLE_PATHS } from './public-surface';
import { PUBLIC_LOCALES } from './i18n/offered';

/** Release notes that were blog posts and now live in the changelog. */
export const RETIRED_RELEASE_POSTS: readonly string[] = ['stabileo-0-3-0', 'stabileo-0-5-0', 'stabileo-0-6-0', 'stabileo-0-6-1'].map(slug => `/blog/${slug}`);

/**
 * Routes that moved, old address to new, with the switch that publishes the new one: `/examples/<id>`
 * became the tool with the same id, the diagram game, a single page, moved under the games hub, and
 * the release notes moved from the blog to the changelog. `/examples` itself stays: it lists the
 * models the editor opens.
 */
export const MOVED_ROUTES: readonly (readonly [string, string, 'tools' | 'diagramGame' | null, 'children' | 'exact'])[] = [
  ['/examples', '/tools', 'tools', 'children'],
  ['/diagram-game', '/games/diagram-game', 'diagramGame', 'exact'],
  ...RETIRED_RELEASE_POSTS.map(path => [path, '/changelog', null, 'exact'] as const),
];

/** Every address the site published before it moved, which keeps a page that sends its reader on. */
export const MOVED_PAGES: readonly string[] = [...EXAMPLE_PATHS.filter(path => path !== '/examples'), '/diagram-game', ...RETIRED_RELEASE_POSTS];

export const movedPages = (flags: PublicFeatures = publicFeatures()): readonly string[] => MOVED_PAGES.filter(path => movedRoute(path, flags) !== null);

export function movedRoute(path: string, flags: PublicFeatures = publicFeatures()): string | null {
  const route = path.replace(/\/+$/, '') || '/';
  for (const [from, to, flag, match] of MOVED_ROUTES) {
    if (flag !== null && !flags[flag]) continue;
    if (match === 'exact' && route === from) return to;
    if (match === 'children' && route.startsWith(`${from}/`)) return `${to}${route.slice(from.length)}`;
  }
  return null;
}

/** The address a moved page answers to now, keeping its language prefix, trailing slash, query and fragment. */
export function movedAddress(loc: Pick<Location, 'pathname' | 'search' | 'hash'>): string | null {
  const [, prefix, rest] = loc.pathname.match(/^(\/[a-z]{2})(\/.*)?$/) ?? [];
  const localised = prefix !== undefined && (PUBLIC_LOCALES as readonly string[]).includes(prefix.slice(1));
  const target = movedRoute(localised ? rest ?? '/' : loc.pathname);
  if (target === null) return null;
  const slash = loc.pathname.endsWith('/') ? '/' : '';
  return `${localised ? prefix : ''}${target}${slash}${loc.search}${loc.hash}`;
}

export function restoreMovedRoute(): boolean {
  const next = movedAddress(location);
  if (next === null) return false;
  history.replaceState(history.state, '', next);
  return true;
}
