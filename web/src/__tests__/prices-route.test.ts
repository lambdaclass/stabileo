import { afterEach, expect, it, vi } from 'vitest';
import { routeKind, restorePricingAnchor } from '../lib/public-route';
import { currentNav } from '../components/site/site-nav';

afterEach(() => { vi.unstubAllGlobals(); });

it('serves pricing at /<locale>/prices', () => {
  for (const address of ['https://stabileo.test/es/prices/', 'https://stabileo.test/en/prices', 'https://stabileo.test/prices/']) {
    expect(routeKind(new URL(address))).toEqual({ kind: 'prices', path: '/prices' });
  }
  expect(currentNav('/prices')).toBe('pricing');
});

it('sends the landing\'s old pricing anchor to the page, in its language', () => {
  const replaceState = vi.fn();
  vi.stubGlobal('history', { state: null, replaceState });
  expect(restorePricingAnchor({ pathname: '/pt/', search: '', hash: '#pricing' })).toBe(true);
  expect(replaceState).toHaveBeenCalledWith(null, '', '/pt/prices/');
  expect(restorePricingAnchor({ pathname: '/', search: '', hash: '#pricing' })).toBe(true);
  expect(replaceState).toHaveBeenLastCalledWith(null, '', '/en/prices/');
  for (const loc of [{ pathname: '/es/', search: '', hash: '#basic' }, { pathname: '/es/blog/', search: '', hash: '#pricing' }]) {
    expect(restorePricingAnchor(loc)).toBe(false);
  }
  expect(replaceState).toHaveBeenCalledTimes(2);
});

it('keeps the query string of an old pricing link', () => {
  const replaceState = vi.fn();
  vi.stubGlobal('history', { state: null, replaceState });
  expect(restorePricingAnchor({ pathname: '/es/', search: '?utm_source=mail', hash: '#pricing' })).toBe(true);
  expect(replaceState).toHaveBeenCalledWith(null, '', '/es/prices/?utm_source=mail');
});
