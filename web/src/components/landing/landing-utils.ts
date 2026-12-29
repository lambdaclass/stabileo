import { ensurePublicLocale, setPublicLocale, type PublicLocale } from '../../lib/i18n/store.svelte';
import { parsePublicPath } from '../../lib/i18n/public-routes';
import { saveData } from '../../lib/public-navigation';
import { routeKind } from '../../lib/public-route';
import { REPO_URL } from '../../lib/repo-url';
export { REPO_URL };
export const DOCS_HUB_URL = `${REPO_URL}/blob/main/docs/README.md`;
export const QUICK_START_URL = `${REPO_URL}/blob/main/docs/QUICKSTART.md`;
export const AI_WORKFLOW_URL = `${REPO_URL}/blob/main/docs/AI_MODELING_WORKFLOW.md`;
export const SOLVER_REF_URL = `${REPO_URL}/blob/main/docs/SOLVER_REFERENCE.md`;

export function prefetchApp() {
  if (!saveData()) window.dispatchEvent(new Event('stabileo-prefetch-app'));
}

export function enterApp() {
  window.dispatchEvent(new CustomEvent('stabileo-enter-app'));
}

/**
 * Move between the public pages — the landing and the blog — without
 * reloading the document.
 *
 * A plain `<a href="/blog">` would work in production and would be wrong
 * anyway: the site is static, so the browser would fetch /blog, get the 404
 * page, and bounce through `/?route=/blog` with a visible flash. App.svelte
 * listens for this and swaps the page in place.
 */
export function goPublic(path: string) {
  window.dispatchEvent(new CustomEvent('stabileo-navigate', { detail: path }));
}

/**
 * Change language on a public page: set it, then move to the same route under
 * the new prefix.
 *
 * Setting the locale alone would leave a Portuguese page at `/es/blog/x`. The
 * address is the part that gets shared and indexed, so it is the part that has
 * to be right — the rendering follows it, never the other way round.
 */
let localeSwitch = 0;

export async function switchPublicLocale(locale: PublicLocale) {
  const request = ++localeSwitch;
  try {
    const readsBlog = ['blog', 'landing'].includes(routeKind(window.location).kind);
    await Promise.all([ensurePublicLocale(locale), readsBlog ? import('../../lib/blog/translations.svelte').then(m => m.ensureBlogLocale(locale)).catch(() => {}) : undefined]);
  } catch (err) {
    console.warn(`i18n: the ${locale} public entries did not load; staying in the current language`, err);
    return;
  }
  if (request !== localeSwitch) return;
  setPublicLocale(locale);
  goPublic(parsePublicPath(window.location.pathname).path + window.location.search + window.location.hash);
}

/**
 * Scroll to a section.
 *
 * One smooth scroll, which is all this should ever have needed.
 *
 * An earlier version re-asserted the target every 220 ms because clicking
 * "Estado" landed 2,418 px short. That fixed the symptom and felt like a
 * spring: each re-assertion restarted the animation, so the page arrived in
 * visible steps. The cause was elsewhere — the screenshots reserved no height
 * until they decoded, so the target moved while the scroll was travelling.
 * Now they declare their intrinsic size (see Shot.svelte), the page stops
 * growing underneath the scroll, and one call lands.
 */
export function scrollToId(id: string, root?: HTMLElement | null) {
  const el = (root ?? document).querySelector(`#${CSS.escape(id)}`) as HTMLElement | null;
  el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/**
 * Where Stabileo is, off its own site.
 *
 * Declared once so the footer, and anything that comes after it, cannot
 * disagree about an address. External and untrusted in the ordinary sense:
 * every anchor built from these carries `rel="noreferrer"`.
 */
/**
 * The hub the corner button opens: WhatsApp and every account in one place.
 *
 * Kept beside SOCIAL_LINKS rather than inside it — the footer lists the
 * accounts themselves, and a link to the list of them does not belong in the
 * list.
 */
export const LINKTREE_URL = 'https://linktr.ee/stabileo';

/*
 * The accounts themselves now live in `lib/contact/channels`, because the
 * editor's header offers the same five and two copies of a list of handles
 * drift in silence. Re-exported under the name the footer already uses.
 */
export { SOCIAL_LINKS } from '../../lib/contact/channels';
