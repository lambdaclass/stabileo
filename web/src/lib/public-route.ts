/**
 * Which kind of page an address is: the application, the blog (and the standing pages), or the
 * landing. main.ts reads it to mount the application directly on an app route, and Root.svelte to
 * render the public pages without it, so both decide the same way.
 */
import { parsePublicPath, publicHref } from './i18n/public-routes';
import { isResearchRoute } from './i18n/research-path';
import { isStandingPagePath } from './blog/pages/paths';
import { publicFeatureEnabled, PUBLIC_POLICY_AVAILABLE } from './features';
import { isMainToolPath } from './main-tool-routes';
import { movedRoute } from './legacy-routes';
import { isGameRoute } from './game-routes';

/**
 * The fragments `utils/url-sharing.ts` restores a model from (`CODE_HASH` is '#code='; not
 * imported, so the public pages do not load the compression code it brings).
 */
const SHARED_MODEL = /^#(data=|embed=|code=|ded=)/;

export type RouteKind = 'app' | 'blog' | 'research' | 'paper' | 'tools' | 'examples' | 'game' | 'register' | 'map' | 'prices' | 'download' | 'landing';

/** `/app` and everything under it: the application's own addresses. */
export function isAppPath(pathname: string): boolean {
  return pathname === '/app' || pathname.startsWith('/app/');
}

/** `/research` and its papers: Stabileo Research, rendered without the application. */
export { isResearchRoute as isResearchPath };

/** `/paper`: the JAIE 2026 paper in full. */
export function isPaperPath(path: string): boolean {
  return path === '/paper' || path === '/paper/';
}

/** `/games` and each game under it; a game loads the engine but not the application. */
export function isGamePath(path: string): boolean {
  return isGameRoute(path);
}

export function isRegisterPath(path: string): boolean {
  return path === '/register' || path === '/register/';
}

/** `/map`: where the registered accounts are from. */
export function isMapPath(path: string): boolean {
  return path === '/map' || path === '/map/';
}

export function isPricesPath(path: string): boolean {
  return path === '/prices' || path === '/prices/';
}

export function isDownloadPath(path: string): boolean {
  return path === '/download' || path === '/download/';
}

/** The landing's old pricing anchor (`/es/#pricing`), now the page `/es/prices/`; the query string is kept. */
export function restorePricingAnchor(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = location): boolean {
  if (loc.hash !== '#pricing') return false;
  const { locale, path } = parsePublicPath(loc.pathname);
  if ((path.replace(/\/+$/, '') || '/') !== '/') return false;
  history.replaceState(history.state, '', publicHref('/prices', locale ?? 'en') + loc.search);
  return true;
}

/** `/demo`: the application, on its demo model. */
export function isDemoPath(pathname: string): boolean {
  return pathname === '/demo' || pathname === '/demo/';
}

export function routeKind(loc: Pick<Location, 'pathname' | 'search' | 'hash'> = location): { kind: RouteKind; path: string } {
  const parsed = parsePublicPath(loc.pathname).path;
  const path = PUBLIC_POLICY_AVAILABLE ? (__PUBLIC_FEATURES__.tools || __PUBLIC_FEATURES__.diagramGame ? movedRoute(parsed) : null) ?? (parsed.replace(/\/+$/, '') || '/') : parsed;
  const params = new URLSearchParams(loc.search);
  const p = loc.pathname;
  if (params.has('embed') || isAppPath(p) || isDemoPath(p) || SHARED_MODEL.test(loc.hash)) return { kind: 'app', path };
  // A shared model (`/#data=…`, `#embed=…`, `#code=…`) is the application's to restore
  // (`loadFromURLHash`): it used to be mounted behind the landing and read the fragment.
  if (PUBLIC_POLICY_AVAILABLE && !publicFeatureEnabled(path)) return { kind: 'landing', path };
  if (path === '/blog' || path.startsWith('/blog/') || isStandingPagePath(path)) return { kind: 'blog', path };
  const top = path.split('/')[1];
  if (top === 'tools' || top === 'examples') return { kind: top === 'tools' && !PUBLIC_POLICY_AVAILABLE && !/^\/tools\/?$/.test(path) && !isMainToolPath(path) ? 'landing' : top, path };
  if (__PUBLIC_FEATURES__.diagramGame && isGamePath(path)) return { kind: 'game', path };
  if (isResearchRoute(path)) return { kind: 'research', path };
  if (isPaperPath(path)) return { kind: 'paper', path };
  if (__PUBLIC_FEATURES__.accounts && isRegisterPath(path)) return { kind: 'register', path };
  if (__PUBLIC_FEATURES__.accounts && isMapPath(path)) return { kind: 'map', path };
  if (isPricesPath(path)) return { kind: 'prices', path };
  if (isDownloadPath(path)) return { kind: 'download', path };
  return { kind: 'landing', path };
}

/**
 * A path 404.html handed over (`/?route=/es/blog/x`), restored before anything reads the route.
 *
 * Restored through the URL builder, not verbatim. 404.html hands the path over exactly as it was
 * typed or shared, and putting that straight back in the address bar reinstates whatever shape it
 * had, including the unslashed form the site no longer publishes: a reader arriving on an old link
 * would then be looking at an address that disagrees with the page's own canonical. 404.html keeps
 * the fragment out of `route` (a shared model's `#data=` is too long for the host's request line),
 * so it is still on this address and goes back after the path.
 */
export function restoreRedirectedRoute(): void {
  const redirectedRoute = new URLSearchParams(location.search).get('route');
  if (!redirectedRoute) return;
  const { locale, path } = parsePublicPath(redirectedRoute.split('?')[0]);
  const normalised = locale ? publicHref(path, locale) : redirectedRoute;
  history.replaceState(null, '', normalised + (redirectedRoute.includes('#') ? '' : location.hash));
}
