import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import es from '../../../i18n/locales/es';
import en from '../../../i18n/locales/en';
import pt from '../../../i18n/locales/pt';
import de from '../../../i18n/locales/de';
import fr from '../../../i18n/locales/fr';
import tr from '../../../i18n/locales/tr';
import hu from '../../../i18n/locales/hu';
import itDict from '../../../i18n/locales/it';
import zh from '../../../i18n/locales/zh';
import nl from '../../../i18n/locales/nl';
import ru from '../../../i18n/locales/ru';
import id from '../../../i18n/locales/id';
import ja from '../../../i18n/locales/ja';
import vi from '../../../i18n/locales/vi';
import ko from '../../../i18n/locales/ko';
import pl from '../../../i18n/locales/pl';
import type { Locale } from '../../../i18n/offered';
import { asce7Occupancies } from '../live-loads';
import { PERIOD_PARAMETERS, SYSTEMS } from '../seismic';

const dicts = { es, en, pt, de, fr, tr, hu, it: itDict, zh, nl, ru, id, ja, vi, ko, pl } satisfies Record<Locale, Record<string, string>>;
const here = fileURLToPath(new URL('.', import.meta.url));
const sources = [join(here, '..'), join(here, '../../../../components/pro/load-codes/asce7')]
  .flatMap((dir) => readdirSync(dir).filter((f) => /\.(ts|svelte)$/.test(f)).map((f) => readFileSync(join(dir, f), 'utf8')));

describe('ASCE 7-22 strings', () => {
  it.each(Object.entries(dicts))('%s supplies every ASCE key with its parameters', (locale, dict) => {
    const named = new Set(sources.flatMap((s) => [...s.matchAll(/'(loads\.asce7\.[A-Za-z0-9.]+[A-Za-z0-9])'/g)].map((m) => m[1]!)));
    const keys = [
      ...named,
      ...asce7Occupancies().map((o) => o.labelKey),
      'loads.asce7.seismic.blocked.systemEligibility',
      ...Object.keys(SYSTEMS).map((k) => `loads.asce7.system.${k}`), 'loads.asce7.system.custom',
      ...Object.keys(PERIOD_PARAMETERS).map((k) => `loads.asce7.period.${k}`),
      ...['all', 'cases13', 'case1'].map((k) => `loads.asce7.ui.caseSet.${k}`),
    ];
    const params = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();
    for (const k of keys) {
      expect(en[k], k).toBeTruthy();
      expect(dict[k], `${locale}: ${k}`).toBeTruthy();
      expect(params(dict[k]!), `${locale}: ${k}`).toEqual(params(en[k]!));
    }
  });
});
