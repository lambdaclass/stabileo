import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ProRibbon from '../ProRibbon.svelte';
import { uiStore } from '../../../lib/store';
import { setLocale } from '../../../lib/i18n';
import { ensureLocale } from '../../../lib/i18n/store.svelte';
import en from '../../../lib/i18n/locales/en';
import es from '../../../lib/i18n/locales/es';

afterEach(() => { setLocale('en'); uiStore.proActiveTab = 'nodes'; });

const badge = (html: string) => /<span[^>]*data-testid="pr-cmd-testing-rcSheets"[^>]*>([^<]*)<\/span>/.exec(html)?.[1];
const hint = (html: string) => /<span[^>]*data-testid="pr-cmd-why-rcSheets"[^>]*>([^<]*)<\/span>/.exec(html)?.[1];

describe('the ribbon command that opens the reinforcement sheets says the module is in testing', () => {
  it('shows the badge on the button and the full notice in its description', () => {
    setLocale('en');
    uiStore.proActiveTab = 'rcSheets';
    const html = render(ProRibbon).body;
    expect(badge(html)).toBe(en['rcSheets.testingBadge']);
    expect(hint(html)?.startsWith(en['rcSheets.testingNotice'])).toBe(true);
    expect(html).toContain(`title="${en['proRibbon.cmdRcSheets']} — ${en['rcSheets.testingNotice']}`);
  });

  it('follows the language', async () => {
    await ensureLocale('es');
    setLocale('es');
    uiStore.proActiveTab = 'rcSheets';
    const html = render(ProRibbon).body;
    expect(badge(html)).toBe(es['rcSheets.testingBadge']);
    expect(hint(html)?.startsWith(es['rcSheets.testingNotice'])).toBe(true);
  });

  it('only the sheets in testing carry the badge: concrete, masonry, and timber and special elements', () => {
    setLocale('en');
    uiStore.proActiveTab = 'rcSheets';
    const marked = [...render(ProRibbon).body.matchAll(/data-testid="pr-cmd-testing-([^"]+)"/g)].map((m) => m[1]);
    expect(marked.sort()).toEqual(['masonrySheets', 'otherSheets', 'rcSheets']);
  });
});
