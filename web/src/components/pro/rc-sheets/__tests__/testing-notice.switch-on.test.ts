import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ProRcSheetsTab from '../ProRcSheetsTab.svelte';
import RcSheetsWorkspace from '../RcSheetsWorkspace.svelte';
import { modelStore } from '../../../../lib/store';
import { setLocale } from '../../../../lib/i18n';
import { ensureLocale } from '../../../../lib/i18n/store.svelte';
import es from '../../../../lib/i18n/locales/es';
import en from '../../../../lib/i18n/locales/en';

afterEach(() => { modelStore.clear(); setLocale('en'); });

const notice = (html: string) => /<p[^>]*data-testid="rc-testing-notice"[^>]*>([^<]*)<\/p>/.exec(html)?.[1];

describe('the reinforcement sheets open with the notice that the module is in testing', () => {
  it('the PRO tab heads its panel with the notice, before anything else', () => {
    setLocale('en');
    const html = render(ProRcSheetsTab).body;
    expect(notice(html)).toBe(en['rcSheets.testingNotice']);
    expect(html.indexOf('rc-testing-notice')).toBeLessThan(html.indexOf('rc-panel-code'));
  });

  it('the workspace shows the notice right under its header', () => {
    setLocale('en');
    const html = render(RcSheetsWorkspace, { props: { tab: 'beam', onclose: () => {} } }).body;
    expect(notice(html)).toBe(en['rcSheets.testingNotice']);
    expect(html.indexOf('rc-testing-notice')).toBeGreaterThan(html.indexOf('</header>'));
  });

  it('the notice follows the language', async () => {
    await ensureLocale('es');
    setLocale('es');
    expect(notice(render(ProRcSheetsTab).body)).toBe(es['rcSheets.testingNotice']);
  });
});
