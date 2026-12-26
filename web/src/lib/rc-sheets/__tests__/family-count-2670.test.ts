import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t, tpn } from '../../i18n';
import { familyCountText } from '../family-count';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import hu from '../../i18n/locales/hu';
import tr from '../../i18n/locales/tr';
import zh from '../../i18n/locales/zh';

afterEach(() => setLocale('en'));

describe('family button counts', () => {
  it('says the previewed footings are not adopted, so "0 failing" does not read as a verified foundation', () => {
    setLocale('en');
    expect(familyCountText({ n: 12, fail: 0 }, true, { t, tpn })).toBe('12 members · 0 failing · not adopted');
    setLocale('es');
    expect(familyCountText({ n: 12, fail: 0 }, true, { t, tpn })).toBe('12 elementos · 0 no verifican · sin adoptar');
  });

  it('keeps the plain counts for an adopted foundation and for every other family', () => {
    setLocale('en');
    expect(familyCountText({ n: 12, fail: 2 }, false, { t, tpn })).toBe('12 members · 2 failing');
    expect(familyCountText({ n: 0, fail: 0 }, true, { t, tpn })).toBe('—');
  });

  it('says how many have no data instead of "0 failing"', () => {
    setLocale('es');
    expect(familyCountText({ n: 1, fail: 0, none: 1 }, false, { t, tpn })).toBe('1 elemento · 1 sin datos');
    expect(familyCountText({ n: 4, fail: 1, none: 2 }, false, { t, tpn })).toBe('4 elementos · 1 no verifica · 2 sin datos');
  });

  it('has the label in every language the sheets speak, defined by that language itself', () => {
    const dictionaries: Record<string, Record<string, string>> = { en, es, pt, de, fr, hu, tr, zh };
    for (const [l, d] of Object.entries(dictionaries)) {
      expect(Object.hasOwn(d, 'rcSheets.countNotAdopted'), l).toBe(true);
      expect(d['rcSheets.countNotAdopted'], l).toMatch(/\S/);
      if (l !== 'en') expect(d['rcSheets.countNotAdopted'], l).not.toBe(en['rcSheets.countNotAdopted']);
    }
  });
});
