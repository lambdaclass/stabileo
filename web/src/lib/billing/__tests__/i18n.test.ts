import { describe, expect, it } from 'vitest';
import { billingTranslations } from '../i18n';
import { OFFERED_LOCALES } from '../../i18n/offered';

describe('billing texts', () => {
  const english = Object.keys(billingTranslations.en).sort();

  it('every offered language has every key, none empty, with the same placeholders', () => {
    for (const locale of [...OFFERED_LOCALES, 'hu']) {
      const dict = billingTranslations[locale];
      expect(dict, locale).toBeDefined();
      expect(Object.keys(dict).sort(), locale).toEqual(english);
      for (const key of english) {
        const text = (dict as Record<string, string>)[key];
        expect(text.trim().length, `${locale} ${key}`).toBeGreaterThan(0);
        const holes = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort();
        expect(holes(text), `${locale} ${key}`).toEqual(holes((billingTranslations.en as Record<string, string>)[key]));
      }
    }
  });

  it('Spanish uses voseo and no straight usted imperatives in the actions', () => {
    const es = billingTranslations.es as Record<string, string>;
    expect(es['billing.confirmTitle']).toBe('Revisá tu compra');
    expect(Object.values(es).join(' ')).not.toMatch(/\b(Ingrese|Revise|Pruebe|Actualice)\b/);
  });

  it('Portuguese is Brazilian', () => {
    expect(Object.values(billingTranslations.pt).join(' ')).not.toMatch(/\b(ficheiro|ecrã|registo)\b/);
  });
});
