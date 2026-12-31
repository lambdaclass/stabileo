import type { Component } from 'svelte';
import { routeKind } from './public-route';
import { parsePublicPath } from './i18n/public-routes';
import { publicI18n } from './i18n/store.svelte';

type Page = Component<{ path: string }>;
const pending = new Map<string, Promise<Page | null>>();

/** Shared by hover, idle warming and both routers. Failed requests can be retried. */
export function loadPublicPage(path: string): Promise<Page | null> {
  const url = new URL(path, 'https://stabileo.com');
  const route = routeKind(url);
  const key = route.path;
  if (!pending.has(key)) {
    const loading = route.kind === 'research'
      ? import('../components/research/load-page').then(m => m.loadResearchPage(key))
      : route.kind === 'examples'
        ? import('../components/examples/load-page').then(m => m.loadExamplesPage())
      : route.kind === 'tools'
        ? import('../components/tools/load-page').then(m => m.loadToolsPage(key))
        : __PUBLIC_FEATURES__.diagramGame && route.kind === 'game'
          ? import('../components/games/load-page').then(m => m.loadGamesPage(key))
        : route.kind === 'blog'
          ? import('../components/blog/BlogPage.svelte').then(m => m.default)
        : route.kind === 'paper'
          ? import('../components/paper/PaperPage.svelte').then(m => m.default)
        : route.kind === 'prices'
          ? import('../components/landing/PricesPage.svelte').then(m => m.default as unknown as Page)
        : __PUBLIC_FEATURES__.accounts && route.kind === 'map'
          ? import('../components/landing/community/MapPage.svelte').then(m => m.default as unknown as Page)
        : __PUBLIC_FEATURES__.accounts && route.kind === 'register'
          ? import('../components/register/RegisterPage.svelte').then(m => m.default as unknown as Page)
        : route.kind === 'landing'
          ? import('../components/LandingPage.svelte').then(m => m.default as unknown as Page)
          : Promise.resolve(null);
    pending.set(key, loading.catch(error => { pending.delete(key); throw error; }));
  }
  const page = pending.get(key)!;
  if (route.kind !== 'blog') return page;
  const locale = parsePublicPath(url.pathname).locale ?? publicI18n.locale;
  return page.then(async (loaded) => {
    await (await import('./blog/translations.svelte')).ensureBlogLocale(locale).catch((error) => {
      console.warn(`blog: the ${locale} translations did not load; showing English until they do`, error);
    });
    return loaded;
  });
}

export function saveData() {
  return typeof navigator !== 'undefined' && (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
}
export function prefetchPublicPage(path: string) {
  if (!saveData()) void loadPublicPage(path).catch(() => {});
}

/** Svelte action: retains normal anchor semantics and never waits for navigation. */
export function prefetchPublicLink(node: HTMLAnchorElement, path: string) {
  const warm = () => prefetchPublicPage(path);
  const events = ['pointerenter', 'focus', 'touchstart'] as const;
  for (const event of events) node.addEventListener(event, warm, { passive: true });
  return {
    update(next: string) { path = next; },
    destroy() { for (const event of events) node.removeEventListener(event, warm); },
  };
}

export function idlePrefetchPublicPages() {
  if (typeof window === 'undefined' || saveData()) return;
  const warm = () => { prefetchPublicPage('/research'); prefetchPublicPage('/tools'); };
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(warm);
    return () => window.cancelIdleCallback?.(id);
  }
  const id = window.setTimeout(warm, 1500);
  return () => window.clearTimeout(id);
}

/**
 * Run after Svelte's DOM commit. Public pages scroll inside .landing. Also retires the prerendered
 * copy, which stays on screen (and #app hidden, index.html) until the route's page has rendered.
 */
export function resetPublicScroll(hash = '') {
  retirePrerender()(hash);
}

/** Removes the prerendered copy now; the returned function restores its scroll and focus once the page has rendered. */
export function retirePrerender() {
  const prerender = document.getElementById('prerender');
  const readTop = prerender?.querySelector<HTMLElement>('.landing')?.scrollTop ?? 0;
  const focused = prerender?.contains(document.activeElement) ? document.activeElement?.id : '';
  prerender?.remove();
  return (hash = '') => restorePublicScroll(hash, readTop, focused);
}

function restorePublicScroll(hash: string, readTop: number, focused: string | undefined) {
  const root = document.querySelector<HTMLElement>('.landing');
  root?.scrollTo({ top: hash ? 0 : readTop, left: 0, behavior: 'instant' });
  if (focused) document.getElementById(focused)?.focus({ preventScroll: true });
  if (hash) {
    let id = hash.slice(1);
    try { id = decodeURIComponent(id); } catch { /* Treat malformed escapes literally. */ }
    const target = document.getElementById(id);
    if (target && root?.contains(target)) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
      if (!focused) target.focus({ preventScroll: true });
    }
  }
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

/** Prevent native history restoration from overriding the inner-container reset. */
export function manualPublicScrollRestoration() {
  const previous = history.scrollRestoration;
  history.scrollRestoration = 'manual';
  return () => { history.scrollRestoration = previous; };
}
