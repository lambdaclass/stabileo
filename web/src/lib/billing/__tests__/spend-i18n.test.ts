import { describe, expect, it } from 'vitest';
import { spendTranslations } from '../spend-i18n';
import { OFFERED_LOCALES } from '../../i18n/offered';

describe('Consumo and AI-panel spending texts', () => {
  const spanish = Object.keys(spendTranslations.es).sort();

  it('every offered language has every key, none empty, with the same placeholders', () => {
    for (const locale of [...OFFERED_LOCALES, 'hu']) {
      const dict = spendTranslations[locale];
      expect(dict, locale).toBeDefined();
      expect(Object.keys(dict).sort(), locale).toEqual(spanish);
      for (const key of spanish) {
        const text = dict[key];
        expect(text.trim().length, `${locale} ${key}`).toBeGreaterThan(0);
        const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
        expect(holes(text), `${locale} ${key}`).toEqual(holes(spendTranslations.es[key]));
      }
    }
  });

  it('has a text for every outcome, block and state the screens can show', () => {
    for (const key of ['spend.stale', 'spend.unavailable', 'spend.uncertain', 'ai.spend.declined', 'spend.outcome.completed', 'spend.outcome.failed', 'spend.outcome.cancelled', 'spend.outcome.expired', 'spend.blocked.per_operation_cap', 'spend.blocked.monthly_cap', 'spend.blocked.available']) {
      expect(spendTranslations.es[key], key).toBeTruthy();
    }
    expect(Object.values(spendTranslations.es).join(' ')).not.toMatch(/\b(Revise|Pruebe|Intente)\b/);
  });
});
