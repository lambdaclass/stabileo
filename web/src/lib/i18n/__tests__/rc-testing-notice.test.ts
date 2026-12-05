import { describe, expect, it } from 'vitest';
import en from '../locales/en';
import es from '../locales/es';
import pt from '../locales/pt';
import de from '../locales/de';
import fr from '../locales/fr';
import tr from '../locales/tr';
import hu from '../locales/hu';
import itDict from '../locales/it';
import zh from '../locales/zh';
import nl from '../locales/nl';
import ru from '../locales/ru';
import id from '../locales/id';
import ja from '../locales/ja';
import vi from '../locales/vi';
import ko from '../locales/ko';
import pl from '../locales/pl';
import { OFFERED_LOCALES, type Locale } from '../offered';

const DICTS: Record<Locale, Record<string, string>> = { en, es, pt, de, fr, tr, hu, it: itDict, zh, nl, ru, id, ja, vi, ko, pl };
const KEY = 'rcSheets.testingNotice';

describe('the reinforcement sheets testing notice', () => {
  it('is translated in every offered language', () => {
    expect([...OFFERED_LOCALES].sort()).toEqual(['de', 'en', 'es', 'fr', 'hu', 'id', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'ru', 'tr', 'vi', 'zh']);
    for (const locale of OFFERED_LOCALES) {
      const text = DICTS[locale][KEY];
      expect(text, locale).toBeTypeOf('string');
      expect(text!.trim().length, locale).toBeGreaterThan(10);
      if (locale !== 'en') expect(text, locale).not.toBe(en[KEY]);
    }
    expect(en[KEY]).toBe('New module in testing: check results independently');
  });

  it('has its ribbon badge in all nine offered languages', () => {
    for (const locale of OFFERED_LOCALES) {
      const text = DICTS[locale]['rcSheets.testingBadge'];
      expect(text, locale).toBeTypeOf('string');
      expect(text!.trim().length, locale).toBeGreaterThan(1);
      if (locale !== 'en') expect(text, locale).not.toBe(en['rcSheets.testingBadge']);
    }
    expect(en['rcSheets.testingBadge']).toBe('Testing');
  });
});
