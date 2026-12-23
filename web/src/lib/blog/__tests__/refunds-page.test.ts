import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.doUnmock('../pages/paths'); vi.unstubAllGlobals(); vi.resetModules(); });

async function site(published: boolean) {
  vi.resetModules();
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, accounts: true });
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} });
  if (published) {
    vi.doMock('../pages/paths', async (original) => {
      const real = await original<typeof import('../pages/paths')>();
      return { ...real, REFUNDS_PUBLISHED: true, isStandingPagePath: (path: string) => path.replace(/\/$/, '') === '/refunds' || real.isStandingPagePath(path) };
    });
  }
  const { render } = await import('svelte/server');
  const { setPublicLocale } = await import('../../i18n/store.svelte');
  setPublicLocale('en');
  const { default: Footer } = await import('../../../components/landing/LandingFooter.svelte');
  const { routeKind } = await import('../../public-route');
  return { footer: render(Footer).body, route: routeKind(new URL('https://stabileo.test/en/refunds/')) };
}

describe('the refund policy page', () => {
  it('is published exactly when it has a text, so an address never opens an empty page', async () => {
    const { REFUNDS_PUBLISHED } = await import('../pages/paths');
    const { findStandingPage } = await import('../pages');
    expect(REFUNDS_PUBLISHED).toBe(findStandingPage('/refunds') !== undefined);
  });

  it('has no route and no footer link while it has no approved text', async () => {
    const { footer, route } = await site(false);
    expect(footer).not.toContain('/refunds');
    expect(route).toEqual({ kind: 'landing', path: '/refunds' });
  });

  it('is reached from the footer, between the terms and the privacy policy, once published', async () => {
    const { footer, route } = await site(true);
    const links = [...footer.matchAll(/href="\/en\/(terms|refunds|privacy)\/"/g)].map(([, path]) => path);
    expect(links).toEqual(['terms', 'refunds', 'privacy']);
    expect(footer).toContain('Refunds');
    expect(route).toEqual({ kind: 'blog', path: '/refunds' });
  });
});
