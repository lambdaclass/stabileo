import { describe, expect, it } from 'vitest';
import { spendPanelTranslations } from '../spend-panel-i18n';
import { spendTranslations } from '../../billing/spend-i18n';

describe('the AI panel spending texts', () => {
  it('every language of the Consumo texts has every key, none empty, none clashing with them', () => {
    const keys = Object.keys(spendPanelTranslations.es).sort();
    expect(Object.keys(spendPanelTranslations).sort()).toEqual(Object.keys(spendTranslations).sort());
    for (const [locale, dict] of Object.entries(spendPanelTranslations)) {
      expect(Object.keys(dict).sort(), locale).toEqual(keys);
      for (const key of keys) {
        expect(dict[key].trim().length, `${locale} ${key}`).toBeGreaterThan(0);
        expect(spendTranslations[locale][key], `${locale} ${key}`).toBeUndefined();
      }
    }
  });
});
