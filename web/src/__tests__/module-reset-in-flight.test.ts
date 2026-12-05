import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setPublicLocale } from '../lib/i18n/store.svelte';

const research = (on: boolean) => vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: on });
const offeredWithResearchOff = async () => {
  await vi.dynamicImportSettled();
  research(false);
  return (await import('../lib/i18n/offered')).PUBLIC_LOCALES;
};

describe('a locale load started by the teardown that resets the modules', () => {
  afterEach(() => {
    setPublicLocale('en');
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  it('leaves the load running when the test ends', () => {
    setPublicLocale('es');
  });

  it('does not decide the next test\'s offered locales', async () => {
    expect(await offeredWithResearchOff()).not.toContain('hu');
  });
});

describe('a locale load started after a reset inside the test', () => {
  afterEach(() => { vi.unstubAllGlobals(); });

  it('leaves the load running when the test ends', () => {
    research(true);
    vi.resetModules();
    setPublicLocale('es');
  });

  it('does not decide the next test\'s offered locales', async () => {
    expect(await offeredWithResearchOff()).not.toContain('hu');
  });
});

describe('modules nobody reset', () => {
  let first: unknown;

  it('are loaded once', async () => {
    first = await import('../lib/i18n/offered');
  });

  it('stay the same module in the next test', async () => {
    expect(await import('../lib/i18n/offered')).toBe(first);
  });
});

describe('modules reset before the tests start', () => {
  let first: unknown;
  beforeAll(() => { vi.resetModules(); });

  it('are loaded once', async () => {
    first = await import('../lib/i18n/offered');
  });

  it('stay the same module in the next test', async () => {
    expect(await import('../lib/i18n/offered')).toBe(first);
  });
});
