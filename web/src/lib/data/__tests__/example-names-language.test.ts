/**
 * An example opens with its names in the app's language every time it is opened: renaming the
 * first opening's cases into one language must not write into the fixture the next opening reads.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import '../../store/index';
import { ensureLocale, setLocale, t } from '../../i18n';
import { PRO_EXAMPLES } from '../pro-examples';
import { getFixture } from '../../templates/fixture-index';

beforeAll(async () => { await initSolver(); uiStore.analysisMode = 'pro'; });
afterAll(() => { setLocale('en'); });

describe('an example opened again in another language', () => {
  it('takes that language\'s names, and its fixture stays as written', async () => {
    const ex = PRO_EXAMPLES.find((e) => e.id === 'offshore-platform')!;
    for (const loc of ['es', 'en', 'pt', 'es']) {
      await ensureLocale(loc);
      setLocale(loc);
      await ex.load();
      expect(modelStore.model.loadCases.map((c) => c.name), loc).toEqual([t('exData.case.deadEquipment'), t('exData.case.wind100'), t('exData.case.wave100')]);
    }
    const raw = await getFixture('offshore-platform')!() as { default?: { loadCases: Array<{ name: string }> }; loadCases?: Array<{ name: string }> };
    expect((raw.default ?? raw).loadCases!.map((c) => c.name)).toContain('Dead Load + Equipment');
  }, 120_000);
});

describe('a fixture the build hands over as a module', () => {
  it('is copied from its default export, and opens', async () => {
    const raw = await getFixture('pipe-rack')!() as { default?: unknown };
    const json = JSON.stringify(raw.default ?? raw);
    const mod = await import(/* @vite-ignore */ `data:text/javascript,export default ${encodeURIComponent(json)};`);
    expect(Object.prototype.toString.call(mod)).toBe('[object Module]');
    expect(await modelStore.loadExample('pipe-rack', undefined, { fetched: mod })).not.toBe(false);
    expect(modelStore.elements.size).toBe(138);
  }, 60_000);
});
