import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ProRcSheetsTab from '../ProRcSheetsTab.svelte';
import RcSheetsWorkspace from '../RcSheetsWorkspace.svelte';
import ProMasonrySheetsTab from '../../masonry-sheets/ProMasonrySheetsTab.svelte';
import ProSteelSheetsTab from '../../steel-sheets/ProSteelSheetsTab.svelte';
import { modelStore } from '../../../../lib/store';
import { sheetNotices } from '../../../../lib/store/sheet-notices.svelte';
import { testingNotice } from '../../../../lib/rc-sheets/sheet-notices';
import { setLocale, t } from '../../../../lib/i18n';
import { ensureLocale } from '../../../../lib/i18n/store.svelte';
import es from '../../../../lib/i18n/locales/es';
import en from '../../../../lib/i18n/locales/en';

beforeEach(() => sheetNotices.reopen([testingNotice(t)]));
afterEach(() => { sheetNotices.reopen([testingNotice(t)]); modelStore.clear(); setLocale('en'); });

const line = (html: string) => /<span[^>]*data-testid="sheet-notices-text"[^>]*>([^<]*)<\/span>/.exec(html)?.[1];
const chip = (html: string) => html.includes('data-testid="sheet-notices-chip"');
const workspace = () => render(RcSheetsWorkspace, { props: { tab: 'beam', onclose: () => {} } }).body;
const PANELS = { concrete: ProRcSheetsTab, steel: ProSteelSheetsTab, masonry: ProMasonrySheetsTab } as const;

describe('the sheets say that the module is in testing, in a line that can be closed', () => {
  it('in the panel of each material and in the workspace', () => {
    setLocale('en');
    for (const [name, Panel] of Object.entries(PANELS)) expect(line(render(Panel).body), name).toBe(en['rcSheets.testingNotice']);
    expect(line(workspace())).toBe(en['rcSheets.testingNotice']);
    expect(chip(workspace())).toBe(false);
  });

  it('closed once, it is closed everywhere and one click away', () => {
    sheetNotices.close([testingNotice(t)]);
    for (const html of [...Object.values(PANELS).map((Panel) => render(Panel).body), workspace()]) {
      expect(html).not.toContain('data-testid="sheet-notices"');
      expect(chip(html)).toBe(true);
    }
  });

  it('follows the language', async () => {
    await ensureLocale('es');
    setLocale('es');
    expect(line(render(ProRcSheetsTab).body)).toBe(es['rcSheets.testingNotice']);
  });
});
